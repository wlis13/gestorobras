import React, { useState } from 'react';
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
import { useAuth } from '../context/AuthContext';
import { isWorkshopBranch } from '../services/companyService';

// Ferramentas: informacao interna de quem executa a obra/servico.
// Aparece no PDF de detalhes da obra/servico, nunca no orcamento.
export default function ToolListEditor({ tools, onChange }) {
  const { company } = useAuth();
  const isWorkshop = isWorkshopBranch(company);
  const [draft, setDraft] = useState('');
  const [draftQuantity, setDraftQuantity] = useState('1');

  const addTool = () => {
    const name = draft.trim();
    if (!name) return;
    onChange([
      ...tools,
      { id: generateId(), name, quantity: draftQuantity.trim() || '1' },
    ]);
    setDraft('');
    setDraftQuantity('1');
  };

  const updateTool = (id, patch) => {
    onChange(tools.map((tool) => (tool.id === id ? { ...tool, ...patch } : tool)));
  };

  const removeTool = (id) => {
    onChange(tools.filter((tool) => tool.id !== id));
  };

  return (
    <View style={styles.wrapper}>
      <View style={styles.labelRow}>
        <Text style={styles.label}>Ferramentas (uso interno)</Text>
        <Text style={styles.count}>{tools.length} {tools.length === 1 ? 'item' : 'itens'}</Text>
      </View>
      <Text style={styles.hint}>
        {isWorkshop
          ? 'Ferramentas necessárias para executar este serviço. Não aparecem no orçamento do cliente.'
          : 'Ferramentas necessárias para executar esta obra. Não aparecem no orçamento do cliente.'}
      </Text>

      <View style={styles.addRow}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          placeholder="Adicionar uma ferramenta..."
          placeholderTextColor={colors.textSecondary}
          style={styles.addInput}
          returnKeyType="done"
          onSubmitEditing={addTool}
        />
        <TextInput
          value={draftQuantity}
          onChangeText={setDraftQuantity}
          placeholder="Qtd."
          placeholderTextColor={colors.textSecondary}
          style={styles.quantityInput}
          keyboardType="decimal-pad"
          returnKeyType="done"
          onSubmitEditing={addTool}
        />
        <TouchableOpacity
          style={[styles.addButton, !draft.trim() && styles.addButtonDisabled]}
          onPress={addTool}
          disabled={!draft.trim()}
          activeOpacity={0.75}
        >
          <Ionicons name="add" size={22} color="#fff" />
        </TouchableOpacity>
      </View>

      <View style={styles.list}>
        {tools.length === 0 ? (
          <View style={styles.emptyState}>
            <Ionicons name="construct-outline" size={22} color={colors.textSecondary} />
            <Text style={styles.emptyText}>Nenhuma ferramenta cadastrada ainda.</Text>
          </View>
        ) : (
          tools.map((tool, index) => (
            <View key={tool.id} style={styles.toolRow}>
              <View style={styles.indexPill}>
                <Text style={styles.indexText}>{index + 1}</Text>
              </View>
              <TextInput
                value={tool.name}
                onChangeText={(value) => updateTool(tool.id, { name: value })}
                placeholder="Nome da ferramenta"
                placeholderTextColor={colors.textSecondary}
                style={styles.toolInput}
                multiline
              />
              <TextInput
                value={String(tool.quantity ?? '1')}
                onChangeText={(value) => updateTool(tool.id, { quantity: value })}
                placeholder="Qtd."
                placeholderTextColor={colors.textSecondary}
                style={styles.quantityInput}
                keyboardType="decimal-pad"
              />
              <TouchableOpacity
                style={styles.removeButton}
                onPress={() => removeTool(tool.id)}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Ionicons name="trash-outline" size={18} color={colors.danger} />
              </TouchableOpacity>
            </View>
          ))
        )}
      </View>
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
  hint: { fontSize: 12, color: colors.textSecondary, marginBottom: 10 },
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
  quantityInput: {
    width: 64,
    minHeight: 46,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 10,
    fontSize: 15,
    color: colors.text,
    backgroundColor: colors.background,
    textAlign: 'center',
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
  toolRow: {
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
  toolInput: {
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
});
