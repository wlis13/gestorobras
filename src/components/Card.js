// src/components/Card.js
import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../styles/globalStyles';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { isWorkshopBranch } from '../services/companyService';
import { formatDate, getStatusColor, getStatusIconName } from '../utils/helpers';

const formatAreaValue = (value) => {
  const parsed = Number.parseFloat(value);

  if (!Number.isFinite(parsed)) return '0';

  return parsed
    .toFixed(parsed % 1 === 0 ? 0 : 2)
    .replace('.', ',');
};

/**
 * Card de obra para exibição na lista da HomeScreen
 * Suporta onPress (abrir) e onLongPress (ações)
 */
export default function Card({ obra, onPress, onLongPress }) {
  const { colors: themeColors } = useTheme();
  const { company } = useAuth();
  const isWorkshop = isWorkshopBranch(company);
  const statusColor = getStatusColor(obra.status);

  return (
    <TouchableOpacity
      style={[styles.card, { backgroundColor: themeColors.surface }]}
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
            <Ionicons name={getStatusIconName(obra.status)} size={11} color={statusColor} />
            <Text style={[styles.badgeText, { color: statusColor }]}>
              {obra.status}
            </Text>
          </View>
        </View>

        {/* Cliente */}
        <View style={styles.infoRow}>
          <Ionicons name="person-outline" size={13} color={colors.textSecondary} />
          <Text style={styles.infoTxt}>{obra.client}</Text>
        </View>

        {/* Endereço (opcional) */}
        {obra.address ? (
          <View style={styles.infoRow}>
            <Ionicons name="location-outline" size={13} color={colors.textSecondary} />
            <Text style={styles.infoTxt} numberOfLines={1}>{obra.address}</Text>
          </View>
        ) : null}

        {!isWorkshop ? (
          <View style={styles.infoRow}>
            <Ionicons name="square-outline" size={13} color={colors.textSecondary} />
            <Text style={styles.infoTxt}>
              {`Total em M²: ${formatAreaValue(obra.totalAreaM2)}`}
            </Text>
          </View>
        ) : null}

        {/* Rodapé: data + contadores */}
        <View style={styles.footer}>
          <View style={styles.infoRow}>
            <Ionicons name="calendar-outline" size={11} color={colors.textSecondary} />
            <Text style={styles.date}>{formatDate(obra.startDate)}</Text>
          </View>
          <View style={styles.counters}>
            <View style={styles.counter}>
              <Ionicons name="camera-outline" size={12} color={colors.textSecondary} />
              <Text style={styles.counterTxt}>{obra.photos?.length ?? 0}</Text>
            </View>
            <View style={styles.counter}>
              <Ionicons name="document-outline" size={12} color={colors.textSecondary} />
              <Text style={styles.counterTxt}>{obra.documents?.length ?? 0}</Text>
            </View>
            <View style={styles.counter}>
              <Ionicons name="flash-outline" size={12} color={colors.textSecondary} />
              <Text style={styles.counterTxt}>{obra.activities?.length ?? 0}</Text>
            </View>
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
  statusBar: { width: 5 },
  content: { flex: 1, padding: 14, gap: 5 },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  name: { flex: 1, fontSize: 16, fontWeight: '700', color: colors.text },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 20 },
  badgeText: { fontSize: 11, fontWeight: '600' },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  infoTxt: { fontSize: 13, color: colors.textSecondary, flex: 1 },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  date: { fontSize: 11, color: colors.textSecondary },
  counters: { flexDirection: 'row', gap: 10 },
  counter: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  counterTxt: { fontSize: 11, color: colors.textSecondary },
});
