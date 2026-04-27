import { supabase } from './supabase'

export async function signUp(email, password) {
  const { data, error } = await supabase.auth.signUp({ email, password })
  if (error) throw error

  const user = data?.user
  if (user?.id) {
    const { error: profileError } = await supabase
      .from('profiles')
      .insert([{ id: user.id, email: user.email, role: 'user' }])
      // upsert implícito via onConflict: se o registro já existir não falha
      .select()

    // Ignora conflito de chave duplicada (código 23505) — usuário já tem profile
    if (profileError && profileError.code !== '23505') {
      console.warn('Erro ao criar profile:', profileError.message)
    }
  }

  return data
}

export async function signIn(email, password) {
  const { data, error } = await supabase.auth.signIn({ email, password })
  if (error) throw error
  return data
}

export async function signOut() {
  const { error } = await supabase.auth.signOut()
  if (error) throw error
}

export async function resetPassword(email) {
  const { error } = await supabase.auth.api.resetPasswordForEmail(email, {
    redirectTo: 'gestorobras://reset-password',
  })
  if (error) throw error
}

export async function updatePassword(accessToken, newPassword, refreshToken = null) {
  if (refreshToken) {
    const { error: sessionError } = await supabase.auth.setSession({
      access_token: accessToken,
      refresh_token: refreshToken,
    })
    if (sessionError) throw sessionError
  } else {
    supabase.auth.setAuth(accessToken)
  }

  const { error } = await supabase.auth.update({ password: newPassword })
  if (error) throw error

  const { error: signOutError } = await supabase.auth.signOut()
  if (signOutError) {
    console.warn('Senha atualizada, mas nao foi possivel encerrar a sessao temporaria:', signOutError.message)
  }
}
