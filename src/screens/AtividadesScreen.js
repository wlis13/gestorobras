// src/screens/AtividadesScreen.js
import React, { useState } from 'react';
import {
  View, Text, FlatList, StyleSheet, TouchableOpacity,
  Modal, Alert, ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useObras } from '../context/ObraContext';
import Input from '../components/Input';
import Button from '../components/Button';
import { colors } from '../styles/globalStyles';
import { formatDate } from '../utils/helpers';

const emptyForm = { description: '', observations: '' };

export default function AtividadesScreen({ route }) {
  const { obraId } = route.params;
  const { getObra, addActivityToObra } = useObras();
  const [modal, setModal] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [loading, setLoading] = useState(false);

  const obra = getObra(obraId);
  const activities = [...(obra?.activities ?? [])].reverse();

  const set = (field, value) => setForm((p) => ({ ...p, [field]: value }));

  const handleAdd = async () => {
    if (!form.description.trim()) {
      Alert.alert('Atenção', 'A descrição da atividade é obrigatória.');
      return;
    }
    setLoading(true);
    try {
      await addActivityToObra(obraId, form);
      setForm(emptyForm);
      setModal(false);
    } catch {
      Alert.alert('Erro', 'Não foi possível registrar a atividade.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['bottom']}>
      <FlatList
        data={activities}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[styles.list, activities.length === 0 && { flex: 1 }]}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Ionicons name="flash-outline" size={52} color={colors.border} />
            <Text style={styles.emptyTxt}>Nenhuma atividade registrada</Text>
            <Text style={styles.emptyHint}>Toque no + para adicionar</Text>
          </View>
        }
        renderItem={({ item, index }) => (
          <View style={styles.row}>
            {/* Linha da timeline */}
            <View style={styles.timeline}>
              <View style={styles.dot} />
              {index < activities.length - 1 && <View style={styles.line} />}
            </View>
            {/* Card */}
            <View style={styles.actCard}>
              <View style={styles.actDateRow}>
                <Ionicons name="calendar-outline" size={11} color={colors.textSecondary} />
                <Text style={styles.actDate}>{formatDate(item.date)}</Text>
              </View>
              <Text style={styles.actDesc}>{item.description}</Text>
              {item.observations ? (
                <View style={styles.actObsRow}>
                  <Ionicons name="chatbubble-outline" size={12} color={colors.textSecondary} />
                  <Text style={styles.actObs}>{item.observations}</Text>
                </View>
              ) : null}
            </View>
          </View>
        )}
      />

      {/* FAB */}
      <TouchableOpacity style={styles.fab} onPress={() => setModal(true)}>
        <Ionicons name="add" size={34} color={colors.text} />
      </TouchableOpacity>

      {/* Modal */}
      <Modal visible={modal} animationType="slide" presentationStyle="pageSheet">
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
          <View style={styles.modalHead}>
            <Text style={styles.modalTitle}>Nova Atividade</Text>
            <TouchableOpacity
              onPress={() => setModal(false)}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Ionicons name="close" size={24} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>
          <ScrollView style={styles.modalBody} keyboardShouldPersistTaps="handled">
            <Input
              label="Descrição"
              value={form.description}
              onChangeText={(v) => set('description', v)}
              placeholder="O que foi executado hoje?"
              multiline
              numberOfLines={4}
              required
            />
            <Input
              label="Observações"
              value={form.observations}
              onChangeText={(v) => set('observations', v)}
              placeholder="Pendências, problemas encontrados, notas..."
              multiline
              numberOfLines={3}
            />
            <Button
              title="Registrar Atividade"
              onPress={handleAdd}
              loading={loading}
              icon={<Ionicons name="checkmark-circle-outline" size={20} color="#fff" />}
            />
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  list: { padding: 16, paddingBottom: 100 },
  row: { flexDirection: 'row', marginBottom: 12 },
  timeline: { alignItems: 'center', width: 24, paddingTop: 4 },
  dot: { width: 13, height: 13, borderRadius: 7, backgroundColor: colors.secondary, zIndex: 1 },
  line: { width: 2, flex: 1, backgroundColor: colors.border, marginTop: 2 },
  actCard: {
    flex: 1, marginLeft: 12, backgroundColor: colors.surface,
    borderRadius: 10, padding: 14, gap: 5,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05, shadowRadius: 3, elevation: 2,
  },
  actDateRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  actDate: { fontSize: 11, color: colors.textSecondary },
  actDesc: { fontSize: 15, fontWeight: '600', color: colors.text, lineHeight: 21 },
  actObsRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 5 },
  actObs: { fontSize: 13, color: colors.textSecondary, fontStyle: 'italic', flex: 1 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 },
  emptyTxt: { fontSize: 16, fontWeight: '600', color: colors.text },
  emptyHint: { fontSize: 13, color: colors.textSecondary },
  fab: {
    position: 'absolute', bottom: 24, right: 24,
    width: 60, height: 60, borderRadius: 30, backgroundColor: colors.accent,
    alignItems: 'center', justifyContent: 'center',
    shadowColor: '#000', shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3, shadowRadius: 8, elevation: 8,
  },
  modalHead: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    padding: 20, backgroundColor: colors.surface,
    borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  modalTitle: { fontSize: 18, fontWeight: '700', color: colors.text },
  modalBody: { padding: 20 },
});
