import React, { useEffect, useMemo, useRef, useState } from 'react';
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
import { formatNumberForInput, parseNumericInput } from '../utils/materials';
import { normalizeServiceItems, servicesToDescription } from '../utils/services';
import KeyboardAwareScrollView from '../components/KeyboardAwareScrollView';
import { useTheme } from '../context/ThemeContext';

function isoToInputDate(dateString) {
  if (!dateString) return '';

  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return '';

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

function createFormFromObra(obra) {
  return {
    name: obra?.name || '',
    client: obra?.client || '',
    services: normalizeServiceItems(obra?.services, obra?.description),
    tools: normalizeToolItems(obra?.tools),
    address: obra?.address || '',
    totalAreaM2: obra ? formatNumberForInput(obra.totalAreaM2, 2) : '',
    startDate: isoToInputDate(obra?.startDate) || new Date().toISOString().split('T')[0],
    endDate: isoToInputDate(obra?.endDate),
    manualStatus: obra?.manualStatus ?? null,
  };
}

function getValidationErrors(form) {
  const nextErrors = {};

  if (!form.name.trim()) nextErrors.name = 'Nome obrigatorio';
  if (!form.client.trim()) nextErrors.client = 'Cliente obrigatorio';
  if (!form.totalAreaM2.trim()) nextErrors.totalAreaM2 = 'Total em M2 obrigatorio';
  else if (parseNumericInput(form.totalAreaM2) <= 0) {
    nextErrors.totalAreaM2 = 'Total em M2 deve ser maior que zero';
  }

  return nextErrors;
}

function buildObraUpdates(form, fallbackStartDate) {
  return {
    name: form.name.trim(),
    client: form.client.trim(),
    services: normalizeServiceItems(form.services),
    tools: normalizeToolItems(form.tools),
    description: servicesToDescription(form.services),
    address: form.address.trim(),
    totalAreaM2: parseNumericInput(form.totalAreaM2),
    manualStatus: form.manualStatus,
    startDate: form.startDate
      ? new Date(form.startDate + 'T00:00:00').toISOString()
      : fallbackStartDate,
    endDate: form.endDate
      ? new Date(form.endDate + 'T00:00:00').toISOString()
      : null,
  };
}

function getSaveSignature(form, fallbackStartDate) {
  return JSON.stringify(buildObraUpdates(form, fallbackStartDate));
}

function DateField({
  label,
  optional,
  value,
  onOpen,
  onClear,
  iosTitle,
  showPicker,
  onPickerChange,
  onPickerClose,
}) {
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

      {showPicker && Platform.OS === 'android' && (
        <DateTimePicker
          value={value ? new Date(value + 'T12:00:00') : new Date()}
          mode="date"
          display="default"
          onChange={onPickerChange}
        />
      )}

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

export default function EditObraScreen({ route, navigation }) {
  const { colors: themeColors } = useTheme();
  const { obraId } = route.params;
  const { getObra, updateObra } = useObras();
  const obra = getObra(obraId);

  const initialForm = useMemo(() => createFormFromObra(obra), [obra]);
  const [form, setForm] = useState(initialForm);
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [saveStatus, setSaveStatus] = useState('saved');
  const [showStartDatePicker, setShowStartDatePicker] = useState(false);
  const [showEndDatePicker, setShowEndDatePicker] = useState(false);
  const saveTimerRef = useRef(null);
  const lastSavedSignatureRef = useRef('');

  useEffect(() => {
    const nextForm = createFormFromObra(obra);
    setForm(nextForm);
    lastSavedSignatureRef.current = getSaveSignature(nextForm, obra?.startDate);
    setSaveStatus('saved');
  }, [obra]);

  useEffect(() => () => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
  }, []);

  useEffect(() => {
    if (!obra) return undefined;

    const nextErrors = getValidationErrors(form);
    setErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0) {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      setSaveStatus('invalid');
      return undefined;
    }

    const signature = getSaveSignature(form, obra.startDate);

    if (signature === lastSavedSignatureRef.current) {
      setSaveStatus('saved');
      return undefined;
    }

    setSaveStatus('pending');
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);

    saveTimerRef.current = setTimeout(async () => {
      setLoading(true);
      setSaveStatus('saving');
      try {
        await updateObra(obraId, buildObraUpdates(form, obra.startDate));
        lastSavedSignatureRef.current = signature;
        setSaveStatus('saved');
      } catch {
        setSaveStatus('error');
        Alert.alert('Erro', 'Nao foi possivel atualizar a obra. Tente novamente.');
      } finally {
        setLoading(false);
      }
    }, 700);

    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, [form, obra, obraId, updateObra]);

  const saveStatusLabel = {
    pending: 'Alteracao pendente...',
    saving: 'Salvando...',
    saved: 'Salvo automaticamente',
    invalid: 'Preencha os campos obrigatorios para salvar',
    error: 'Erro ao salvar',
  }[saveStatus];

  if (!obra) {
    return (
      <View style={styles.notFound}>
        <Text style={styles.notFoundText}>Obra não encontrada.</Text>
      </View>
    );
  }

  const automaticStatus = resolveAutomaticStatus(form.startDate, form.endDate);
  const effectiveStatus = resolveStatus(form.startDate, form.endDate, form.manualStatus);

  const set = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: null }));
  };

  const dateToString = (date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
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

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: themeColors.background }} edges={['bottom']}>
      <KeyboardAwareScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Ionicons name="document-text-outline" size={16} color={colors.text} />
              <Text style={styles.sectionTitle}>Informações Básicas</Text>
            </View>
            <Input
              label="Nome da Obra"
              value={form.name}
              onChangeText={(value) => set('name', value)}
              placeholder="Ex: Revestimento Epóxi Galpão Norte"
              required
              error={errors.name}
            />
            <Input
              label="Cliente"
              value={form.client}
              onChangeText={(value) => set('client', value)}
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
              onChangeText={(value) => set('address', value)}
              placeholder="Rua, número, cidade, estado"
            />
            <Input
              label="Total em M²"
              value={form.totalAreaM2}
              onChangeText={(value) => set('totalAreaM2', value)}
              placeholder="Ex: 250"
              keyboardType="decimal-pad"
              required
              error={errors.totalAreaM2}
            />
          </View>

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

          <View style={styles.btnGroup}>
            <View style={styles.saveState}>
              <Ionicons
                name={
                  saveStatus === 'error'
                    ? 'alert-circle-outline'
                    : saveStatus === 'invalid'
                      ? 'information-circle-outline'
                      : loading
                        ? 'cloud-upload-outline'
                        : 'checkmark-circle-outline'
                }
                size={18}
                color={saveStatus === 'error' ? colors.danger : colors.textSecondary}
              />
              <Text
                style={[
                  styles.saveStateText,
                  saveStatus === 'error' && { color: colors.danger },
                ]}
              >
                {saveStatusLabel}
              </Text>
            </View>
            <Button
              title="Voltar"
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
  notFound: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
  notFoundText: { fontSize: 16, color: colors.textSecondary },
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
  saveState: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 4,
  },
  saveStateText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  dateField: { marginBottom: 16 },
  dateLabel: { fontSize: 14, fontWeight: '500', color: colors.text, marginBottom: 6 },
  dateLabelOpt: { fontWeight: '400', color: colors.textSecondary },
  dateTouchable: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 13,
    backgroundColor: colors.background,
  },
  dateTxt: { flex: 1, fontSize: 15, color: colors.text },
  datePlaceholder: { color: colors.textSecondary },
  iosPickerOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  iosPickerContainer: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    paddingBottom: 20,
  },
  iosPickerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  iosPickerTitle: { fontSize: 16, fontWeight: '700', color: colors.text },
  iosPickerCancel: { fontSize: 15, color: colors.textSecondary },
  iosPickerConfirm: { fontSize: 15, fontWeight: '700', color: colors.primary },
});
