// src/screens/EditDocumentScreen.js
import React, { useState } from 'react';
import {
  View, Text, StyleSheet,
  TouchableOpacity, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useObras } from '../context/ObraContext';
import Button from '../components/Button';
import { colors } from '../styles/globalStyles';

const CATS = ['orçamento', 'proposta', 'contrato', 'outros'];
const CAT_CFG = {
  'orçamento': { iconName: 'cash-outline',    color: '#4CAF50' },
  'proposta':  { iconName: 'pencil-outline',   color: '#2196F3' },
  'contrato':  { iconName: 'ribbon-outline',   color: '#9C27B0' },
  'outros':    { iconName: 'document-outline', color: '#607D8B' },
};

export default function EditDocumentScreen({ route, navigation }) {
  const { obraId, document: doc } = route.params;
  const { updateDocumentInObra } = useObras();

  const [selectedCat, setSelectedCat] = useState(doc.category);
  const [loading, setLoading] = useState(false);

  const handleSave = async () => {
    if (selectedCat === doc.category) {
      navigation.goBack();
      return;
    }
    setLoading(true);
    try {
      await updateDocumentInObra(obraId, doc.id, { category: selectedCat });
      navigation.goBack();
    } catch {
      Alert.alert('Erro', 'Não foi possível salvar as alterações.');
    } finally {
      setLoading(false);
    }
  };

  const currentCfg = CAT_CFG[doc.category] ?? CAT_CFG['outros'];

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      {/* Cabeçalho do documento */}
      <View style={styles.docHeader}>
        <View style={[styles.docIconWrap, { backgroundColor: currentCfg.color + '20' }]}>
          <Ionicons name={currentCfg.iconName} size={32} color={currentCfg.color} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.docName} numberOfLines={2}>{doc.name}</Text>
          <Text style={styles.docHint}>Apenas o tipo pode ser alterado</Text>
        </View>
      </View>

      {/* Seleção de categoria */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Ionicons name="pricetag-outline" size={16} color={colors.text} />
          <Text style={styles.sectionTitle}>Tipo do Documento</Text>
        </View>

        <View style={styles.catGrid}>
          {CATS.map((cat) => {
            const cfg = CAT_CFG[cat];
            const isSelected = selectedCat === cat;
            return (
              <TouchableOpacity
                key={cat}
                style={[
                  styles.catBtn,
                  isSelected && { borderColor: cfg.color, backgroundColor: cfg.color + '15' },
                ]}
                onPress={() => setSelectedCat(cat)}
                activeOpacity={0.7}
              >
                {isSelected && (
                  <View style={styles.checkBadge}>
                    <Ionicons name="checkmark-circle" size={16} color={cfg.color} />
                  </View>
                )}
                <Ionicons name={cfg.iconName} size={28} color={isSelected ? cfg.color : colors.textSecondary} />
                <Text style={[styles.catTxt, isSelected && { color: cfg.color, fontWeight: '700' }]}>
                  {cat.charAt(0).toUpperCase() + cat.slice(1)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* Botões */}
      <View style={styles.btnGroup}>
        <Button
          title="Salvar"
          onPress={handleSave}
          loading={loading}
          icon={<Ionicons name="save-outline" size={20} color="#fff" />}
        />
        <Button
          title="Cancelar"
          onPress={() => navigation.goBack()}
          variant="outline"
          disabled={loading}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },

  // ── Cabeçalho doc ──
  docHeader: {
    flexDirection: 'row', alignItems: 'center', gap: 14,
    backgroundColor: colors.surface,
    marginHorizontal: 16, marginTop: 16,
    borderRadius: 12, padding: 16,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05, shadowRadius: 4, elevation: 2,
  },
  docIconWrap: {
    width: 56, height: 56, borderRadius: 12,
    alignItems: 'center', justifyContent: 'center',
  },
  docName: { fontSize: 15, fontWeight: '700', color: colors.text, marginBottom: 4 },
  docHint: { fontSize: 12, color: colors.textSecondary },

  // ── Secção categoria ──
  section: {
    backgroundColor: colors.surface,
    marginHorizontal: 16, marginTop: 16,
    borderRadius: 12, padding: 16,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05, shadowRadius: 4, elevation: 2,
  },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 14 },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
  catGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  catBtn: {
    width: '47%', padding: 14, borderRadius: 10,
    borderWidth: 1.5, borderColor: colors.border,
    alignItems: 'center', gap: 6,
    backgroundColor: colors.background,
    position: 'relative',
  },
  checkBadge: { position: 'absolute', top: 6, right: 6 },
  catTxt: { fontSize: 13, fontWeight: '500', color: colors.textSecondary },

  // ── Botões ──
  btnGroup: { paddingHorizontal: 16, marginTop: 24, gap: 12 },
});
