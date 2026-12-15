import React, { useState } from 'react'
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
} from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { updatePassword } from '../../services/authService'
import KeyboardAwareScrollView from '../../components/KeyboardAwareScrollView'
import { useTheme } from '../../context/ThemeContext'

export default function ResetPasswordScreen({ route, navigation, accessToken: accessTokenProp, refreshToken: refreshTokenProp, onComplete }) {
  const { colors: themeColors } = useTheme()
  const accessToken = accessTokenProp ?? route?.params?.accessToken ?? null
  const refreshToken = refreshTokenProp ?? route?.params?.refreshToken ?? null
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [loading, setLoading] = useState(false)
  const [done, setDone] = useState(false)

  function handleComplete() {
    if (onComplete) {
      onComplete()
    } else {
      navigation?.navigate('Login')
    }
  }

  async function handleUpdate() {
    if (!accessToken) {
      Alert.alert('Erro', 'Token de recuperação inválido. Solicite um novo email de recuperação.')
      return
    }
    if (password.length < 6) {
      Alert.alert('Atenção', 'A senha deve ter pelo menos 6 caracteres.')
      return
    }
    if (password !== confirm) {
      Alert.alert('Atenção', 'As senhas não coincidem.')
      return
    }

    setLoading(true)
    try {
      await updatePassword(accessToken, password, refreshToken)
      setDone(true)
    } catch (err) {
      Alert.alert('Erro', err.message || 'Não foi possível atualizar a senha.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <View style={[styles.container, { backgroundColor: themeColors.background }]}>
      <KeyboardAwareScrollView contentContainerStyle={styles.inner} extraBottomPadding={96}>
        <View style={styles.logoArea}>
          <Ionicons name="key-outline" size={56} color={themeColors.primary} />
          <Text style={styles.title}>Nova senha</Text>
          <Text style={styles.subtitle}>Escolha uma senha segura para sua conta</Text>
        </View>

        <View style={styles.form}>
          {done ? (
            <View style={styles.successBox}>
              <Ionicons name="checkmark-circle-outline" size={44} color="#16A34A" />
              <Text style={styles.successText}>Senha atualizada com sucesso!</Text>
              <TouchableOpacity style={[styles.btn, { backgroundColor: themeColors.primary }]} onPress={handleComplete}>
                <Text style={styles.btnText}>Ir para o login</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <>
              <Text style={styles.label}>Nova senha</Text>
              <View style={styles.passwordWrapper}>
                <TextInput
                  style={styles.passwordInput}
                  value={password}
                  onChangeText={setPassword}
                  placeholder="Mínimo 6 caracteres"
                  placeholderTextColor="#9CA3AF"
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                />
                <TouchableOpacity onPress={() => setShowPassword(v => !v)} style={styles.eyeBtn}>
                  <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={20} color="#6B7280" />
                </TouchableOpacity>
              </View>

              <Text style={styles.label}>Confirmar senha</Text>
              <View style={styles.passwordWrapper}>
                <TextInput
                  style={styles.passwordInput}
                  value={confirm}
                  onChangeText={setConfirm}
                  placeholder="Repita a senha"
                  placeholderTextColor="#9CA3AF"
                  secureTextEntry={!showConfirm}
                  autoCapitalize="none"
                />
                <TouchableOpacity onPress={() => setShowConfirm(v => !v)} style={styles.eyeBtn}>
                  <Ionicons name={showConfirm ? 'eye-off-outline' : 'eye-outline'} size={20} color="#6B7280" />
                </TouchableOpacity>
              </View>

              <TouchableOpacity style={[styles.btn, { backgroundColor: themeColors.primary }]} onPress={handleUpdate} disabled={loading}>
                {loading
                  ? <ActivityIndicator color="#fff" />
                  : <Text style={styles.btnText}>Atualizar senha</Text>}
              </TouchableOpacity>

              <TouchableOpacity style={styles.linkBtn} onPress={handleComplete}>
                <Text style={styles.linkText}>Cancelar</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </KeyboardAwareScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F3F4F6' },
  inner: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 24, paddingVertical: 32 },
  logoArea: { alignItems: 'center', marginBottom: 40 },
  title: { fontSize: 26, fontWeight: '700', color: '#1F2937', marginTop: 12 },
  subtitle: { fontSize: 14, color: '#6B7280', marginTop: 6, textAlign: 'center' },
  form: { backgroundColor: '#fff', borderRadius: 16, padding: 24, shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 8, elevation: 3 },
  label: { fontSize: 13, fontWeight: '600', color: '#374151', marginBottom: 6, marginTop: 16 },
  passwordWrapper: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 10, backgroundColor: '#F9FAFB' },
  passwordInput: { flex: 1, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, color: '#111827' },
  eyeBtn: { paddingHorizontal: 12 },
  btn: { backgroundColor: '#2563EB', borderRadius: 10, paddingVertical: 14, alignItems: 'center', marginTop: 24 },
  btnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  linkBtn: { alignItems: 'center', marginTop: 16 },
  linkText: { color: '#6B7280', fontSize: 14 },
  successBox: { alignItems: 'center', paddingVertical: 8, gap: 14 },
  successText: { fontSize: 16, color: '#374151', textAlign: 'center', fontWeight: '600' },
})
