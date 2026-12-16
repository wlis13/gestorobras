// src/components/PhoneInput.js
//
// Campo Telefone/WhatsApp com seletor de código de país (bandeira +
// código de discagem de todos os países, com busca) no início do campo.
// O valor emitido/salvo inclui o código do país (ex.: "+351 912 345 678")
// e, ao editar um número já salvo com código, o seletor reconhece o país.

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, TextInput, StyleSheet, TouchableOpacity, Modal, FlatList,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { COUNTRIES, DEFAULT_COUNTRY_CODE } from '../data/countries';

// Países preferidos quando vários partilham o mesmo código de discagem
// (ex.: +1, +44, +7), para o reconhecimento do número salvo ser sensato.
const DIAL_PRIORITY = ['PT', 'ST', 'BR', 'AO', 'MZ', 'CV', 'US', 'GB', 'RU', 'AU', 'IT', 'FR', 'ES', 'DE'];
const PINNED_CODES = ['PT', 'ST', 'BR', 'AO', 'MZ', 'CV'];

const normalizeSearch = (value) =>
  String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

export function parsePhoneValue(value) {
  const raw = String(value ?? '').trim();
  if (!raw.startsWith('+')) {
    return { country: null, national: raw };
  }
  const digits = raw.replace(/[^\d+]/g, '');
  // Maior código de discagem que casa com o início do número.
  let best = null;
  COUNTRIES.forEach((country) => {
    if (digits.startsWith(country.dial)) {
      if (!best || country.dial.length > best.dial.length) best = country;
    }
  });
  if (!best) return { country: null, national: raw };
  const sameDial = COUNTRIES.filter((country) => country.dial === best.dial);
  const preferred =
    DIAL_PRIORITY.map((code) => sameDial.find((country) => country.code === code)).find(Boolean) ||
    best;
  return {
    country: preferred,
    national: raw.slice(best.dial.length).trim(),
  };
}

export default function PhoneInput({
  label,
  value,
  onChangeText,
  placeholder = 'Ex.: 912 345 678',
  editable = true,
  error,
}) {
  const { colors } = useTheme();
  const [country, setCountry] = useState(
    () =>
      parsePhoneValue(value).country ||
      COUNTRIES.find((item) => item.code === DEFAULT_COUNTRY_CODE) ||
      COUNTRIES[0]
  );
  const [national, setNational] = useState(() => parsePhoneValue(value).national);
  const [pickerVisible, setPickerVisible] = useState(false);
  const [search, setSearch] = useState('');
  const lastEmittedRef = useRef(value ?? '');

  const emit = (nextCountry, nextNational) => {
    const trimmed = String(nextNational ?? '').trim();
    const nextValue = trimmed ? `${nextCountry.dial} ${trimmed}` : '';
    lastEmittedRef.current = nextValue;
    onChangeText?.(nextValue);
  };

  // Sincroniza quando o valor vem de fora (ex.: empresa carregada do
  // banco), reconhecendo o código do país já salvo.
  useEffect(() => {
    if ((value ?? '') === lastEmittedRef.current) return;
    const parsed = parsePhoneValue(value);
    if (parsed.country) setCountry(parsed.country);
    setNational(parsed.national);
    lastEmittedRef.current = value ?? '';
  }, [value]);

  const filteredCountries = useMemo(() => {
    const query = normalizeSearch(search);
    const pinned = PINNED_CODES
      .map((code) => COUNTRIES.find((item) => item.code === code))
      .filter(Boolean);
    const rest = COUNTRIES.filter((item) => !PINNED_CODES.includes(item.code));
    const ordered = [...pinned, ...rest];
    if (!query) return ordered;
    return ordered.filter(
      (item) =>
        normalizeSearch(item.name).includes(query) ||
        item.dial.replace('+', '').startsWith(query.replace('+', '')) ||
        item.code.toLowerCase() === query
    );
  }, [search]);

  const selectCountry = (nextCountry) => {
    setCountry(nextCountry);
    setPickerVisible(false);
    setSearch('');
    emit(nextCountry, national);
  };

  return (
    <View style={styles.wrapper}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View style={[styles.row, error && styles.rowError]}>
        <TouchableOpacity
          style={styles.countryButton}
          onPress={() => editable && setPickerVisible(true)}
          activeOpacity={0.7}
          disabled={!editable}
        >
          <Text style={styles.flag}>{country.flag}</Text>
          <Text style={styles.dial}>{country.dial}</Text>
          <Ionicons name="chevron-down" size={14} color={colors.textSecondary} />
        </TouchableOpacity>
        <View style={styles.divider} />
        <TextInput
          style={styles.input}
          value={national}
          onChangeText={(text) => {
            // Se colarem o número completo com +, reconhece o país.
            if (text.trim().startsWith('+')) {
              const parsed = parsePhoneValue(text);
              if (parsed.country) {
                setCountry(parsed.country);
                setNational(parsed.national);
                emit(parsed.country, parsed.national);
                return;
              }
            }
            setNational(text);
            emit(country, text);
          }}
          placeholder={placeholder}
          placeholderTextColor={colors.textSecondary}
          keyboardType="phone-pad"
          editable={editable}
        />
      </View>
      {error ? <Text style={styles.errorText}>{error}</Text> : null}

      <Modal visible={pickerVisible} animationType="slide" onRequestClose={() => setPickerVisible(false)}>
        <View style={[styles.modal, { backgroundColor: colors.background }]}>
          <View style={styles.modalHeader}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>Código do país</Text>
            <TouchableOpacity onPress={() => setPickerVisible(false)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Ionicons name="close" size={24} color={colors.text} />
            </TouchableOpacity>
          </View>
          <View style={[styles.searchWrap, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Ionicons name="search-outline" size={18} color={colors.textSecondary} />
            <TextInput
              style={[styles.searchInput, { color: colors.text }]}
              value={search}
              onChangeText={setSearch}
              placeholder="Buscar país ou código (ex.: Portugal, 351)"
              placeholderTextColor={colors.textSecondary}
              autoCapitalize="none"
              autoCorrect={false}
            />
            {search ? (
              <TouchableOpacity onPress={() => setSearch('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <Ionicons name="close-circle" size={18} color={colors.textSecondary} />
              </TouchableOpacity>
            ) : null}
          </View>
          <FlatList
            data={filteredCountries}
            keyExtractor={(item) => item.code}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => (
              <TouchableOpacity
                style={[styles.countryRow, item.code === country.code && { backgroundColor: colors.primarySoft }]}
                onPress={() => selectCountry(item)}
                activeOpacity={0.7}
              >
                <Text style={styles.countryFlag}>{item.flag}</Text>
                <Text style={[styles.countryName, { color: colors.text }]}>{item.name}</Text>
                <Text style={[styles.countryDial, { color: colors.textSecondary }]}>{item.dial}</Text>
                {item.code === country.code ? (
                  <Ionicons name="checkmark-circle" size={18} color={colors.primary} />
                ) : null}
              </TouchableOpacity>
            )}
            ListEmptyComponent={
              <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
                Nenhum país encontrado.
              </Text>
            }
          />
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { marginBottom: 16 },
  label: { fontSize: 14, fontWeight: '600', color: '#1A1A2E', marginBottom: 6 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F9FAFB',
    borderWidth: 1.5,
    borderColor: '#E5E7EB',
    borderRadius: 10,
    paddingHorizontal: 12,
  },
  rowError: { borderColor: '#F44336' },
  countryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 12,
    paddingRight: 4,
  },
  flag: { fontSize: 18 },
  dial: { fontSize: 15, fontWeight: '600', color: '#1A1A2E' },
  divider: { width: 1, alignSelf: 'stretch', backgroundColor: '#E5E7EB', marginHorizontal: 8 },
  input: { flex: 1, fontSize: 15, color: '#1A1A2E', paddingVertical: 12 },
  errorText: { fontSize: 12, color: '#F44336', marginTop: 4 },
  modal: { flex: 1, paddingTop: 48 },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  modalTitle: { fontSize: 18, fontWeight: '700' },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginBottom: 8,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    minHeight: 44,
  },
  searchInput: { flex: 1, fontSize: 14, paddingVertical: 8 },
  countryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  countryFlag: { fontSize: 22 },
  countryName: { flex: 1, fontSize: 15 },
  countryDial: { fontSize: 14, fontWeight: '600' },
  emptyText: { textAlign: 'center', marginTop: 32, fontSize: 14 },
});
