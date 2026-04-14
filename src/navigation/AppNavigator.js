// src/navigation/AppNavigator.js
import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import HomeScreen from '../screens/HomeScreen';
import NovaObraScreen from '../screens/NovaObraScreen';
import ObraDetalhesScreen from '../screens/ObraDetalhesScreen';
import AtividadesScreen from '../screens/AtividadesScreen';
import FotosScreen from '../screens/FotosScreen';
import DocumentosScreen from '../screens/DocumentosScreen';

import { colors } from '../styles/globalStyles';

const Stack = createNativeStackNavigator();

// Opções de cabeçalho padrão — aplicadas em todas as telas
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

export default function AppNavigator() {
  return (
    <NavigationContainer>
      <Stack.Navigator screenOptions={defaultScreenOptions}>
        {/* Tela inicial — lista de obras */}
        <Stack.Screen
          name="Home"
          component={HomeScreen}
          options={{ title: '🏗️ Gestor de Obras' }}
        />

        {/* Formulário de criação de obra */}
        <Stack.Screen
          name="NovaObra"
          component={NovaObraScreen}
          options={{ title: 'Nova Obra' }}
        />

        {/* Detalhes da obra com abas */}
        <Stack.Screen
          name="ObraDetalhes"
          component={ObraDetalhesScreen}
          options={({ route }) => ({
            title: route.params?.obraName || 'Detalhes',
          })}
        />

        {/* Sub-telas de cada obra */}
        <Stack.Screen
          name="Atividades"
          component={AtividadesScreen}
          options={{ title: 'Atividades' }}
        />
        <Stack.Screen
          name="Fotos"
          component={FotosScreen}
          options={{ title: 'Galeria de Fotos' }}
        />
        <Stack.Screen
          name="Documentos"
          component={DocumentosScreen}
          options={{ title: 'Documentos' }}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}