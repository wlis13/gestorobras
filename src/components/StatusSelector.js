import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../styles/globalStyles';
import {
  getStatusColor,
  getStatusIconName,
  STATUS_OPTIONS,
} from '../utils/helpers';

const AUTO_STATUS_VALUE = 'AUTO_STATUS';

const options = [
  { value: AUTO_STATUS_VALUE, label: 'Automático' },
  ...STATUS_OPTIONS.map((status) => ({ value: status, label: status })),
];

export default function StatusSelector({
  manualStatus,
  automaticStatus,
  effectiveStatus,
  onChange,
}) {
  return (
    <View>
      <Text style={styles.fieldLabel}>Seleção de status</Text>

      <View style={styles.optionRow}>
        {options.map((option) => {
          const isAutomatic = option.value === AUTO_STATUS_VALUE;
          const isSelected = isAutomatic
            ? !manualStatus
            : manualStatus === option.value;
          const selectedStatusColor = isAutomatic
            ? colors.secondary
            : getStatusColor(option.value);

          return (
            <TouchableOpacity
              key={option.value}
              style={[
                styles.optionButton,
                isSelected && {
                  borderColor: selectedStatusColor,
                  backgroundColor: selectedStatusColor + '18',
                },
              ]}
              activeOpacity={0.8}
              onPress={() => onChange(isAutomatic ? null : option.value)}
            >
              <Ionicons
                name={isAutomatic ? 'flash-outline' : getStatusIconName(option.value)}
                size={15}
                color={isSelected ? selectedStatusColor : colors.textSecondary}
              />
              <Text
                style={[
                  styles.optionText,
                  isSelected && { color: selectedStatusColor },
                ]}
              >
                {option.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <View
        style={[
          styles.statusBadge,
          {
            backgroundColor: getStatusColor(effectiveStatus) + '18',
            borderColor: getStatusColor(effectiveStatus) + '40',
          },
        ]}
      >
        <Ionicons
          name={getStatusIconName(effectiveStatus)}
          size={18}
          color={getStatusColor(effectiveStatus)}
        />
        <Text style={[styles.statusBadgeTxt, { color: getStatusColor(effectiveStatus) }]}>
          {effectiveStatus}
        </Text>
      </View>

      <Text style={styles.statusHint}>
        {manualStatus
          ? `Status manual ativo. Automático pelas datas: ${automaticStatus}.`
          : `Sem ajuste manual. O status será calculado automaticamente pelas datas: ${automaticStatus}.`}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  fieldLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.text,
    marginBottom: 10,
  },
  optionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  optionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.background,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  optionText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1.5,
    alignSelf: 'flex-start',
    marginTop: 14,
  },
  statusBadgeTxt: {
    fontSize: 15,
    fontWeight: '700',
  },
  statusHint: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 8,
  },
});
