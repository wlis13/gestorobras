// src/screens/NovaObraScreen.js
import React, { useState } from 'react';
import {
  View, Text, StyleSheet,
  TouchableOpacity, Alert, Platform, Modal,
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useObras } from '../context/ObraContext';
import Input from '../components/Input';
import Button from '../components/Button';
import StatusSelector from '../components/StatusSelector';
import ServiceListEditor from '../components/ServiceListEditor';
import ToolListEditor from '../components/ToolListEditor';
import { normalizeToolItems } from '../utils/tools';
import { colors } from '../styles/globalStyles';
import { resolveAutomaticStatus, resolveStatus } from '../utils/helpers';
import { parseNumericInput } from '../utils/materials';
import { normalizeServiceItems, servicesToDescription } from '../utils/services';
import KeyboardAwareScrollView from '../components/KeyboardAwareScrollView';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { getBranchTerms } from '../services/companyService';

const initialForm = {
  name: '',
  client: '',
  services: [],
  tools: [],
  address: '',
  totalAreaM2: '',
  startDate: new Date().toISOString().split('T')[0],
  endDate: '',
  manualStatus: null,
};

// ─── Componente interno reutilizável para campos de data ──────────────────────
function DateField({ label, optional, value, onOpen, onClear, iosTitle, showPicker, onPickerChange, onPickerClose }) {
  const display = value ? value.split('-').reverse().join('/') : null;

  return (
    <View style={styles.dateField}>
      <Text style={styles.dateLabel}>
        {label}
        {optional && <Text style={styles.dateLabelOpt}> (opcional)</Text>}
      </Text>

      <TouchableOpacity style={styles.dateTouchable} onPress={onOpen} activeOpacity={0.7}>
        <Ionicons
          name="calendar-outline"
          size={18}
          color={display ? colors.text : colors.textSecondary}
        />
        <Text style={[styles.dateTxt, !display && styles.datePlaceholder]}>
          {display ?? 'Selecionar data'}
        </Text>
        {optional && display ? (
          <TouchableOpacity
            onPress={onClear}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Ionicons name="close-circle" size={18} color={colors.textSecondary} />
          </TouchableOpacity>
        ) : (
          <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
        )}
      </TouchableOpacity>

      {/* Android: modal nativo do sistema */}
      {showPicker && Platform.OS === 'android' && (
        <DateTimePicker
          value={value ? new Date(value + 'T12:00:00') : new Date()}
          mode="date"
          display="default"
          onChange={onPickerChange}
        />
      )}

      {/* iOS: spinner em modal customizado */}
      {Platform.OS === 'ios' && (
        <Modal visible={showPicker} transparent animationType="slide">
          <View style={styles.iosPickerOverlay}>
            <View style={styles.iosPickerContainer}>
              <View style={styles.iosPickerHeader}>
                <TouchableOpacity onPress={onPickerClose}>
                  <Text style={styles.iosPickerCancel}>Cancelar</Text>
                </TouchableOpacity>
                <Text style={styles.iosPickerTitle}>{iosTitle}</Text>
                <TouchableOpacity onPress={onPickerClose}>
                  <Text style={styles.iosPickerConfirm}>Confirmar</Text>
                </TouchableOpacity>
              </View>
              <DateTimePicker
                value={value ? new Date(value + 'T12:00:00') : new Date()}
                mode="date"
                display="spinner"
                onChange={onPickerChange}
              />
            </View>
          </View>
        </Modal>
      )}
    </View>
  );
}

// ─── Tela principal ───────────────────────────────────────────────────────────
export default function NovaObraScreen({ navigation }) {
  const { colors: themeColors } = useTheme();
  const { company } = useAuth();
  const terms = getBranchTerms(company);
  const isWorkshop = terms.isWorkshop;
  const { addObra } = useObras();
  const [form, setForm] = useState(initialForm);
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [showStartDatePicker, setShowStartDatePicker] = useState(false);
  const [showEndDatePicker, setShowEndDatePicker] = useState(false);

  const automaticStatus = resolveAutomaticStatus(form.startDate, form.endDate);
  const effectiveStatus = resolveStatus(form.startDate, form.endDate, form.manualStatus);

  const set = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: null }));
  };

  // Converte Date selecionada → 'YYYY-MM-DD' (sem problemas de timezone)
  const dateToString = (date) => {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  };

  const onStartDateChange = (event, selectedDate) => {
    if (Platform.OS === 'android') setShowStartDatePicker(false);
    if (event.type === 'dismissed' || !selectedDate) return;
    set('startDate', dateToString(selectedDate));
  };

  const onEndDateChange = (event, selectedDate) => {
    if (Platform.OS === 'android') setShowEndDatePicker(false);
    if (event.type === 'dismissed' || !selectedDate) return;
    set('endDate', dateToString(selectedDate));
  };

  const validate = () => {
    const e = {};
    if (!form.name.trim()) e.name = 'Nome é obrigatório';
    if (!form.client.trim()) e.client = 'Cliente é obrigatório';
    // Oficinas/mecânica: serviço não tem área em m².
    if (!isWorkshop) {
      if (!form.totalAreaM2.trim()) e.totalAreaM2 = 'Total em M² é obrigatório';
      else if (parseNumericInput(form.totalAreaM2) <= 0) {
        e.totalAreaM2 = 'Total em M² deve ser maior que zero';
      }
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSubmit = async () => {
    if (!validate()) return;
    setLoading(true);
    try {
      const obra = await addObra({
        ...form,
        services: normalizeServiceItems(form.services),
        tools: normalizeToolItems(form.tools),
        description: servicesToDescription(form.services),
        totalAreaM2: isWorkshop ? 0 : parseNumericInput(form.totalAreaM2),
        manualStatus: form.manualStatus,
        startDate: form.startDate
          ? new Date(form.startDate + 'T00:00:00').toISOString()
          : new Date().toISOString(),
        endDate: form.endDate
          ? new Date(form.endDate + 'T00:00:00').toISOString()
          : null,
      });
      Alert.alert(isWorkshop ? 'Serviço criado!' : 'Obra criada!', `"${form.name}" foi adicionad${isWorkshop ? 'o' : 'a'} com sucesso.`, [
        {
          text: isWorkshop ? 'Abrir Serviço' : 'Abrir Obra',
          onPress: () =>
            navigation.replace('ObraDetalhes', { obraId: obra.id, obraName: obra.name }),
        },
        { text: 'Voltar', onPress: () => navigation.goBack() },
      ]);
    } catch {
      Alert.alert('Erro', `Não foi possível criar ${isWorkshop ? 'o serviço' : 'a obra'}. Tente novamente.`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: themeColors.background }} edges={['bottom']}>
      <KeyboardAwareScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
          {/* Seção: Informações básicas */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Ionicons name="document-text-outline" size={16} color={colors.text} />
              <Text style={styles.sectionTitle}>Informações Básicas</Text>
            </View>
            <Input
              label={isWorkshop ? 'Nome do Serviço' : 'Nome da Obra'}
              value={form.name}
              onChangeText={(v) => set('name', v)}
              placeholder={isWorkshop ? 'Ex: Revisão completa — Gol 1.6 2019' : 'Ex: Revestimento Epóxi Galpão Norte'}
              required
              error={errors.name}
            />
            <Input
              label="Cliente"
              value={form.client}
              onChangeText={(v) => set('client', v)}
              placeholder="Nome do cliente ou empresa"
              required
              error={errors.client}
            />
            <ServiceListEditor
              services={form.services}
              onChange={(items) => set('services', items)}
            />
            <ToolListEditor
              tools={form.tools}
              onChange={(items) => set('tools', items)}
            />
            <Input
              label="Endereço"
              value={form.address}
              onChangeText={(v) => set('address', v)}
              placeholder={isWorkshop ? 'Local do serviço (opcional)' : 'Rua, número, cidade, estado'}
            />
            {!isWorkshop ? (
            <Input
              label="Total em M²"
              value={form.totalAreaM2}
              onChangeText={(v) => set('totalAreaM2', v)}
              placeholder="Ex: 250"
              keyboardType="decimal-pad"
              required
              error={errors.totalAreaM2}
            />
            ) : null}
          </View>

          {/* Seção: Status */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Ionicons name="flash-outline" size={16} color={colors.text} />
              <Text style={styles.sectionTitle}>Status</Text>
            </View>
            <StatusSelector
              manualStatus={form.manualStatus}
              automaticStatus={automaticStatus}
              effectiveStatus={effectiveStatus}
              onChange={(value) => set('manualStatus', value)}
            />
          </View>

          {/* Seção: Datas */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Ionicons name="calendar-outline" size={16} color={colors.text} />
              <Text style={styles.sectionTitle}>Datas</Text>
            </View>

            <DateField
              label="Data de Início"
              value={form.startDate}
              onOpen={() => setShowStartDatePicker(true)}
              iosTitle="Data de Início"
              showPicker={showStartDatePicker}
              onPickerChange={onStartDateChange}
              onPickerClose={() => setShowStartDatePicker(false)}
            />

            <DateField
              label="Data de Término"
              optional
              value={form.endDate}
              onOpen={() => setShowEndDatePicker(true)}
              onClear={() => set('endDate', '')}
              iosTitle="Data de Término"
              showPicker={showEndDatePicker}
              onPickerChange={onEndDateChange}
              onPickerClose={() => setShowEndDatePicker(false)}
            />
          </View>

          {/* Botões */}
          <View style={styles.btnGroup}>
            <Button
              title={isWorkshop ? 'Criar Serviço' : 'Criar Obra'}
              onPress={handleSubmit}
              loading={loading}
              icon={<Ionicons name="checkmark-circle-outline" size={20} color="#fff" />}
            />
            <Button
              title="Cancelar"
              onPress={() => navigation.goBack()}
              variant="outline"
              disabled={loading}
            />
          </View>
      </KeyboardAwareScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingBottom: 48 },
  section: {
    backgroundColor: colors.surface,
    marginHorizontal: 16,
    marginTop: 16,
    borderRadius: 12,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginBottom: 14,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.text,
  },
  btnGroup: { paddingHorizontal: 16, marginTop: 24, gap: 12 },
  // Date picker field
  dateField: { marginBottom: 16 },
  dateLabel: { fontSize: 14, fontWeight: '500', color: colors.text, marginBottom: 6 },
  dateLabelOpt: { fontWeight: '400', color: colors.textSecondary },
  dateTouchable: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    borderWidth: 1.5, borderColor: colors.border, borderRadius: 10,
    paddingHorizontal: 14, paddingVertical: 13,
    backgroundColor: colors.background,
  },
  dateTxt: { flex: 1, fontSize: 15, color: colors.text },
  datePlaceholder: { color: colors.textSecondary },
  // iOS Modal picker
  iosPickerOverlay: {
    flex: 1, justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  iosPickerContainer: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 16, borderTopRightRadius: 16,
    paddingBottom: 20,
  },
  iosPickerHeader: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 20, paddingVertical: 14,
    borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  iosPickerTitle: { fontSize: 16, fontWeight: '700', color: colors.text },
  iosPickerCancel: { fontSize: 15, color: colors.textSecondary },
  iosPickerConfirm: { fontSize: 15, fontWeight: '700', color: colors.primary },
});
