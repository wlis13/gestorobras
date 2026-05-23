// src/screens/EditPhotoScreen.js
import React, { useState } from 'react';
import {
  View, Text, StyleSheet,
  TouchableOpacity, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useObras } from '../context/ObraContext';
import Button from '../components/Button';
import CachedPhotoImage from '../components/CachedPhotoImage';
import { colors } from '../styles/globalStyles';

const CATS = ['Antes', 'Durante', 'Depois'];
const CAT_COLOR = { Antes: '#E91E63', Durante: '#2196F3', Depois: '#4CAF50' };

export default function EditPhotoScreen({ route, navigation }) {
  const { obraId, photo } = route.params;
  const { updatePhotoInObra } = useObras();

  const [selectedCat, setSelectedCat] = useState(photo.category);
  const [loading, setLoading] = useState(false);

  const handleSave = async () => {
    if (selectedCat === photo.category) {
      navigation.goBack();
      return;
    }
    setLoading(true);
    try {
      await updatePhotoInObra(obraId, photo.id, { category: selectedCat });
      navigation.goBack();
    } catch {
      Alert.alert('Erro', 'Não foi possível salvar as alterações.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      {/* Preview da foto */}
      <View style={styles.previewWrap}>
        <CachedPhotoImage uri={photo.uri} style={styles.preview} resizeMode="cover" />
      </View>

      {/* Seleção de categoria */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Ionicons name="pricetag-outline" size={16} color={colors.text} />
          <Text style={styles.sectionTitle}>Tipo da Foto</Text>
        </View>

        <View style={styles.catsRow}>
          {CATS.map((cat) => {
            const isSelected = selectedCat === cat;
            const color = CAT_COLOR[cat];
            return (
              <TouchableOpacity
                key={cat}
                style={[
                  styles.catBtn,
                  isSelected && { borderColor: color, backgroundColor: color + '18' },
                ]}
                onPress={() => setSelectedCat(cat)}
                activeOpacity={0.7}
              >
                {isSelected && (
                  <Ionicons name="checkmark-circle" size={16} color={color} />
                )}
                <Text style={[styles.catTxt, isSelected && { color, fontWeight: '700' }]}>
                  {cat}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* Botão salvar */}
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
  previewWrap: {
    marginHorizontal: 16, marginTop: 16,
    borderRadius: 16, overflow: 'hidden',
    height: 260,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12, shadowRadius: 8, elevation: 4,
  },
  preview: { width: '100%', height: '100%' },
  section: {
    backgroundColor: colors.surface,
    marginHorizontal: 16, marginTop: 16,
    borderRadius: 12, padding: 16,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05, shadowRadius: 4, elevation: 2,
  },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 14 },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
  catsRow: { flexDirection: 'row', gap: 10 },
  catBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center',
    justifyContent: 'center', gap: 6,
    paddingVertical: 12, borderRadius: 10,
    borderWidth: 1.5, borderColor: colors.border,
    backgroundColor: colors.background,
  },
  catTxt: { fontSize: 14, fontWeight: '500', color: colors.textSecondary },
  btnGroup: { paddingHorizontal: 16, marginTop: 24, gap: 12 },
});
