// src/screens/ConfiguracoesScreen.js
//
// Configurações da empresa (última opção do menu). Por ora reúne as
// Integrações; novas opções entram aqui. Só owner/admin, mesmo
// padrão de Finanças: funcionário não vê o menu e, se chegar aqui,
// vê o bloqueio.

import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { canManageIntegrations } from '../services/integrationService';

const SETTINGS_ITEMS = [
  {
    id: 'integracoes',
    label: 'Integrações',
    description: 'Conecte serviços externos, como o Moloni para emitir faturas.',
    icon: 'link-outline',
    screen: 'Integracoes',
  },
];

export default function ConfiguracoesScreen({ navigation }) {
  const { user } = useAuth();
  const { colors } = useTheme();
  const allowed = canManageIntegrations(user);

  if (!allowed) {
    return (
      <View style={[styles.blockedContainer, { backgroundColor: colors.background }]}>
        <Ionicons name="lock-closed-outline" size={44} color={colors.primary} />
        <Text style={[styles.blockedTitle, { color: colors.text }]}>Acesso restrito</Text>
        <Text style={[styles.blockedText, { color: colors.textSecondary }]}>
          As configurações da empresa são acessíveis somente ao administrador.
        </Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={styles.content}
    >
      {SETTINGS_ITEMS.map((item) => (
        <Pressable
          key={item.id}
          onPress={() => navigation.navigate(item.screen)}
          accessibilityRole="button"
          accessibilityLabel={item.label}
          style={({ pressed }) => [
            styles.item,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              opacity: pressed ? 0.85 : 1,
            },
          ]}
        >
          <View style={[styles.itemIconWrap, { backgroundColor: colors.primarySoft }]}>
            <Ionicons name={item.icon} size={24} color={colors.primary} />
          </View>
          <View style={styles.itemTexts}>
            <Text style={[styles.itemLabel, { color: colors.text }]}>{item.label}</Text>
            <Text style={[styles.itemDescription, { color: colors.textSecondary }]}>
              {item.description}
            </Text>
          </View>
          <Ionicons name="chevron-forward-outline" size={18} color={colors.textSecondary} />
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 16,
    gap: 12,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    padding: 16,
    minHeight: 72,
  },
  itemIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  itemTexts: {
    flex: 1,
    minWidth: 0,
  },
  itemLabel: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 2,
  },
  itemDescription: {
    fontSize: 13,
    lineHeight: 18,
  },
  blockedContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  blockedTitle: {
    fontSize: 18,
    fontWeight: '700',
    marginTop: 14,
    marginBottom: 6,
  },
  blockedText: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
});
