import React, { createContext, useContext, useEffect, useState } from 'react'
import { supabase } from '../services/supabase'
import { signUp, signIn, signOut } from '../services/authService'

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
  } catch (_) {
    // erros tratados silenciosamente para não bloquear o fluxo de auth
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [session, setSession] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    // v1: session() é síncrono
    const currentSession = supabase.auth.session()
    setSession(currentSession)
    setUser(currentSession?.user ?? null)
    setLoading(false)

    if (currentSession?.user) {
      ensureProfile(currentSession.user)
    }

    // v1: onAuthStateChange retorna apenas a subscription diretamente
    const subscription = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session)
      setUser(session?.user ?? null)

      if (session?.user) {
        ensureProfile(session.user)
      }
    })

    return () => subscription.unsubscribe()
  }, [])

  async function login(email, password) {
    const data = await signIn(email, password)
    return data
  }

  async function register(email, password) {
    const data = await signUp(email, password)
    return data
  }

  async function logout() {
    await signOut()
  }

  return (
    <AuthContext.Provider value={{ user, session, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth deve ser usado dentro de AuthProvider')
  return ctx
}
