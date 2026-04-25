import React, { createContext, useContext, useEffect, useState } from 'react'
import { supabase } from '../services/supabase'
import { signUp, signIn, signOut } from '../services/authService'

const AuthContext = createContext(null)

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

    // v1: onAuthStateChange retorna apenas a subscription diretamente
    const subscription = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session)
      setUser(session?.user ?? null)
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
