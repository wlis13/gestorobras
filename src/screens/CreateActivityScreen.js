// src/screens/CreateActivityScreen.js
import React, { useState } from 'react';
import {
  View, Text, ScrollView, StyleSheet,
  Alert, KeyboardAvoidingView, Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useObras } from '../context/ObraContext';
import Input from '../components/Input';
import Button from '../components/Button';
import { colors } from '../styles/globalStyles';

export default function CreateActivityScreen({ route, navigation }) {
  const { obraId, activity } = route.params;
  const isEditing = !!activity;

  const { addActivityToObra, updateActivityInObra } = useObras();

  const [form, setForm] = useState({
    title:       activity?.title       || '',
    description: activity?.description || '',
    notes:       activity?.notes       || activity?.observations || '',
  });
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);

  const set = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: null }));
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
      if (isEditing) {
        await updateActivityInObra(obraId, activity.id, {
          title:       form.title.trim(),
          description: form.description.trim(),
          notes:       form.notes.trim(),
          observations: form.notes.trim(), // compatibilidade com dados antigos
        });
      } else {
        await addActivityToObra(obraId, {
          title:       form.title.trim(),
          description: form.description.trim(),
          notes:       form.notes.trim(),
          observations: form.notes.trim(),
        });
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
          </View>

          <View style={styles.btnGroup}>
            <Button
              title={isEditing ? 'Salvar Alterações' : 'Registrar Atividade'}
              onPress={handleSubmit}
              loading={loading}
              icon={
                <Ionicons
                  name={isEditing ? 'save-outline' : 'checkmark-circle-outline'}
                  size={20}
                  color="#fff"
                />
              }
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
  btnGroup: { paddingHorizontal: 16, marginTop: 24, gap: 12 },
});
