import React, { useState } from 'react';
import {
  View, Text, ScrollView, StyleSheet,
  Alert, KeyboardAvoidingView, Platform, TouchableOpacity, Modal,
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useObras } from '../context/ObraContext';
import Input from '../components/Input';
import Button from '../components/Button';
import { colors } from '../styles/globalStyles';

// ─── Helpers ─────────────────────────────────────────────────────────────────

function timeStringToDate(value) {
  const date = new Date();
  if (!value) {
    date.setSeconds(0, 0);
    return date;
  }
  const [hours, minutes] = value.split(':').map(Number);
  date.setHours(hours || 0, minutes || 0, 0, 0);
  return date;
}

function dateToTimeString(date) {
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

function dateToString(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function todayString() {
  return dateToString(new Date());
}

// ─── DateField ────────────────────────────────────────────────────────────────

function DateField({ label, value, onOpen, iosTitle, showPicker, onPickerChange, onPickerClose }) {
  const display = value ? value.split('-').reverse().join('/') : null;

  return (
    <View style={styles.dateField}>
      <Text style={styles.dateLabel}>{label}</Text>

      <TouchableOpacity style={styles.dateTouchable} onPress={onOpen} activeOpacity={0.7}>
        <Ionicons
          name="calendar-outline"
          size={18}
          color={display ? colors.text : colors.textSecondary}
        />
        <Text style={[styles.dateTxt, !display && styles.datePlaceholder]}>
          {display ?? 'Selecionar data'}
        </Text>
        <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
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

// ─── TimeField ────────────────────────────────────────────────────────────────

function TimeField({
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
  return (
    <View style={styles.timeField}>
      <Text style={styles.timeLabel}>
        {label}
        {optional && <Text style={styles.timeLabelOpt}> (opcional)</Text>}
      </Text>

      <TouchableOpacity style={styles.timeTouchable} onPress={onOpen} activeOpacity={0.7}>
        <Ionicons
          name="time-outline"
          size={18}
          color={value ? colors.text : colors.textSecondary}
        />
        <Text style={[styles.timeTxt, !value && styles.timePlaceholder]}>
          {value || 'Selecionar horário'}
        </Text>
        {optional && value ? (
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
          value={timeStringToDate(value)}
          mode="time"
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
                value={timeStringToDate(value)}
                mode="time"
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

export default function CreateActivityScreen({ route, navigation }) {
  const { obraId, activity } = route.params;
  const isEditing = !!activity;

  const { addActivityToObra, updateActivityInObra } = useObras();

  const [form, setForm] = useState({
    title: activity?.title || '',
    description: activity?.description || '',
    notes: activity?.notes || activity?.observations || '',
    date: activity?.date || todayString(),
    entryTime: activity?.entryTime || '',
    exitTime: activity?.exitTime || '',
  });
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showEntryTimePicker, setShowEntryTimePicker] = useState(false);
  const [showExitTimePicker, setShowExitTimePicker] = useState(false);

  const set = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: null }));
  };

  const onDateChange = (event, selectedDate) => {
    if (Platform.OS === 'android') setShowDatePicker(false);
    if (event.type === 'dismissed' || !selectedDate) return;
    set('date', dateToString(selectedDate));
  };

  const onEntryTimeChange = (event, selectedDate) => {
    if (Platform.OS === 'android') setShowEntryTimePicker(false);
    if (event.type === 'dismissed' || !selectedDate) return;
    set('entryTime', dateToTimeString(selectedDate));
  };

  const onExitTimeChange = (event, selectedDate) => {
    if (Platform.OS === 'android') setShowExitTimePicker(false);
    if (event.type === 'dismissed' || !selectedDate) return;
    set('exitTime', dateToTimeString(selectedDate));
  };

  const validate = () => {
    const e = {};
    if (!form.description.trim()) e.description = 'A descrição é obrigatória';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSubmit = async () => {
    if (!validate()) return;
    setLoading(true);
    try {
      const payload = {
        title: form.title.trim(),
        description: form.description.trim(),
        notes: form.notes.trim(),
        observations: form.notes.trim(),
        date: form.date,
        entryTime: form.entryTime || null,
        exitTime: form.exitTime || null,
      };

      if (isEditing) {
        await updateActivityInObra(obraId, activity.id, payload);
      } else {
        await addActivityToObra(obraId, payload);
      }
      navigation.goBack();
    } catch {
      Alert.alert('Erro', 'Não foi possível salvar a atividade. Tente novamente.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['bottom']}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Ionicons name="flash-outline" size={16} color={colors.text} />
              <Text style={styles.sectionTitle}>
                {isEditing ? 'Editar Atividade' : 'Nova Atividade'}
              </Text>
            </View>

            <Input
              label="Título"
              value={form.title}
              onChangeText={(v) => set('title', v)}
              placeholder="Ex: Aplicação de primer"
            />
            <Input
              label="Descrição"
              value={form.description}
              onChangeText={(v) => set('description', v)}
              placeholder="O que foi executado?"
              multiline
              numberOfLines={4}
              required
              error={errors.description}
            />
            <Input
              label="Notas"
              value={form.notes}
              onChangeText={(v) => set('notes', v)}
              placeholder="Pendências, observações, problemas..."
              multiline
              numberOfLines={3}
            />

            <DateField
              label="Data"
              value={form.date}
              onOpen={() => setShowDatePicker(true)}
              iosTitle="Data da Atividade"
              showPicker={showDatePicker}
              onPickerChange={onDateChange}
              onPickerClose={() => setShowDatePicker(false)}
            />

            <View style={styles.timesRow}>
              <View style={styles.timeCol}>
                <TimeField
                  label="Hora de entrada"
                  optional
                  value={form.entryTime}
                  onOpen={() => setShowEntryTimePicker(true)}
                  onClear={() => set('entryTime', '')}
                  iosTitle="Hora de entrada"
                  showPicker={showEntryTimePicker}
                  onPickerChange={onEntryTimeChange}
                  onPickerClose={() => setShowEntryTimePicker(false)}
                />
              </View>

              <View style={styles.timeCol}>
                <TimeField
                  label="Hora de saída"
                  optional
                  value={form.exitTime}
                  onOpen={() => setShowExitTimePicker(true)}
                  onClear={() => set('exitTime', '')}
                  iosTitle="Hora de saída"
                  showPicker={showExitTimePicker}
                  onPickerChange={onExitTimeChange}
                  onPickerClose={() => setShowExitTimePicker(false)}
                />
              </View>
            </View>
          </View>

          <View style={styles.btnGroup}>
            <Button
              title={isEditing ? 'Salvar Alterações' : 'Registrar Atividade'}
              onPress={handleSubmit}
              loading={loading}
              icon={(
                <Ionicons
                  name={isEditing ? 'save-outline' : 'checkmark-circle-outline'}
                  size={20}
                  color="#fff"
                />
              )}
            />
            <Button
              title="Cancelar"
              onPress={() => navigation.goBack()}
              variant="outline"
              disabled={loading}
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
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
  sectionTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
  // Date field
  dateField: { marginBottom: 16 },
  dateLabel: { fontSize: 14, fontWeight: '500', color: colors.text, marginBottom: 6 },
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
  // Time fields
  timesRow: { flexDirection: 'row', gap: 12 },
  timeCol: { flex: 1 },
  timeField: { marginBottom: 4 },
  timeLabel: { fontSize: 14, fontWeight: '500', color: colors.text, marginBottom: 6 },
  timeLabelOpt: { fontWeight: '400', color: colors.textSecondary },
  timeTouchable: {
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
  timeTxt: { flex: 1, fontSize: 15, color: colors.text },
  timePlaceholder: { color: colors.textSecondary },
  // iOS modal picker (shared by date and time)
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
  btnGroup: { paddingHorizontal: 16, marginTop: 24, gap: 12 },
});
