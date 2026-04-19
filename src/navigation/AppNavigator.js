// src/navigation/AppNavigator.js
import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';

import HomeScreen from '../screens/HomeScreen';
import NovaObraScreen from '../screens/NovaObraScreen';
import EditObraScreen from '../screens/EditObraScreen';
import ObraDetalhesScreen from '../screens/ObraDetalhesScreen';
import AtividadesScreen from '../screens/AtividadesScreen';
import CreateActivityScreen from '../screens/CreateActivityScreen';
import FotosScreen from '../screens/FotosScreen';
import EditPhotoScreen from '../screens/EditPhotoScreen';
import DocumentosScreen from '../screens/DocumentosScreen';
import EditDocumentScreen from '../screens/EditDocumentScreen';
import MaterialsListScreen from '../screens/Materials/MaterialsListScreen';
import CreateMaterialScreen from '../screens/Materials/CreateMaterialScreen';
import ObraMateriaisScreen from '../screens/ObraMateriaisScreen';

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
          options={({ navigation: nav }) => ({
            headerTitle: () => (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Ionicons name="construct-outline" size={24} color="#FFFFFF" />
                <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 17 }}>
                  Gestor de Obras
                </Text>
              </View>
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

        {/* Formulário de criação de obra */}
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
          name="CreateActivity"
          component={CreateActivityScreen}
          options={({ route }) =>
            ({ title: route.params?.activity ? 'Editar Atividade' : 'Nova Atividade' })
          }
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
          name="Documentos"
          component={DocumentosScreen}
          options={{ title: 'Documentos' }}
        />
        <Stack.Screen
          name="EditDocument"
          component={EditDocumentScreen}
          options={{ title: 'Editar Documento' }}
        />

        {/* Materiais da obra */}
        <Stack.Screen
          name="Materiais"
          component={ObraMateriaisScreen}
          options={{ title: 'Materiais' }}
        />

        {/* Catálogo global de materiais */}
        <Stack.Screen
          name="MaterialsList"
          component={MaterialsListScreen}
          options={{ title: 'Catálogo de Materiais' }}
        />
        <Stack.Screen
          name="CreateMaterial"
          component={CreateMaterialScreen}
          options={({ route }) => ({
            title: route.params?.materialId ? 'Editar Material' : 'Novo Material',
          })}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
