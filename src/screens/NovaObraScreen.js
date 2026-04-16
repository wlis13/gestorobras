// src/screens/NovaObraScreen.js
import React, { useState } from 'react';
import {
  View, Text, ScrollView, StyleSheet,
  TouchableOpacity, Alert, KeyboardAvoidingView, Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useObras } from '../context/ObraContext';
import Input from '../components/Input';
import Button from '../components/Button';
import { colors } from '../styles/globalStyles';

const STATUS_OPTIONS = ['Em andamento', 'Pausada', 'Concluída'];

const initialForm = {
  name: '',
  client: '',
  description: '',
  address: '',
  status: 'Em andamento',
  startDate: new Date().toISOString().split('T')[0],
  endDate: '',
};

export default function NovaObraScreen({ navigation }) {
  const { addObra } = useObras();
  const [form, setForm] = useState(initialForm);
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);

  const set = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: null }));
  };

  const validate = () => {
    const e = {};
    if (!form.name.trim()) e.name = 'Nome é obrigatório';
    if (!form.client.trim()) e.client = 'Cliente é obrigatório';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSubmit = async () => {
    if (!validate()) return;
    setLoading(true);
    try {
      const obra = await addObra({
        ...form,
        startDate: form.startDate
          ? new Date(form.startDate + 'T00:00:00').toISOString()
          : new Date().toISOString(),
        endDate: form.endDate
          ? new Date(form.endDate + 'T00:00:00').toISOString()
          : null,
      });
      Alert.alert('Obra criada!', `"${form.name}" foi adicionada com sucesso.`, [
        {
          text: 'Abrir Obra',
          onPress: () =>
            navigation.replace('ObraDetalhes', { obraId: obra.id, obraName: obra.name }),
        },
        { text: 'Voltar', onPress: () => navigation.goBack() },
      ]);
    } catch {
      Alert.alert('Erro', 'Não foi possível criar a obra. Tente novamente.');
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
          {/* Seção: Informações básicas */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Ionicons name="document-text-outline" size={16} color={colors.text} />
              <Text style={styles.sectionTitle}>Informações Básicas</Text>
            </View>
            <Input
              label="Nome da Obra"
              value={form.name}
              onChangeText={(v) => set('name', v)}
              placeholder="Ex: Revestimento Epóxi Galpão Norte"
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
            <Input
              label="Descrição do Serviço"
              value={form.description}
              onChangeText={(v) => set('description', v)}
              placeholder="Descreva o serviço a ser realizado..."
              multiline
              numberOfLines={4}
            />
            <Input
              label="Endereço"
              value={form.address}
              onChangeText={(v) => set('address', v)}
              placeholder="Rua, número, cidade, estado"
            />
          </View>

          {/* Seção: Status */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Ionicons name="flash-outline" size={16} color={colors.text} />
              <Text style={styles.sectionTitle}>Status Inicial</Text>
            </View>
            <View style={styles.statusRow}>
              {STATUS_OPTIONS.map((s) => (
                <TouchableOpacity
                  key={s}
                  style={[styles.statusBtn, form.status === s && styles.statusBtnOn]}
                  onPress={() => set('status', s)}
                >
                  <Text style={[styles.statusTxt, form.status === s && styles.statusTxtOn]}>
                    {s}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Seção: Datas */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Ionicons name="calendar-outline" size={16} color={colors.text} />
              <Text style={styles.sectionTitle}>Datas</Text>
            </View>
            <Input
              label="Data de Início"
              value={form.startDate}
              onChangeText={(v) => set('startDate', v)}
              placeholder="AAAA-MM-DD"
              keyboardType="numeric"
            />
            <Input
              label="Data de Término (opcional)"
              value={form.endDate}
              onChangeText={(v) => set('endDate', v)}
              placeholder="AAAA-MM-DD"
              keyboardType="numeric"
            />
            <View style={styles.hintRow}>
              <Ionicons name="information-circle-outline" size={14} color={colors.textSecondary} />
              <Text style={styles.hint}>Formato: Ano-Mês-Dia. Ex: 2025-06-30</Text>
            </View>
          </View>

          {/* Botões */}
          <View style={styles.btnGroup}>
            <Button
              title="Criar Obra"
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
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.text,
  },
  statusRow: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
  statusBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: colors.border,
    alignItems: 'center',
    backgroundColor: colors.background,
  },
  statusBtnOn: { borderColor: colors.primary, backgroundColor: colors.primary },
  statusTxt: { fontSize: 13, fontWeight: '500', color: colors.textSecondary },
  statusTxtOn: { color: '#fff', fontWeight: '700' },
  hintRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: -8 },
  hint: { fontSize: 12, color: colors.textSecondary },
  btnGroup: { paddingHorizontal: 16, marginTop: 24, gap: 12 },
});
