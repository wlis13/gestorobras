import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator, Linking } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';

import { useAuth } from '../context/AuthContext';

import HomeScreen from '../screens/HomeScreen';
import NovaObraScreen from '../screens/NovaObraScreen';
import EditObraScreen from '../screens/EditObraScreen';
import ObraDetalhesScreen from '../screens/ObraDetalhesScreen';
import AtividadesScreen from '../screens/AtividadesScreen';
import CreateActivityScreen from '../screens/CreateActivityScreen';
import FotosScreen from '../screens/FotosScreen';
import EditPhotoScreen from '../screens/EditPhotoScreen';
import PhotoViewerScreen from '../screens/PhotoViewerScreen';
import DocumentosScreen from '../screens/DocumentosScreen';
import EditDocumentScreen from '../screens/EditDocumentScreen';
import MaterialsListScreen from '../screens/Materials/MaterialsListScreen';
import CreateMaterialScreen from '../screens/Materials/CreateMaterialScreen';
import ObraMateriaisScreen from '../screens/ObraMateriaisScreen';
import LoginScreen from '../screens/Auth/LoginScreen';
import RegisterScreen from '../screens/Auth/RegisterScreen';
import ForgotPasswordScreen from '../screens/Auth/ForgotPasswordScreen';
import ResetPasswordScreen from '../screens/Auth/ResetPasswordScreen';
import { parseAuthParamsFromUrl } from '../utils/authRecovery';

import { colors } from '../styles/globalStyles';

const Stack = createNativeStackNavigator();

const defaultScreenOptions = {
  headerStyle: {
    backgroundColor: colors.primary,
  },
  headerTintColor: '#FFFFFF',
  headerTitleStyle: {
    fontWeight: '700',
    fontSize: 17,
  },
  headerBackTitle: 'Voltar',
  contentStyle: {
    backgroundColor: colors.background,
  },
};

function AuthStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="Login" component={LoginScreen} />
      <Stack.Screen name="Register" component={RegisterScreen} />
      <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
      <Stack.Screen name="ResetPassword" component={ResetPasswordScreen} />
    </Stack.Navigator>
  );
}

function AppStack({ onLogout }) {
  return (
    <Stack.Navigator screenOptions={defaultScreenOptions}>
      <Stack.Screen
        name="Home"
        component={HomeScreen}
        options={({ navigation: nav }) => ({
          headerTitle: () => (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Ionicons name="construct-outline" size={24} color="#FFFFFF" />
              <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 17 }}>
                Gestor de Obras
              </Text>
            </View>
          ),
          headerLeft: () => (
            <TouchableOpacity
              onPress={onLogout}
              style={{ marginLeft: 4 }}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons name="log-out-outline" size={24} color="#FFFFFF" />
            </TouchableOpacity>
          ),
          headerRight: () => (
            <TouchableOpacity
              onPress={() => nav.navigate('MaterialsList')}
              style={{ marginRight: 4 }}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons name="cube-outline" size={24} color="#FFFFFF" />
            </TouchableOpacity>
          ),
        })}
      />

      <Stack.Screen
        name="NovaObra"
        component={NovaObraScreen}
        options={{ title: 'Nova Obra' }}
      />
      <Stack.Screen
        name="EditObra"
        component={EditObraScreen}
        options={{ title: 'Editar Obra' }}
      />

      <Stack.Screen
        name="ObraDetalhes"
        component={ObraDetalhesScreen}
        options={({ route }) => ({
          title: route.params?.obraName || 'Detalhes',
        })}
      />

      <Stack.Screen
        name="Atividades"
        component={AtividadesScreen}
        options={{ title: 'Atividades' }}
      />
      <Stack.Screen
        name="CreateActivity"
        component={CreateActivityScreen}
        options={({ route }) => ({
          title: route.params?.activity ? 'Editar Atividade' : 'Nova Atividade',
        })}
      />
      <Stack.Screen
        name="Fotos"
        component={FotosScreen}
        options={{ title: 'Galeria de Fotos' }}
      />
      <Stack.Screen
        name="EditPhoto"
        component={EditPhotoScreen}
        options={{ title: 'Editar Foto' }}
      />
      <Stack.Screen
        name="PhotoViewer"
        component={PhotoViewerScreen}
        options={{
          headerShown: false,
          animation: 'fade',
          contentStyle: { backgroundColor: '#000000' },
        }}
      />
      <Stack.Screen
        name="Documentos"
        component={DocumentosScreen}
        options={{ title: 'Documentos' }}
      />
      <Stack.Screen
        name="EditDocument"
        component={EditDocumentScreen}
        options={{ title: 'Editar Documento' }}
      />

      <Stack.Screen
        name="Materiais"
        component={ObraMateriaisScreen}
        options={{ title: 'Materiais' }}
      />

      <Stack.Screen
        name="MaterialsList"
        component={MaterialsListScreen}
        options={{ title: 'Catalogo de Materiais' }}
      />
      <Stack.Screen
        name="CreateMaterial"
        component={CreateMaterialScreen}
        options={({ route }) => ({
          title: route.params?.materialId ? 'Editar Material' : 'Novo Material',
        })}
      />
    </Stack.Navigator>
  );
}

function parseFragment(url) {
  try {
    const hashIdx = url.indexOf('#')
    const queryIdx = url.indexOf('?')
    let fragment = ''

    if (hashIdx !== -1) {
      fragment = url.slice(hashIdx + 1)
    } else if (queryIdx !== -1) {
      fragment = url.slice(queryIdx + 1)
    }

    if (!fragment) return {}

    const params = {}
    fragment.split('&').forEach(pair => {
      const eqIdx = pair.indexOf('=')
      if (eqIdx === -1) return
      try {
        const k = decodeURIComponent(pair.slice(0, eqIdx))
        const v = decodeURIComponent(pair.slice(eqIdx + 1))
        if (k) params[k] = v
      } catch {
        // par malformado — ignorar sem quebrar os demais
      }
    })

    return params
  } catch {
    return {}
  }
}

export default function AppNavigator() {
  const { user, loading, logout } = useAuth();
  const [resetSession, setResetSession] = useState(null);

  useEffect(() => {
    function handleUrl(url) {
      if (!url) return

      console.log('[DeepLink] URL recebida:', url)
      const params = parseAuthParamsFromUrl(url)
      console.log('[DeepLink] type:', params.type, '| access_token presente:', Boolean(params.access_token))

      if (params.type === 'recovery' && params.access_token) {
        console.log('[DeepLink] Fluxo de recuperação detectado — navegando para ResetPassword')
        setResetSession({
          accessToken: params.access_token,
          refreshToken: params.refresh_token ?? null,
        })
      }
    }

    Linking.getInitialURL()
      .then(url => {
        console.log('[DeepLink] getInitialURL:', url)
        handleUrl(url)
      })
      .catch(err => console.error('[DeepLink] Erro em getInitialURL:', err))

    const sub = Linking.addEventListener('url', ({ url }) => handleUrl(url))
    return () => sub.remove()
  }, []);

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#F3F4F6' }}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (resetSession) {
    return (
      <NavigationContainer>
        <Stack.Navigator screenOptions={{ headerShown: false }}>
          <Stack.Screen name="ResetPassword">
            {() => (
              <ResetPasswordScreen
                accessToken={resetSession.accessToken}
                refreshToken={resetSession.refreshToken}
                onComplete={() => setResetSession(null)}
              />
            )}
          </Stack.Screen>
        </Stack.Navigator>
      </NavigationContainer>
    );
  }

  return (
    <NavigationContainer>
      {user ? <AppStack onLogout={logout} /> : <AuthStack />}
    </NavigationContainer>
  );
}
