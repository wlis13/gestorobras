import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../styles/globalStyles';
import { generateId } from '../utils/helpers';
import { getServicesProgress } from '../utils/services';
import { useAuth } from '../context/AuthContext';
import { isWorkshopBranch } from '../services/companyService';

export default function ServiceListEditor({ services, onChange }) {
  const { company } = useAuth();
  const isWorkshop = isWorkshopBranch(company);
  const [draft, setDraft] = useState('');
  const progress = useMemo(() => getServicesProgress(services), [services]);

  const addService = () => {
    const title = draft.trim();
    if (!title) return;

    const now = new Date().toISOString();
    onChange([
      ...services,
      {
        id: generateId(),
        title,
        completed: false,
        createdAt: now,
        updatedAt: now,
      },
    ]);
    setDraft('');
  };

  const updateService = (id, title) => {
    onChange(
      services.map((service) => (
        service.id === id
          ? { ...service, title, updatedAt: new Date().toISOString() }
          : service
      ))
    );
  };

  const removeService = (id) => {
    onChange(services.filter((service) => service.id !== id));
  };

  return (
    <View style={styles.wrapper}>
      <View style={styles.labelRow}>
        <Text style={styles.label}>Descrição do Serviço</Text>
        <Text style={styles.count}>{services.length} {services.length === 1 ? 'item' : 'itens'}</Text>
      </View>

      <View style={styles.addRow}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          placeholder="Adicionar um serviço..."
          placeholderTextColor={colors.textSecondary}
          style={styles.addInput}
          returnKeyType="done"
          onSubmitEditing={addService}
        />
        <TouchableOpacity
          style={[styles.addButton, !draft.trim() && styles.addButtonDisabled]}
          onPress={addService}
          disabled={!draft.trim()}
          activeOpacity={0.75}
        >
          <Ionicons name="add" size={22} color="#fff" />
        </TouchableOpacity>
      </View>

      <View style={styles.list}>
        {services.length === 0 ? (
          <View style={styles.emptyState}>
            <Ionicons name="list-outline" size={22} color={colors.textSecondary} />
            <Text style={styles.emptyText}>{isWorkshop ? 'Adicione os itens deste serviço em itens separados.' : 'Adicione os serviços desta obra em itens separados.'}</Text>
          </View>
        ) : (
          services.map((service, index) => (
            <View key={service.id} style={styles.serviceRow}>
              <View style={styles.indexPill}>
                <Text style={styles.indexText}>{index + 1}</Text>
              </View>
              <TextInput
                value={service.title}
                onChangeText={(value) => updateService(service.id, value)}
                placeholder="Nome do serviço"
                placeholderTextColor={colors.textSecondary}
                style={styles.serviceInput}
                multiline
              />
              <TouchableOpacity
                style={styles.removeButton}
                onPress={() => removeService(service.id)}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Ionicons name="trash-outline" size={18} color={colors.danger} />
              </TouchableOpacity>
            </View>
          ))
        )}
      </View>

      {services.length > 0 ? (
        <View style={styles.progressBox}>
          <View style={styles.progressHeader}>
            <Text style={styles.progressLabel}>Conclusão dos serviços</Text>
            <Text style={styles.progressValue}>{progress.percentage}%</Text>
          </View>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${progress.percentage}%` }]} />
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { marginBottom: 16 },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  label: { fontSize: 14, fontWeight: '500', color: colors.text },
  count: { fontSize: 12, fontWeight: '700', color: colors.textSecondary },
  addRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  addInput: {
    flex: 1,
    minHeight: 46,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 14,
    fontSize: 15,
    color: colors.text,
    backgroundColor: colors.background,
  },
  addButton: {
    width: 46,
    height: 46,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
  },
  addButtonDisabled: { opacity: 0.45 },
  list: { gap: 8 },
  emptyState: {
    minHeight: 70,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderStyle: 'dashed',
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    gap: 6,
    backgroundColor: colors.background,
  },
  emptyText: {
    fontSize: 13,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  serviceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: colors.surface,
  },
  indexPill: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary + '12',
  },
  indexText: { fontSize: 12, fontWeight: '700', color: colors.primary },
  serviceInput: {
    flex: 1,
    minHeight: 36,
    maxHeight: 88,
    fontSize: 14,
    color: colors.text,
    paddingVertical: 6,
  },
  removeButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.danger + '10',
  },
  progressBox: { marginTop: 12, gap: 8 },
  progressHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  progressLabel: { fontSize: 12, fontWeight: '700', color: colors.success },
  progressValue: { fontSize: 12, fontWeight: '800', color: colors.success },
  progressTrack: {
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
    backgroundColor: colors.success + '20',
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
    backgroundColor: colors.success,
  },
});
