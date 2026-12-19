// src/screens/IntegracoesScreen.js
//
// Integrações da empresa. Primeira integração: Moloni (faturação
// certificada em Portugal). Cada empresa conecta a própria conta
// Moloni; a fatura oficial sai pelo Moloni e o Gestor Obras cuida da
// obra, do orçamento e das finanças do dia a dia.
//
// Só owner/admin (mesmo padrão de Finanças). Enquanto o registro de
// desenvolvedor Moloni não estiver ativo, o card mostra "Não
// conectado" e o botão explica que a integração aguarda ativação,
// sem fingir que conectou. Ver src/services/integrationService.js.

import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import {
  canManageIntegrations,
  getMoloniIntegrationStatus,
  startMoloniConnection,
} from '../services/integrationService';

export default function IntegracoesScreen() {
  const { user, company } = useAuth();
  const { colors } = useTheme();
  const allowed = canManageIntegrations(user);
  const [status, setStatus] = useState(null);
  const [connecting, setConnecting] = useState(false);

  useEffect(() => {
    let mounted = true;
    if (allowed) {
      getMoloniIntegrationStatus()
        .then((result) => {
          if (mounted) setStatus(result);
        })
        .catch(() => {
          if (mounted) {
            setStatus({ connected: false, configured: false, status: 'awaiting_activation' });
          }
        });
    }
    return () => {
      mounted = false;
    };
  }, [allowed]);

  const handleConnect = useCallback(async () => {
    if (connecting) return;
    setConnecting(true);
    try {
      const result = await startMoloniConnection();
      if (!result.ok) {
        Alert.alert('Integração com o Moloni', result.message);
      }
    } catch (error) {
      Alert.alert(
        'Integração com o Moloni',
        'Não foi possível iniciar a conexão agora. Tente novamente mais tarde.'
      );
    } finally {
      setConnecting(false);
    }
  }, [connecting]);

  if (!allowed) {
    return (
      <View style={[styles.blockedContainer, { backgroundColor: colors.background }]}>
        <Ionicons name="lock-closed-outline" size={44} color={colors.primary} />
        <Text style={[styles.blockedTitle, { color: colors.text }]}>Acesso restrito</Text>
        <Text style={[styles.blockedText, { color: colors.textSecondary }]}>
          As integrações da empresa são acessíveis somente ao administrador.
        </Text>
      </View>
    );
  }

  const connected = Boolean(status?.connected);

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={styles.content}
    >
      <View
        style={[
          styles.card,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        <View style={styles.cardHeader}>
          <View style={[styles.cardIconWrap, { backgroundColor: colors.primarySoft }]}>
            <Ionicons name="receipt-outline" size={26} color={colors.primary} />
          </View>
          <View style={styles.cardTitles}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>Moloni</Text>
            <Text style={[styles.cardSubtitle, { color: colors.textSecondary }]}>
              Faturação certificada em Portugal
            </Text>
          </View>
          <View
            style={[
              styles.statusBadge,
              { backgroundColor: connected ? colors.primarySoft : colors.background },
            ]}
          >
            <Ionicons
              name={connected ? 'checkmark-circle-outline' : 'ellipse-outline'}
              size={15}
              color={connected ? colors.primary : colors.textSecondary}
            />
            <Text
              style={[
                styles.statusText,
                { color: connected ? colors.primary : colors.textSecondary },
              ]}
            >
              {connected ? 'Conectado' : 'Não conectado'}
            </Text>
          </View>
        </View>

        <Text style={[styles.cardText, { color: colors.textSecondary }]}>
          Com o Moloni conectado, a fatura oficial da sua empresa é emitida pelo
          Moloni, programa certificado pela Autoridade Tributária, a partir dos
          dados da obra e do orçamento no Gestor Obras.
        </Text>
        <Text style={[styles.cardText, { color: colors.textSecondary }]}>
          Cada empresa conecta a própria conta Moloni, com login seguro na página
          oficial do Moloni. É necessário um plano Moloni com acesso à API, a
          partir do plano Flex.
        </Text>
        {company?.name ? (
          <Text style={[styles.cardText, { color: colors.textSecondary }]}>
            A conexão valerá somente para a empresa {company.name}.
          </Text>
        ) : null}

        <Pressable
          onPress={handleConnect}
          disabled={connecting || connected}
          accessibilityRole="button"
          accessibilityLabel="Conectar com Moloni"
          style={({ pressed }) => [
            styles.connectButton,
            {
              backgroundColor: colors.primary,
              opacity: connecting || connected ? 0.6 : pressed ? 0.85 : 1,
            },
          ]}
        >
          {connecting ? (
            <ActivityIndicator color={colors.onPrimary} />
          ) : (
            <>
              <Ionicons name="link-outline" size={20} color={colors.onPrimary} />
              <Text style={[styles.connectButtonText, { color: colors.onPrimary }]}>
                Conectar com Moloni
              </Text>
            </>
          )}
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 16,
  },
  card: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 16,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  cardIconWrap: {
    width: 52,
    height: 52,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  cardTitles: {
    flex: 1,
    minWidth: 0,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  cardSubtitle: {
    fontSize: 13,
    marginTop: 1,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    gap: 5,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '700',
  },
  cardText: {
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 10,
  },
  connectButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 10,
    paddingVertical: 14,
    minHeight: 52,
    marginTop: 4,
  },
  connectButtonText: {
    fontSize: 15,
    fontWeight: '700',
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
