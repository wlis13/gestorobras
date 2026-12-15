// src/components/Button.js
import React from 'react';
import {
  TouchableOpacity,
  Text,
  StyleSheet,
  ActivityIndicator,
  View,
} from 'react-native';
import { useTheme } from '../context/ThemeContext';

/**
 * Botão reutilizável com suporte a variantes, loading e ícone
 *
 * Variantes: 'primary' | 'secondary' | 'outline' | 'danger' | 'accent'
 */
export default function Button({
  title,
  onPress,
  variant = 'primary',
  loading = false,
  disabled = false,
  icon = null,
  style,
  textStyle,
}) {
  const { colors } = useTheme();
  const isDisabled = disabled || loading;

  const variantStyle =
    variant === 'secondary'
      ? { backgroundColor: colors.secondary }
      : variant === 'outline'
        ? { backgroundColor: 'transparent', borderWidth: 2, borderColor: colors.primary }
        : variant === 'danger'
          ? { backgroundColor: colors.danger }
          : variant === 'accent'
            ? { backgroundColor: colors.accent }
            : { backgroundColor: colors.primary };
  const variantTextStyle =
    variant === 'outline'
      ? { color: colors.primary }
      : variant === 'accent'
        ? { color: colors.onAccent }
        : variant === 'secondary'
          ? { color: colors.onSecondary }
          : { color: colors.onPrimary };

  return (
    <TouchableOpacity
      style={[
        styles.base,
        variantStyle,
        isDisabled && styles.disabled,
        style,
      ]}
      onPress={onPress}
      disabled={isDisabled}
      activeOpacity={0.8}
    >
      {loading ? (
        <ActivityIndicator
          color={variant === 'outline' ? colors.primary : variant === 'accent' ? colors.onAccent : '#FFFFFF'}
          size="small"
        />
      ) : (
        <View style={styles.content}>
          {icon && <View style={styles.iconWrapper}>{icon}</View>}
          <Text
            style={[
              styles.text,
              variantTextStyle,
              textStyle,
            ]}
          >
            {title}
          </Text>
        </View>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  base: {
    paddingVertical: 14,
    paddingHorizontal: 24,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 50,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconWrapper: {
    marginRight: 4,
  },
  disabled: {
    opacity: 0.5,
  },
  // Textos
  text: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
  },
});