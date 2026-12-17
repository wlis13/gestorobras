// src/screens/FinancasScreen.js
//
// Módulo Finanças: gestão financeira total da empresa E obra por obra
// (serviço por serviço nas oficinas). Só para owner/admin — member
// não vê o menu e, se chegar aqui, vê bloqueio; o banco também barra
// via RLS. Exporta planilha XLSX formatada (Google Sheets/Excel) com resumo
// total, resultado por obra/serviço e lançamentos.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';

import { useAuth } from '../context/AuthContext';
import { useObras } from '../context/ObraContext';
import { useTheme } from '../context/ThemeContext';
import KeyboardAwareScrollView from '../components/KeyboardAwareScrollView';
import { getBranchTerms } from '../services/companyService';
import {
  canAccessFinances,
  createFinancialEntry,
  deleteFinancialEntry,
  listFinancialEntries,
  updateFinancialEntry,
} from '../services/financeService';
import {
  PAYMENT_METHODS,
  averageDurationDays,
  buildFinanceXlsxBase64,
  filterEntries,
  financeCategoriesFor,
  formatMoney,
  parseMoneyInput,
  periodRange,
  rankingByWork,
  summarizeEntries,
  worksInPeriod,
  isWorkFinished,
} from '../utils/finance';

const PERIODS = [
  { id: 'mes', label: 'Este mês' },
  { id: '6meses', label: '6 meses' },
  { id: 'ano', label: 'Este ano' },
  { id: 'tudo', label: 'Tudo' },
  { id: 'personalizado', label: 'Personalizado' },
];

function todayKey() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function dateLabel(key) {
  const m = String(key || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : key || '';
}

function parseDateInput(text) {
  const m = String(text || '').trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return null;
  const [, dd, mm, yyyy] = m;
  const d = new Date(Number(yyyy), Number(mm) - 1, Number(dd));
  if (
    d.getDate() !== Number(dd) ||
    d.getMonth() !== Number(mm) - 1 ||
    d.getFullYear() !== Number(yyyy)
  ) {
    return null;
  }
  return `${yyyy}-${mm}-${dd}`;
}

function dateFromLabel(text) {
  const key = parseDateInput(text);
  if (!key) return new Date();
  const [yyyy, mm, dd] = key.split('-').map(Number);
  // Meio-dia evita a data mudar por fuso horário.
  return new Date(yyyy, mm - 1, dd, 12);
}

function labelFromDate(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
}

// Campo de data tocável: mostra dd/mm/aaaa e abre o calendário nativo.
// Cancelar não altera o valor nem o restante do formulário.
function DatePickerField({ label, value, placeholder, colors, onPress, style }) {
  return (
    <View style={style}>
      {label ? (
        <Text style={[styles.dateFieldLabel, { color: colors.text }]}>{label}</Text>
      ) : null}
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${label || 'Data'}: ${value || placeholder || 'selecionar data'}`}
        style={({ pressed }) => [
          styles.dateButton,
          {
            backgroundColor: colors.surface,
            borderColor: pressed ? colors.primary : colors.border,
          },
        ]}
      >
        <Ionicons name="calendar-outline" size={20} color={colors.primary} />
        <Text
          style={[
            styles.dateButtonText,
            { color: value ? colors.text : colors.textSecondary },
          ]}
        >
          {value || placeholder || 'Selecionar data'}
        </Text>
        <Ionicons name="chevron-down" size={18} color={colors.textSecondary} />
      </Pressable>
    </View>
  );
}

const descriptionWithLegacyNotes = (entry) => {
  const description = (entry.description || '').trim();
  const notes = (entry.notes || '').trim();
  if (!notes || description.includes(notes)) return description;
  return description ? `${description} — ${notes}` : notes;
};

const emptyForm = () => ({
  id: null,
  type: 'entrada',
  description: '',
  category: 'Cliente',
  amount: '',
  date: dateLabel(todayKey()),
  obraId: null,
  paymentMethod: 'Transferência',
  status: 'pago',
});

export default function FinancasScreen({ route }) {
  const { user, company, companyId } = useAuth();
  const { obras } = useObras();
  const { colors } = useTheme();
  const terms = getBranchTerms(company);
  const allowed = canAccessFinances(user);

  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [period, setPeriod] = useState('6meses');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [obraFilter, setObraFilter] = useState(route?.params?.obraId || null);
  const [formVisible, setFormVisible] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [datePickerField, setDatePickerField] = useState(null);
  const [pickerDate, setPickerDate] = useState(() => new Date());
  const [exporting, setExporting] = useState(false);
  const [selectedWork, setSelectedWork] = useState(null);

  const load = useCallback(async () => {
    if (!allowed || !companyId) {
      setLoading(false);
      return;
    }
    const { data, error } = await listFinancialEntries(companyId);
    setEntries(data || []);
    if (error && !(data || []).length) {
      Alert.alert(
        'Finanças',
        'Não foi possível carregar os lançamentos agora. Verifique a internet e tente de novo.'
      );
    }
    setLoading(false);
  }, [allowed, companyId]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (route?.params?.obraId) setObraFilter(route.params.obraId);
  }, [route?.params?.obraId]);

  const range = useMemo(
    () =>
      periodRange(period, {
        start: parseDateInput(customStart),
        end: parseDateInput(customEnd),
      }),
    [period, customStart, customEnd]
  );
  const periodLabel =
    PERIODS.find((p) => p.id === period)?.label || 'Período';

  const visibleEntries = useMemo(
    () => filterEntries(entries, { range, obraId: obraFilter }),
    [entries, range, obraFilter]
  );
  const summary = useMemo(
    () => summarizeEntries(visibleEntries),
    [visibleEntries]
  );
  const ranking = useMemo(
    () => rankingByWork(obras, entries, range),
    [obras, entries, range]
  );
  const periodWorks = useMemo(
    () => worksInPeriod(obras, entries, range),
    [obras, entries, range]
  );
  const finishedCount = periodWorks.filter(isWorkFinished).length;
  const avgDuration = averageDurationDays(ranking);
  const obraById = useMemo(
    () => new Map((obras || []).map((o) => [o.id, o])),
    [obras]
  );
  const selectedWorkEntries = useMemo(() => {
    if (!selectedWork) return [];
    return filterEntries(entries, { range }).filter((entry) =>
      selectedWork.obraId
        ? entry.obra_id === selectedWork.obraId || entry.obraId === selectedWork.obraId
        : !entry.obra_id && !entry.obraId
    );
  }, [entries, range, selectedWork]);

  if (!allowed) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Ionicons name="lock-closed-outline" size={44} color={colors.primary} />
        <Text style={[styles.blockTitle, { color: colors.text }]}>
          Finanças é só para administrador
        </Text>
        <Text style={[styles.blockText, { color: colors.textSecondary }]}>
          As informações financeiras da empresa só podem ser vistas pelo
          dono ou administrador.
        </Text>
      </View>
    );
  }

  const openDatePicker = (field, currentValue) => {
    Keyboard.dismiss();
    setPickerDate(dateFromLabel(currentValue));
    setDatePickerField(field);
  };

  const closeDatePicker = () => setDatePickerField(null);

  const applyPickerDate = (selectedDate) => {
    const label = labelFromDate(selectedDate);
    if (datePickerField === 'entry') {
      setForm((f) => ({ ...f, date: label }));
    } else if (datePickerField === 'customStart') {
      setCustomStart(label);
    } else if (datePickerField === 'customEnd') {
      setCustomEnd(label);
    }
  };

  const onDatePickerChange = (event, selectedDate) => {
    if (Platform.OS === 'android') {
      closeDatePicker();
      if (event.type !== 'dismissed' && selectedDate) {
        applyPickerDate(selectedDate);
      }
      return;
    }
    if (selectedDate) setPickerDate(selectedDate);
  };

  const confirmDatePicker = () => {
    applyPickerDate(pickerDate);
    closeDatePicker();
  };

  const datePickerTitle =
    datePickerField === 'customStart'
      ? 'Data de início'
      : datePickerField === 'customEnd'
        ? 'Data de fim'
        : 'Data do lançamento';

  const openNew = () => {
    setForm({ ...emptyForm(), obraId: obraFilter || null });
    setFormVisible(true);
  };

  const openEdit = (entry) => {
    setForm({
      id: entry.id,
      type: entry.type,
      description: descriptionWithLegacyNotes(entry),
      category: entry.category || 'Outros',
      amount: String(entry.amount ?? '').replace('.', ','),
      date: dateLabel(entry.entry_date),
      obraId: entry.obra_id || null,
      paymentMethod: entry.payment_method || 'Transferência',
      status: entry.status || 'pago',
    });
    setFormVisible(true);
  };

  const save = async () => {
    const amount = parseMoneyInput(form.amount);
    const entryDate = parseDateInput(form.date);
    if (!form.description.trim()) {
      Alert.alert('Falta a descrição', 'Escreva o que foi essa entrada ou saída.');
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      Alert.alert('Valor inválido', 'Informe um valor maior que zero, ex.: 1.500,00.');
      return;
    }
    if (!entryDate) {
      Alert.alert('Data inválida', 'Selecione a data pelo calendário.');
      return;
    }
    setSaving(true);
    const payload = {
      type: form.type,
      description: form.description,
      category: form.category,
      amount,
      entryDate,
      obraId: form.obraId,
      paymentMethod: form.paymentMethod,
      status: form.status,
      notes: '',
    };
    const { error } = form.id
      ? await updateFinancialEntry(form.id, payload, companyId, user?.id)
      : await createFinancialEntry(payload, companyId, user?.id);
    setSaving(false);
    if (error) {
      Alert.alert('Não foi possível salvar', error.message || 'Tente de novo.');
      return;
    }
    setFormVisible(false);
    load();
  };

  const confirmDelete = (entry) => {
    Alert.alert(
      'Apagar lançamento?',
      `"${entry.description}" — ${formatMoney(entry.amount)}`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Apagar',
          style: 'destructive',
          onPress: async () => {
            const { error } = await deleteFinancialEntry(entry.id, companyId);
            if (error) {
              Alert.alert('Não foi possível apagar', error.message || 'Tente de novo.');
              return;
            }
            load();
          },
        },
      ]
    );
  };

  const exportSpreadsheet = async (onlyFiltered, targetObraId = obraFilter) => {
    setExporting(true);
    try {
      const xlsxBase64 = buildFinanceXlsxBase64({
        companyName: company?.name,
        periodLabel: onlyFiltered && targetObraId
          ? `${periodLabel} — ${obraById.get(targetObraId)?.name || terms.work}`
          : periodLabel,
        entries: onlyFiltered && targetObraId
          ? entries.filter((e) => e.obra_id === targetObraId || e.obraId === targetObraId)
          : entries,
        obras: onlyFiltered && targetObraId
          ? (obras || []).filter((o) => o.id === targetObraId)
          : obras,
        range,
        terms,
        colors,
      });
      const uri = `${FileSystem.cacheDirectory}financas-gestor-obras.xlsx`;
      await FileSystem.writeAsStringAsync(uri, xlsxBase64, {
        encoding: FileSystem.EncodingType.Base64,
      });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, {
          mimeType:
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          dialogTitle: 'Planilha de finanças',
          UTI: 'org.openxmlformats.spreadsheetml.sheet',
        });
      } else {
        Alert.alert('Planilha gerada', 'O compartilhamento não está disponível neste aparelho.');
      }
    } catch (error) {
      Alert.alert('Não foi possível exportar', error?.message || 'Tente de novo.');
    } finally {
      setExporting(false);
    }
  };

  const chip = (label, active, onPress, key) => (
    <Pressable
      key={key || label}
      onPress={onPress}
      style={[
        styles.chip,
        {
          backgroundColor: active ? colors.primary : colors.surface,
          borderColor: active ? colors.primary : colors.border,
        },
      ]}
    >
      <Text style={{ color: active ? '#fff' : colors.text, fontWeight: '600' }}>
        {label}
      </Text>
    </Pressable>
  );

  const summaryCard = (label, value, color) => (
    <View style={[styles.summaryCard, { backgroundColor: colors.surface }]}>
      <Text style={[styles.summaryLabel, { color: colors.textSecondary }]}>
        {label}
      </Text>
      <Text style={[styles.summaryValue, { color: color || colors.text }]}>
        {value}
      </Text>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <KeyboardAwareScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await load();
              setRefreshing(false);
            }}
          />
        }
      >
        <Text style={[styles.sectionTitle, { color: colors.text }]}>
          Visão total da empresa
        </Text>
        <View style={styles.chipRow}>
          {PERIODS.map((p) =>
            chip(p.label, period === p.id, () => setPeriod(p.id), p.id)
          )}
        </View>
        {period === 'personalizado' && (
          <View style={styles.dateRow}>
            <DatePickerField
              label="Início"
              value={customStart}
              placeholder="Selecionar"
              colors={colors}
              style={styles.dateInput}
              onPress={() => openDatePicker('customStart', customStart)}
            />
            <DatePickerField
              label="Fim"
              value={customEnd}
              placeholder="Selecionar"
              colors={colors}
              style={styles.dateInput}
              onPress={() => openDatePicker('customEnd', customEnd)}
            />
          </View>
        )}

        <View style={styles.summaryGrid}>
          {summaryCard('Entradas', formatMoney(summary.entradas), '#1E8E4F')}
          {summaryCard('Saídas', formatMoney(summary.saidas), '#C0392B')}
          {summaryCard(
            'Lucro no período',
            formatMoney(summary.lucro),
            summary.lucro >= 0 ? '#1E8E4F' : '#C0392B'
          )}
          {summaryCard('A receber', formatMoney(summary.aReceber))}
          {summaryCard('A pagar', formatMoney(summary.aPagar))}
          {summaryCard(
            `${terms.works} no período`,
            `${periodWorks.length} (${finishedCount} concluídas)`
          )}
          {summaryCard(
            'Duração média',
            avgDuration == null ? '—' : `${avgDuration} dias`
          )}
        </View>

        <Pressable
          onPress={() => exportSpreadsheet(false)}
          disabled={exporting}
          style={[styles.exportButton, { backgroundColor: colors.primary }]}
        >
          <Ionicons name="grid-outline" size={20} color="#fff" />
          <Text style={styles.exportText}>
            {exporting ? 'Gerando planilha…' : 'Exportar planilha (Sheets/Excel)'}
          </Text>
        </Pressable>
        {obraFilter ? (
          <Pressable
            onPress={() => exportSpreadsheet(true)}
            disabled={exporting}
            style={[styles.exportButton, { backgroundColor: colors.secondary }]}
          >
            <Ionicons name="document-outline" size={20} color="#fff" />
            <Text style={styles.exportText}>
              Exportar só {terms.workLower} selecionada
            </Text>
          </Pressable>
        ) : null}

        <Text style={[styles.sectionTitle, { color: colors.text }]}>
          Resultado por {terms.workLower} (ranking de lucro)
        </Text>
        {ranking.length === 0 ? (
          <Text style={{ color: colors.textSecondary }}>
            Nenhum lançamento ou {terms.workLower} neste período ainda.
          </Text>
        ) : (
          <View style={styles.resultGrid}>
            {ranking.map((row) => {
              const selected = obraFilter === row.obraId;
              return (
                <Pressable
                  key={row.obraId || 'geral'}
                  onPress={() => {
                    setObraFilter(row.obraId || null);
                    setSelectedWork(row);
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  style={({ pressed }) => [
                    styles.resultCard,
                    {
                      backgroundColor: colors.surface,
                      borderColor: selected ? colors.primary : colors.border,
                      borderWidth: selected ? 2 : 1,
                      opacity: pressed ? 0.85 : 1,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.resultStatus,
                      { backgroundColor: colors.primary },
                    ]}
                  >
                    <Text style={styles.resultStatusText} numberOfLines={1}>
                      {row.status || 'Sem estado'}
                    </Text>
                  </View>
                  <Text
                    style={[styles.resultTitle, { color: colors.text }]}
                    numberOfLines={2}
                  >
                    {row.name}
                  </Text>
                  <Text
                    style={[
                      styles.resultClient,
                      { color: colors.textSecondary },
                    ]}
                    numberOfLines={1}
                  >
                    {row.client || 'Sem cliente'}
                  </Text>
                  <Text
                    style={[
                      styles.resultProfitLabel,
                      { color: colors.textSecondary },
                    ]}
                  >
                    Lucro
                  </Text>
                  <Text
                    style={[
                      styles.resultProfit,
                      { color: row.lucro >= 0 ? '#1E8E4F' : '#C0392B' },
                    ]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                  >
                    {formatMoney(row.lucro)}
                  </Text>
                  <View
                    style={[
                      styles.resultDivider,
                      { backgroundColor: colors.border },
                    ]}
                  />
                  <Text
                    style={[
                      styles.resultDetail,
                      { color: colors.textSecondary },
                    ]}
                    numberOfLines={1}
                  >
                    Entrou {formatMoney(row.entradas)}
                  </Text>
                  <Text
                    style={[
                      styles.resultDetail,
                      { color: colors.textSecondary },
                    ]}
                    numberOfLines={1}
                  >
                    Saiu {formatMoney(row.saidas)}
                  </Text>
                  <Text
                    style={[
                      styles.resultDetail,
                      { color: colors.textSecondary },
                    ]}
                    numberOfLines={1}
                  >
                    A receber {formatMoney(row.aReceber)}
                  </Text>
                  <Text
                    style={[
                      styles.resultDetail,
                      { color: colors.textSecondary },
                    ]}
                    numberOfLines={1}
                  >
                    {row.durationDays != null
                      ? `${row.durationDays} dias${row.finished ? '' : ' (em andamento)'}`
                      : 'Duração —'}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        )}
        {obraFilter ? (
          <Pressable onPress={() => setObraFilter(null)}>
            <Text style={{ color: colors.primary, fontWeight: '700' }}>
              Limpar filtro de {terms.workLower}
            </Text>
          </Pressable>
        ) : null}

        <View style={styles.listHeader}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            Lançamentos
          </Text>
          <Pressable
            onPress={openNew}
            style={[styles.addButton, { backgroundColor: colors.primary }]}
          >
            <Ionicons name="add" size={20} color="#fff" />
            <Text style={styles.exportText}>Novo</Text>
          </Pressable>
        </View>

        {loading ? (
          <ActivityIndicator color={colors.primary} style={{ marginTop: 24 }} />
        ) : visibleEntries.length === 0 ? (
          <Text style={{ color: colors.textSecondary }}>
            Nenhum lançamento neste filtro. Toque em Novo para registrar a
            primeira entrada ou saída.
          </Text>
        ) : (
          visibleEntries.map((entry) => {
            const obra = obraById.get(entry.obra_id);
            const isIn = entry.type === 'entrada';
            return (
              <Pressable
                key={entry.id}
                onPress={() => openEdit(entry)}
                onLongPress={() => confirmDelete(entry)}
                style={[styles.rowCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.rowTitle, { color: colors.text }]}>
                    {entry.description}
                  </Text>
                  <Text style={{ color: colors.textSecondary }}>
                    {[
                      dateLabel(entry.entry_date),
                      entry.category,
                      obra?.name || 'Empresa (geral)',
                      entry.status === 'pendente'
                        ? isIn
                          ? 'A receber'
                          : 'A pagar'
                        : 'Pago',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                </View>
                <Text
                  style={{
                    fontWeight: '800',
                    color: isIn ? '#1E8E4F' : '#C0392B',
                  }}
                >
                  {isIn ? '+' : '-'} {formatMoney(entry.amount)}
                </Text>
                <Pressable
                  onPress={() => confirmDelete(entry)}
                  hitSlop={10}
                  style={{ marginLeft: 10 }}
                >
                  <Ionicons name="trash-outline" size={20} color={colors.textSecondary} />
                </Pressable>
              </Pressable>
            );
          })
        )}
        <Text style={[styles.hint, { color: colors.textSecondary }]}>
          Toque num lançamento para editar. Finanças é interna da empresa e
          só o administrador vê.
        </Text>
      </KeyboardAwareScrollView>


      <Modal
        visible={!!selectedWork}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedWork(null)}
      >
        <Pressable
          style={styles.workOverlay}
          onPress={() => setSelectedWork(null)}
          accessibilityLabel="Fechar lançamentos"
        >
          <Pressable
            style={[styles.workSheet, { backgroundColor: colors.background }]}
            onPress={() => {}}
          >
            {selectedWork ? (
              <>
                <View style={styles.workHeader}>
                  <View style={{ flex: 1 }}>
                    <Text
                      style={[styles.workTitle, { color: colors.text }]}
                      numberOfLines={2}
                    >
                      {selectedWork.name}
                    </Text>
                    <Text style={{ color: colors.textSecondary }} numberOfLines={1}>
                      {[selectedWork.client || 'Sem cliente', selectedWork.status]
                        .filter(Boolean)
                        .join(' · ')}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => setSelectedWork(null)}
                    hitSlop={12}
                    accessibilityRole="button"
                    accessibilityLabel="Fechar"
                    style={[
                      styles.workClose,
                      { backgroundColor: colors.surface, borderColor: colors.border },
                    ]}
                  >
                    <Ionicons name="close" size={24} color={colors.text} />
                  </Pressable>
                </View>

                <View style={styles.summaryGrid}>
                  {summaryCard('Entrou', formatMoney(selectedWork.entradas), '#1E8E4F')}
                  {summaryCard('Saiu', formatMoney(selectedWork.saidas), '#C0392B')}
                  {summaryCard(
                    'Lucro',
                    formatMoney(selectedWork.lucro),
                    selectedWork.lucro >= 0 ? '#1E8E4F' : '#C0392B'
                  )}
                  {summaryCard('A receber', formatMoney(selectedWork.aReceber))}
                  {summaryCard('A pagar', formatMoney(selectedWork.aPagar))}
                  {summaryCard(
                    'Duração',
                    selectedWork.durationDays != null
                      ? `${selectedWork.durationDays} dias${selectedWork.finished ? '' : ' (em andamento)'}`
                      : '—'
                  )}
                </View>

                <Pressable
                  onPress={() =>
                    exportSpreadsheet(true, selectedWork.obraId || null)
                  }
                  disabled={exporting || !selectedWork.obraId}
                  style={[
                    styles.exportButton,
                    {
                      backgroundColor: colors.primary,
                      opacity: exporting || !selectedWork.obraId ? 0.55 : 1,
                    },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={`Enviar planilha desta ${terms.workLower}`}
                >
                  <Ionicons name="share-outline" size={20} color="#fff" />
                  <Text style={styles.exportText}>
                    {exporting
                      ? 'Gerando planilha…'
                      : `Enviar planilha desta ${terms.workLower}`}
                  </Text>
                </Pressable>

                <Text style={[styles.sectionTitle, { color: colors.text }]}>
                  Lançamentos ({selectedWorkEntries.length})
                </Text>
                <ScrollView
                  style={styles.workEntries}
                  contentContainerStyle={styles.workEntriesContent}
                  showsVerticalScrollIndicator
                >
                  {selectedWorkEntries.length === 0 ? (
                    <Text style={{ color: colors.textSecondary }}>
                      Nenhum lançamento desta {terms.workLower} neste período.
                    </Text>
                  ) : (
                    selectedWorkEntries.map((entry) => {
                      const isIn = entry.type === 'entrada';
                      return (
                        <View
                          key={entry.id}
                          style={[
                            styles.rowCard,
                            {
                              backgroundColor: colors.surface,
                              borderColor: colors.border,
                            },
                          ]}
                        >
                          <View style={{ flex: 1 }}>
                            <Text style={[styles.rowTitle, { color: colors.text }]}>
                              {descriptionWithLegacyNotes(entry)}
                            </Text>
                            <Text style={{ color: colors.textSecondary }}>
                              {[
                                dateLabel(entry.entry_date),
                                entry.category,
                                entry.status === 'pendente'
                                  ? isIn
                                    ? 'A receber'
                                    : 'A pagar'
                                  : 'Pago',
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </Text>
                          </View>
                          <Text
                            style={{
                              fontWeight: '800',
                              color: isIn ? '#1E8E4F' : '#C0392B',
                            }}
                          >
                            {isIn ? '+' : '-'} {formatMoney(entry.amount)}
                          </Text>
                        </View>
                      );
                    })
                  )}
                </ScrollView>
              </>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={formVisible} animationType="slide" onRequestClose={() => setFormVisible(false)}>
        <View style={{ flex: 1, backgroundColor: colors.background }}>
          <KeyboardAwareScrollView contentContainerStyle={styles.content}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>
              {form.id ? 'Editar lançamento' : 'Novo lançamento'}
            </Text>
            <View style={styles.chipRow}>
              {chip('Entrada', form.type === 'entrada', () =>
                setForm((f) => ({ ...f, type: 'entrada', category: 'Cliente' }))
              )}
              {chip('Saída', form.type === 'saida', () =>
                setForm((f) => ({
                  ...f,
                  type: 'saida',
                  category: terms.isWorkshop ? 'Peças' : 'Materiais',
                }))
              )}
              {chip('Pago', form.status === 'pago', () =>
                setForm((f) => ({ ...f, status: 'pago' }))
              )}
              {chip(
                form.type === 'entrada' ? 'A receber' : 'A pagar',
                form.status === 'pendente',
                () => setForm((f) => ({ ...f, status: 'pendente' }))
              )}
            </View>

            <Text style={[styles.label, { color: colors.text }]}>Descrição</Text>
            <TextInput
              style={[styles.input, { borderColor: colors.border, color: colors.text }]}
              placeholder="preencher"
              placeholderTextColor={colors.textSecondary}
              value={form.description}
              onChangeText={(v) => setForm((f) => ({ ...f, description: v }))}
            />
            <Text style={[styles.label, { color: colors.text }]}>Valor</Text>
            <TextInput
              style={[styles.input, { borderColor: colors.border, color: colors.text }]}
              placeholder="preencher"
              placeholderTextColor={colors.textSecondary}
              value={form.amount}
              onChangeText={(v) => setForm((f) => ({ ...f, amount: v }))}
              keyboardType="decimal-pad"
            />
            <DatePickerField
              label="Data"
              value={form.date}
              placeholder="Selecionar data"
              colors={colors}
              onPress={() => openDatePicker('entry', form.date)}
            />

            <Text style={[styles.label, { color: colors.text }]}>Categoria</Text>
            <View style={styles.chipRow}>
              {financeCategoriesFor(form.type, terms).map((category) =>
                chip(category, form.category === category, () =>
                  setForm((f) => ({ ...f, category }))
                )
              )}
            </View>

            <Text style={[styles.label, { color: colors.text }]}>
              {terms.work} vinculada (opcional)
            </Text>
            <View style={styles.chipRow}>
              {chip('Empresa (geral)', !form.obraId, () =>
                setForm((f) => ({ ...f, obraId: null }))
              )}
              {(obras || []).map((obra) =>
                chip(
                  obra.name || 'Sem nome',
                  form.obraId === obra.id,
                  () => setForm((f) => ({ ...f, obraId: obra.id })),
                  obra.id
                )
              )}
            </View>

            <Text style={[styles.label, { color: colors.text }]}>
              Forma de pagamento
            </Text>
            <View style={styles.chipRow}>
              {PAYMENT_METHODS.map((method) =>
                chip(method, form.paymentMethod === method, () =>
                  setForm((f) => ({ ...f, paymentMethod: method }))
                )
              )}
            </View>

            <Pressable
              onPress={save}
              disabled={saving}
              style={[styles.exportButton, { backgroundColor: colors.primary }]}
            >
              <Text style={styles.exportText}>
                {saving ? 'Salvando…' : 'Salvar lançamento'}
              </Text>
            </Pressable>
            <Pressable onPress={() => setFormVisible(false)} style={styles.cancel}>
              <Text style={{ color: colors.primary, fontWeight: '700' }}>
                Cancelar
              </Text>
            </Pressable>
          </KeyboardAwareScrollView>
        </View>
      </Modal>

      {datePickerField && Platform.OS === 'android' ? (
        <DateTimePicker
          value={pickerDate}
          mode="date"
          display="default"
          locale="pt-BR"
          onChange={onDatePickerChange}
        />
      ) : null}

      {Platform.OS === 'ios' ? (
        <Modal
          visible={!!datePickerField}
          transparent
          animationType="slide"
          onRequestClose={closeDatePicker}
        >
          <View style={styles.pickerOverlay}>
            <View
              style={[
                styles.pickerContainer,
                { backgroundColor: colors.surface },
              ]}
            >
              <View style={styles.pickerHeader}>
                <Pressable onPress={closeDatePicker} hitSlop={10}>
                  <Text style={{ color: colors.textSecondary, fontWeight: '700' }}>
                    Cancelar
                  </Text>
                </Pressable>
                <Text style={[styles.pickerTitle, { color: colors.text }]}>
                  {datePickerTitle}
                </Text>
                <Pressable onPress={confirmDatePicker} hitSlop={10}>
                  <Text style={{ color: colors.primary, fontWeight: '800' }}>
                    Confirmar
                  </Text>
                </Pressable>
              </View>
              <DateTimePicker
                value={pickerDate}
                mode="date"
                display="spinner"
                locale="pt-BR"
                accentColor={colors.primary}
                textColor={colors.text}
                onChange={onDatePickerChange}
              />
            </View>
          </View>
        </Modal>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 48, gap: 12 },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
    gap: 10,
  },
  blockTitle: { fontSize: 18, fontWeight: '800', textAlign: 'center' },
  blockText: { textAlign: 'center', lineHeight: 20 },
  sectionTitle: { fontSize: 18, fontWeight: '800', marginTop: 8 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 22,
    borderWidth: 1,
  },
  dateRow: { flexDirection: 'row', gap: 10 },
  dateInput: { flex: 1 },
  dateFieldLabel: { fontWeight: '700', marginTop: 6, marginBottom: 6 },
  dateButton: {
    minHeight: 52,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  dateButtonText: { flex: 1, fontSize: 16, fontWeight: '600' },
  pickerOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  pickerContainer: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 16,
    paddingBottom: 28,
  },
  pickerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  pickerTitle: { fontSize: 16, fontWeight: '800' },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    backgroundColor: '#fff',
  },
  label: { fontWeight: '700', marginTop: 6 },
  summaryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  summaryCard: {
    width: '48%',
    flexGrow: 1,
    borderRadius: 14,
    padding: 14,
    gap: 4,
  },
  summaryLabel: { fontSize: 13, fontWeight: '600' },
  summaryValue: { fontSize: 17, fontWeight: '800' },
  exportButton: {
    minHeight: 52,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
  },
  exportText: { color: '#fff', fontWeight: '800' },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
  },
  rowTitle: { fontSize: 15, fontWeight: '700' },
  resultGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  resultCard: {
    width: '48%',
    minHeight: 218,
    borderRadius: 14,
    padding: 12,
  },
  resultStatus: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginBottom: 8,
  },
  resultStatusText: { color: '#fff', fontSize: 11, fontWeight: '800' },
  resultTitle: { fontSize: 15, fontWeight: '800', lineHeight: 19, minHeight: 38 },
  resultClient: { fontSize: 13, marginTop: 2, minHeight: 17 },
  resultProfitLabel: { fontSize: 12, fontWeight: '700', marginTop: 8 },
  resultProfit: { fontSize: 19, fontWeight: '900', marginTop: 1 },
  resultDivider: { height: 1, marginVertical: 8 },
  resultDetail: { fontSize: 12.5, lineHeight: 17 },
  listHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  addButton: {
    minHeight: 44,
    borderRadius: 22,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 16,
  },
  hint: { fontSize: 13, lineHeight: 18 },
  workOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  workSheet: {
    maxHeight: '88%',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 16,
    paddingBottom: 24,
    gap: 12,
  },
  workHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  workTitle: { fontSize: 20, fontWeight: '900', lineHeight: 24 },
  workClose: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  workEntries: { flexGrow: 0 },
  workEntriesContent: { gap: 10, paddingBottom: 4 },
  cancel: { alignItems: 'center', padding: 14 },
});
