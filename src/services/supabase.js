import AsyncStorage from '@react-native-async-storage/async-storage'
import { createClient } from '@supabase/supabase-js'

const supabaseUrl = 'https://qrblxhkdabhhoobntghz.supabase.co'
const supabaseAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFyYmx4aGtkYWJoaG9vYm50Z2h6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzcxMzU3NzQsImV4cCI6MjA5MjcxMTc3NH0.XM8_4zH7b0fsuzkiKiEXmFCBRp4umRJniLemxeUn5bQ'

// Persistencia de login (supabase-js v1): sem um storage proprio, o
// cliente tenta usar o localStorage do navegador, que nao existe no
// React Native, e a sessao fica so na memoria — ao fechar o app, o
// usuario precisava logar de novo. Com AsyncStorage, a sessao
// (access + refresh token, nunca a senha) fica salva no aparelho, e
// restaurada na abertura e renovada automaticamente antes de expirar.
// So pede login de novo se a sessao expirar/for invalida ou se o
// usuario tocar em Sair (signOut apaga a sessao salva).
export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  localStorage: AsyncStorage,
  persistSession: true,
  autoRefreshToken: true,
  detectSessionInUrl: false,
})
