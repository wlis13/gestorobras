// src/components/Card.js
import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { colors } from '../styles/globalStyles';
import { formatDate, getStatusColor, getStatusEmoji } from '../utils/helpers';

/**
 * Card de obra para exibição na lista da HomeScreen
 * Suporta onPress (abrir) e onLongPress (ações)
 */
export default function Card({ obra, onPress, onLongPress }) {
  const statusColor = getStatusColor(obra.status);

  return (
    <TouchableOpacity
      style={styles.card}
      onPress={onPress}
      onLongPress={onLongPress}
      activeOpacity={0.75}
    >
      {/* Barra colorida de status */}
      <View style={[styles.statusBar, { backgroundColor: statusColor }]} />

      <View style={styles.content}>
        {/* Cabeçalho: nome + badge de status */}
        <View style={styles.header}>
          <Text style={styles.name} numberOfLines={1}>
            {obra.name}
          </Text>
          <View style={[styles.badge, { backgroundColor: statusColor + '25' }]}>
            <Text style={[styles.badgeText, { color: statusColor }]}>
              {getStatusEmoji(obra.status)} {obra.status}
            </Text>
          </View>
        </View>

        {/* Cliente */}
        <Text style={styles.client}>👤 {obra.client}</Text>

        {/* Endereço (opcional) */}
        {obra.address ? (
          <Text style={styles.address} numberOfLines={1}>
            📍 {obra.address}
          </Text>
        ) : null}

        {/* Rodapé: data + contadores */}
        <View style={styles.footer}>
          <Text style={styles.date}>📅 {formatDate(obra.startDate)}</Text>
          <View style={styles.counters}>
            <Text style={styles.counter}>📷 {obra.photos?.length ?? 0}</Text>
            <Text style={styles.counter}>📄 {obra.documents?.length ?? 0}</Text>
            <Text style={styles.counter}>⚡ {obra.activities?.length ?? 0}</Text>
          </View>
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: 12,
    marginHorizontal: 16,
    marginVertical: 6,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.07,
    shadowRadius: 6,
    elevation: 3,
  },
  statusBar: {
    width: 5,
  },
  content: {
    flex: 1,
    padding: 14,
    gap: 5,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  name: {
    flex: 1,
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 20,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '600',
  },
  client: {
    fontSize: 13,
    color: colors.textSecondary,
  },
  address: {
    fontSize: 12,
    color: colors.textSecondary,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  date: {
    fontSize: 11,
    color: colors.textSecondary,
  },
  counters: {
    flexDirection: 'row',
    gap: 10,
  },
  counter: {
    fontSize: 11,
    color: colors.textSecondary,
  },
});