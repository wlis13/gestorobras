import React, { createContext, useContext, useEffect, useState } from 'react'
import { supabase } from '../services/supabase'
import { signUp, signIn, signOut, signInWithGoogle } from '../services/authService'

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

async function fetchRole(userId) {
  try {
    const { data } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', userId)
      .single()

    return data?.role ?? 'user'
  } catch {
    return 'user'
  }
}

function buildUser(authUser, role) {
  if (!authUser) return null
  return { ...authUser, role }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [session, setSession] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function init() {
      const currentSession = supabase.auth.session()
      setSession(currentSession)

      if (currentSession?.user) {
        const role = await fetchRole(currentSession.user.id)
        setUser(buildUser(currentSession.user, role))
        ensureProfile(currentSession.user)
      } else {
        setUser(null)
      }

      setLoading(false)
    }

    init()

    const subscription = supabase.auth.onAuthStateChange(async (_event, session) => {
      setSession(session)

      if (session?.user) {
        const role = await fetchRole(session.user.id)
        setUser(buildUser(session.user, role))
        ensureProfile(session.user)
      } else {
        setUser(null)
      }
    })

    return () => subscription.unsubscribe()
  }, [])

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
    await signOut()
  }

  return (
    <AuthContext.Provider value={{ user, session, loading, login, loginWithGoogle, register, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth deve ser usado dentro de AuthProvider')
  return ctx
}