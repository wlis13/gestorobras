import React, { useState } from 'react'
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Alert,
} from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { resetPassword } from '../../services/authService'

function extractTokenFromUrl(raw) {
  const trimmed = (raw ?? '').trim()
  if (!trimmed) return null
  const hashIdx = trimmed.indexOf('#')
  const queryIdx = trimmed.indexOf('?')
  let fragment = ''
  if (hashIdx !== -1) {
    fragment = trimmed.slice(hashIdx + 1)
  } else if (queryIdx !== -1) {
    fragment = trimmed.slice(queryIdx + 1)
  }
  if (!fragment) return null
  const params = {}
  fragment.split('&').forEach(pair => {
    const eqIdx = pair.indexOf('=')
    if (eqIdx === -1) return
    try {
      params[decodeURIComponent(pair.slice(0, eqIdx))] = decodeURIComponent(pair.slice(eqIdx + 1))
    } catch {}
  })
  return params.access_token ?? null
}

export default function ForgotPasswordScreen({ navigation }) {
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [sent, setSent] = useState(false)
  const [manualUrl, setManualUrl] = useState('')

  async function handleReset() {
    if (!email.trim()) {
      Alert.alert('Atenção', 'Informe seu e-mail.')
      return
    }

    setLoading(true)
    try {
      await resetPassword(email.trim())
      setSent(true)
    } catch (err) {
      Alert.alert('Erro', err.message || 'Não foi possível enviar o e-mail.')
    } finally {
      setLoading(false)
    }
  }

  function handleManualContinue() {
    const token = extractTokenFromUrl(manualUrl)
    if (!token) {
      Alert.alert(
        'URL inválida',
        'Não foi possível encontrar o token de recuperação.\n\n' +
        'Certifique-se de copiar a URL da barra de endereços do navegador APÓS clicar no link do email. ' +
        'Ela deve começar com "gestorobras://" (não cole a URL do Gmail nem do Supabase).'
      )
      return
    }
    navigation.navigate('ResetPassword', { accessToken: token })
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <View style={styles.inner}>
        <View style={styles.logoArea}>
          <Ionicons name="lock-open-outline" size={56} color="#2563EB" />
          <Text style={styles.title}>Recuperar senha</Text>
          <Text style={styles.subtitle}>
            Informe seu e-mail e enviaremos as instruções
          </Text>
        </View>

        <View style={styles.form}>
          {sent ? (
            <View style={styles.successBox}>
              <Ionicons name="checkmark-circle-outline" size={40} color="#16A34A" />
              <Text style={styles.successText}>
                Email enviado! Siga os passos abaixo:
              </Text>

              <View style={styles.stepBox}>
                <Text style={styles.stepItem}>
                  <Text style={styles.stepNum}>1. </Text>
                  Abra o email e toque em <Text style={styles.bold}>"reset password"</Text>
                </Text>
                <Text style={styles.stepItem}>
                  <Text style={styles.stepNum}>2. </Text>
                  O app deverá abrir automaticamente na tela de nova senha
                </Text>
                <Text style={styles.stepItem}>
                  <Text style={styles.stepNum}>3. </Text>
                  Se o app <Text style={styles.bold}>não abrir automaticamente</Text>, copie a URL da barra de endereços do navegador (ela começa com{' '}
                  <Text style={styles.code}>gestorobras://</Text>) e cole abaixo
                </Text>
              </View>

              <TextInput
                style={styles.manualInput}
                value={manualUrl}
                onChangeText={setManualUrl}
                placeholder="gestorobras://#access_token=..."
                placeholderTextColor="#9CA3AF"
                autoCapitalize="none"
                autoCorrect={false}
                multiline
              />
              <TouchableOpacity
                style={[styles.backBtn, { width: '100%' }]}
                onPress={handleManualContinue}
              >
                <Text style={styles.backBtnText}>Continuar com a URL</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.linkBtn}
                onPress={() => navigation.navigate('Login')}
              >
                <Text style={styles.linkText}>Voltar para o login</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <>
              <Text style={styles.label}>E-mail</Text>
              <TextInput
                style={styles.input}
                value={email}
                onChangeText={setEmail}
                placeholder="seu@email.com"
                placeholderTextColor="#9CA3AF"
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
              />

              <TouchableOpacity
                style={styles.btn}
                onPress={handleReset}
                disabled={loading}
              >
                {loading
                  ? <ActivityIndicator color="#fff" />
                  : <Text style={styles.btnText}>Enviar email de recuperação</Text>}
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.linkBtn}
                onPress={() => navigation.goBack()}
              >
                <Text style={styles.linkText}>Voltar para o login</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </View>
    </KeyboardAvoidingView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F3F4F6' },
  inner: { flex: 1, justifyContent: 'center', paddingHorizontal: 24 },
  logoArea: { alignItems: 'center', marginBottom: 40 },
  title: { fontSize: 26, fontWeight: '700', color: '#1F2937', marginTop: 12 },
  subtitle: { fontSize: 14, color: '#6B7280', marginTop: 6, textAlign: 'center' },
  form: { backgroundColor: '#fff', borderRadius: 16, padding: 24, shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 8, elevation: 3 },
  label: { fontSize: 13, fontWeight: '600', color: '#374151', marginBottom: 6, marginTop: 8 },
  input: { borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, color: '#111827', backgroundColor: '#F9FAFB' },
  btn: { backgroundColor: '#2563EB', borderRadius: 10, paddingVertical: 14, alignItems: 'center', marginTop: 24 },
  btnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  linkBtn: { alignItems: 'center', marginTop: 16 },
  linkText: { color: '#2563EB', fontSize: 14, fontWeight: '600' },
  successBox: { alignItems: 'center', paddingVertical: 8, gap: 12 },
  successText: { fontSize: 15, color: '#374151', textAlign: 'center', lineHeight: 22, fontWeight: '600' },
  stepBox: { width: '100%', backgroundColor: '#F0F4FF', borderRadius: 10, padding: 14, gap: 10 },
  stepItem: { fontSize: 13, color: '#374151', lineHeight: 20 },
  stepNum: { fontWeight: '700', color: '#2563EB' },
  bold: { fontWeight: '700' },
  code: { fontFamily: 'monospace', color: '#1E40AF', backgroundColor: '#DBEAFE' },
  manualInput: { width: '100%', borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10, fontSize: 13, color: '#111827', backgroundColor: '#F9FAFB', minHeight: 60 },
  backBtn: { marginTop: 4, paddingVertical: 12, paddingHorizontal: 24, backgroundColor: '#2563EB', borderRadius: 10, alignItems: 'center' },
  backBtnText: { color: '#fff', fontSize: 15, fontWeight: '700' },
})
