import React, {
  createContext, useCallback, useContext, useEffect, useRef, useState,
} from 'react'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { supabase } from '../services/supabase'
import { signUp, signIn, signOut, signInWithGoogle } from '../services/authService'
import {
  getMyCompany,
  clearCompanyCache,
  isCompanyFoundationMissing,
} from '../services/companyService'
import {
  setCacheScope,
  clearCacheScope,
  purgeForeignCompanyCaches,
  clearAllCompanyCaches,
} from '../services/cacheScope'

// ─── AuthContext: sessao + perfil + empresa ──────────────────────────────────
//
// Fonte unica da verdade para "quem e o usuario e qual e a empresa dele".
// Antes, este contexto so guardava o usuario e o papel global; ninguem
// sabia se ele tinha empresa, e o navigator liberava a Home para qualquer
// conta logada (usuario novo caia direto nos dados existentes).
//
// Estados da empresa (companyStatus):
//   'loading'            -> ainda confirmando no banco; navigator mostra
//                           splash e nenhum dado de empresa e carregado.
//   'none'               -> logado, perfil confirmado SEM empresa: o
//                           navigator mostra SOMENTE o onboarding (criar
//                           empresa ou entrar com codigo de convite).
//   'ready'              -> logado e vinculado a uma empresa (company);
//                           somente aqui Home/obras/materiais sao liberados.
//   'foundation_missing' -> estrutura de empresas nao ativada no banco:
//                           bloqueia sem liberar dados (nada de fallback
//                           legado mostrando tudo).
//   'error'              -> nao foi possivel confirmar a empresa (rede/RLS):
//                           bloqueia com opcao de tentar de novo.
//
// O escopo do cache local (cacheScope) so e completado em 'ready', com
// userId+companyId confirmados no banco. Em qualquer outro estado o
// escopo fica incompleto e os caches de outras contas sao apagados.

const AuthContext = createContext(null)

async function ensureProfile(user) {
  if (!user?.id) return
  try {
    const { data } = await supabase
      .from('profiles')
      .select('id')
      .eq('id', user.id)
      .single()

    if (!data) {
      await supabase.from('profiles').insert({
        id: user.id,
        email: user.email,
        role: 'user',
      })
    }
  } catch (_) {}
}

/**
 * Le o perfil (papel global + vinculo com empresa).
 * Retorna { profile, error } sem lancar. profile=null com error=null
 * significa "perfil ainda nao existe".
 */
async function fetchProfile(userId) {
  try {
    const { data, error } = await supabase
      .from('profiles')
      .select('role, company_id, company_role')
      .eq('id', userId)
      .single()

    if (error) {
      // PGRST116: nenhuma linha (perfil ainda nao criado).
      if (error.code === 'PGRST116') return { profile: null, error: null }
      return { profile: null, error }
    }
    return { profile: data, error: null }
  } catch (error) {
    return { profile: null, error }
  }
}

function buildUser(authUser, profile) {
  if (!authUser) return null
  return {
    ...authUser,
    role: profile?.role ?? 'user',
    company_id: profile?.company_id ?? null,
    company_role: profile?.company_role ?? null,
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [session, setSession] = useState(null)
  const [loading, setLoading] = useState(true)
  const [company, setCompany] = useState(null)
  const [companyStatus, setCompanyStatus] = useState('loading')
  const [companyError, setCompanyError] = useState(null)

  // Usuario/empresa ja resolvidos, para ignorar eventos repetidos
  // (ex.: TOKEN_REFRESHED) e respostas atrasadas de uma conta anterior.
  const resolvedRef = useRef({ userId: null, status: null })
  const generationRef = useRef(0)
  const authUserRef = useRef(null)

  const applySignedOut = useCallback(async () => {
    generationRef.current += 1
    resolvedRef.current = { userId: null, status: null }
    authUserRef.current = null
    clearCacheScope()
    clearCompanyCache()
    setUser(null)
    setSession(null)
    setCompany(null)
    setCompanyStatus('loading')
    setCompanyError(null)
    setLoading(false)
    // Nenhum cache de empresa pode sobreviver ao logout neste aparelho.
    await clearAllCompanyCaches()
  }, [])

  /**
   * Confirma perfil + empresa do usuario no banco e atualiza o gate.
   * Nunca libera dados em caso de duvida: qualquer falha vira
   * 'foundation_missing' ou 'error', nunca 'ready'.
   */
  const resolveCompany = useCallback(async (authUser, { force = false } = {}) => {
    if (!authUser?.id) {
      await applySignedOut()
      return null
    }

    const generation = generationRef.current + 1
    generationRef.current = generation
    const isCurrent = () => generationRef.current === generation

    authUserRef.current = authUser

    // Troca de conta: limpa empresa/escopo ANTES de qualquer leitura de
    // cache ou consulta de dados, para a conta nova nunca enxergar a
    // anterior nem por um instante.
    const isSameUser = resolvedRef.current.userId === authUser.id
    if (!isSameUser || force) {
      setCompany(null)
      setCompanyStatus('loading')
      setCompanyError(null)
      setCacheScope(authUser.id, null)
      clearCompanyCache()
      await purgeForeignCompanyCaches()
      if (!isCurrent()) return null
    }

    // Usuario disponivel ja (telas de onboarding precisam dele), mas sem
    // empresa confirmada os contextos de dados ficam vazios e o
    // navigator nao mostra a Home.
    setUser((current) =>
      current?.id === authUser.id ? { ...current, ...authUser, role: current.role } : buildUser(authUser, null)
    )

    await ensureProfile(authUser)
    if (!isCurrent()) return null

    const { profile, error: profileError } = await fetchProfile(authUser.id)
    if (!isCurrent()) return null

    if (profileError) {
      setUser(buildUser(authUser, null))
      setCompany(null)
      setCacheScope(authUser.id, null)
      await purgeForeignCompanyCaches()
      if (isCompanyFoundationMissing(profileError)) {
        resolvedRef.current = { userId: authUser.id, status: 'foundation_missing' }
        setCompanyStatus('foundation_missing')
        setCompanyError({
          message:
            'A estrutura de empresas ainda não foi ativada no banco de dados. ' +
            'Por segurança, nenhum dado de empresa é exibido até ela ser ativada.',
          code: 'COMPANY_FOUNDATION_MISSING',
        })
      } else {
        resolvedRef.current = { userId: authUser.id, status: 'error' }
        setCompanyStatus('error')
        setCompanyError({
          message: 'Não foi possível confirmar sua empresa. Verifique a conexão e tente novamente.',
          code: profileError.code || null,
        })
      }
      setLoading(false)
      return null
    }

    setUser(buildUser(authUser, profile))

    // getMyCompany confirma o vinculo (profiles.company_id -> companies)
    // e recupera empresa orfa criada pelo proprio usuario. Usuario novo,
    // sem vinculo e sem empresa propria, recebe data=null: onboarding.
    const { data: myCompany, error: companyLookupError } = await getMyCompany(
      authUser.id,
      { forceRefresh: true }
    )
    if (!isCurrent()) return null

    if (companyLookupError) {
      setCompany(null)
      setCacheScope(authUser.id, null)
      await purgeForeignCompanyCaches()
      const missing = companyLookupError.code === 'COMPANY_FOUNDATION_MISSING'
      resolvedRef.current = {
        userId: authUser.id,
        status: missing ? 'foundation_missing' : 'error',
      }
      setCompanyStatus(missing ? 'foundation_missing' : 'error')
      setCompanyError(companyLookupError)
      setLoading(false)
      return null
    }

    if (!myCompany?.id) {
      // Logado sem empresa: onboarding obrigatorio, sem acesso a dados.
      setCompany(null)
      setCacheScope(authUser.id, null)
      await purgeForeignCompanyCaches()
      resolvedRef.current = { userId: authUser.id, status: 'none' }
      setCompanyStatus('none')
      setCompanyError(null)
      setLoading(false)
      return null
    }

    // Se o perfil aponta para uma empresa, ela tem que ser exatamente a
    // retornada; divergencia e tratada como erro, nunca como acesso.
    if (profile?.company_id && profile.company_id !== myCompany.id) {
      setCompany(null)
      setCacheScope(authUser.id, null)
      await purgeForeignCompanyCaches()
      resolvedRef.current = { userId: authUser.id, status: 'error' }
      setCompanyStatus('error')
      setCompanyError({
        message: 'Não foi possível confirmar sua empresa. Tente novamente.',
        code: 'COMPANY_MISMATCH',
      })
      setLoading(false)
      return null
    }

    setUser(buildUser(authUser, {
      ...profile,
      company_id: myCompany.id,
      company_role: myCompany.company_role || profile?.company_role || 'member',
    }))
    setCompany(myCompany)
    setCacheScope(authUser.id, myCompany.id)
    // Apaga cache de qualquer outra conta/empresa; mantem so o desta.
    await purgeForeignCompanyCaches()
    if (!isCurrent()) return null
    resolvedRef.current = { userId: authUser.id, status: 'ready' }
    setCompanyStatus('ready')
    setCompanyError(null)
    setLoading(false)
    return myCompany
  }, [applySignedOut])

  /**
   * Reconfirma a empresa no banco. Chamado apos criar empresa ou aceitar
   * convite, e pelo botao "Tentar novamente" das telas de bloqueio.
   * Retorna a empresa (ou null) ja com o gate atualizado.
   */
  const refreshCompany = useCallback(async () => {
    const authUser = authUserRef.current
    if (!authUser?.id) return null
    clearCompanyCache()
    return resolveCompany(authUser, { force: true })
  }, [resolveCompany])

  useEffect(() => {
    let mounted = true
    let authEventReceived = false
    let restoreTimeout = null

    async function init() {
      const currentSession = supabase.auth.session()
      if (!mounted) return
      setSession(currentSession)
      if (currentSession?.user) {
        await resolveCompany(currentSession.user)
        return
      }

      // A restauracao da sessao salva no AsyncStorage e assincrona no
      // supabase-js v1: auth.session() ainda pode vir null na abertura
      // e o SIGNED_IN chega logo depois pelo onAuthStateChange (com
      // refresh automatico se o token expirou). Se existe sessao
      // salva, mantem o splash (loading) aguardando esse evento em
      // vez de cair na tela de login; so desloga se nada chegar.
      let storedSession = null
      try {
        storedSession = await AsyncStorage.getItem('supabase.auth.token')
      } catch {
        storedSession = null
      }
      if (!mounted || authEventReceived) return
      const restoredSession = supabase.auth.session()
      if (restoredSession?.user) {
        setSession(restoredSession)
        await resolveCompany(restoredSession.user)
        return
      }
      if (!storedSession) {
        await applySignedOut()
        return
      }
      restoreTimeout = setTimeout(() => {
        if (mounted && !authEventReceived && !authUserRef.current) {
          applySignedOut()
        }
      }, 10000)
    }

    const subscription = supabase.auth.onAuthStateChange(async (_event, nextSession) => {
      if (!mounted) return
      authEventReceived = true
      if (restoreTimeout) {
        clearTimeout(restoreTimeout)
        restoreTimeout = null
      }
      setSession(nextSession)

      if (!nextSession?.user) {
        await applySignedOut()
        return
      }

      // Eventos repetidos da mesma conta ja resolvida (refresh de token,
      // etc.) nao reabrem o gate nem recarregam a empresa.
      const alreadyResolved =
        resolvedRef.current.userId === nextSession.user.id &&
        resolvedRef.current.status !== null &&
        resolvedRef.current.status !== 'error'
      if (alreadyResolved) {
        authUserRef.current = nextSession.user
        return
      }

      await resolveCompany(nextSession.user)
    })

    init()

    return () => {
      mounted = false
      if (restoreTimeout) clearTimeout(restoreTimeout)
      subscription.unsubscribe()
    }
  }, [resolveCompany, applySignedOut])

  async function login(email, password) {
    return await signIn(email, password)
  }

  async function register(email, password) {
    return await signUp(email, password)
  }

  async function loginWithGoogle() {
    return await signInWithGoogle()
  }

  async function logout() {
    // Limpa escopo/caches antes de encerrar a sessao; o evento de
    // sign-out confirma o estado deslogado em seguida.
    clearCacheScope()
    clearCompanyCache()
    await clearAllCompanyCaches()
    await signOut()
    await applySignedOut()
  }

  const needsOnboarding = Boolean(user) && companyStatus === 'none'

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        loading,
        company,
        companyId: company?.id ?? null,
        companyStatus,
        companyError,
        needsOnboarding,
        refreshCompany,
        login,
        loginWithGoogle,
        register,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth deve ser usado dentro de AuthProvider')
  return ctx
}
