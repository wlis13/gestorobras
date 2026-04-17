// src/screens/Materials/CreateMaterialScreen.js
import React, { useState } from 'react';
import {
  View, Text, ScrollView, StyleSheet,
  Alert, KeyboardAvoidingView, Platform,
  TouchableOpacity, Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useMaterials } from '../../context/MaterialContext';
import Input from '../../components/Input';
import Button from '../../components/Button';
import { colors } from '../../styles/globalStyles';

const UNITS = ['Saco', 'M²', 'M³', 'kg', 'g'];

export default function CreateMaterialScreen({ navigation }) {
  const { addMaterial } = useMaterials();

  const [name, setName]     = useState('');
  const [unit, setUnit]     = useState('');
  const [price, setPrice]   = useState('');
  const [image, setImage]   = useState(null);
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);

  const clearError = (field) =>
    setErrors((prev) => ({ ...prev, [field]: null }));

  // ─── Foto ─────────────────────────────────────────────────────────────────

  const pickImage = async (useCamera) => {
    const perm = useCamera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (perm.status !== 'granted') {
      Alert.alert('Permissão negada', useCamera ? 'Acesso à câmera negado.' : 'Acesso à galeria negado.');
      return;
    }

    const result = useCamera
      ? await ImagePicker.launchCameraAsync({ quality: 0.8 })
      : await ImagePicker.launchImageLibraryAsync({ quality: 0.8 });

    if (!result.canceled && result.assets?.length) {
      setImage(result.assets[0].uri);
    }
  };

  // ─── Validação e gravação ─────────────────────────────────────────────────

  const validate = () => {
    const e = {};
    if (!name.trim())  e.name  = 'O nome é obrigatório';
    if (!unit)         e.unit  = 'Selecione uma unidade';
    if (!price.trim()) e.price = 'O preço é obrigatório';
    else if (isNaN(parseFloat(price.replace(',', '.')))) e.price = 'Preço inválido';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSave = async () => {
    if (!validate()) return;
    setLoading(true);
    try {
      await addMaterial({
        name:  name.trim(),
        unit,
        price: parseFloat(price.replace(',', '.')),
        image: image ?? null,
      });
      navigation.goBack();
    } catch {
      Alert.alert('Erro', 'Não foi possível salvar o material. Tente novamente.');
    } finally {
      setLoading(false);
    }
  };

  // ─── Render ───────────────────────────────────────────────────────────────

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
          {/* ── Dados básicos ── */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Ionicons name="cube-outline" size={16} color={colors.text} />
              <Text style={styles.sectionTitle}>Novo Material</Text>
            </View>

            <Input
              label="Nome do material"
              value={name}
              onChangeText={(v) => { setName(v); clearError('name'); }}
              placeholder="Ex: Cimento CP II"
              required
              error={errors.name}
            />

            {/* Unidade — seleção */}
            <View style={styles.fieldWrap}>
              <Text style={styles.fieldLabel}>
                Unidade <Text style={styles.required}>*</Text>
              </Text>
              <View style={styles.unitsRow}>
                {UNITS.map((u) => {
                  const active = unit === u;
                  return (
                    <TouchableOpacity
                      key={u}
                      style={[styles.unitBtn, active && styles.unitBtnActive]}
                      onPress={() => { setUnit(u); clearError('unit'); }}
                      activeOpacity={0.7}
                    >
                      <Text style={[styles.unitTxt, active && styles.unitTxtActive]}>{u}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              {errors.unit ? <Text style={styles.errorTxt}>{errors.unit}</Text> : null}
            </View>

            <Input
              label="Preço unitário (€)"
              value={price}
              onChangeText={(v) => { setPrice(v); clearError('price'); }}
              placeholder="Ex: 35,90"
              keyboardType="decimal-pad"
              required
              error={errors.price}
            />
          </View>

          {/* ── Foto ── */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Ionicons name="image-outline" size={16} color={colors.text} />
              <Text style={styles.sectionTitle}>Foto do Material</Text>
              <Text style={styles.optionalLabel}>(opcional)</Text>
            </View>

            {image ? (
              /* Preview */
              <View style={styles.previewWrap}>
                <Image source={{ uri: image }} style={styles.preview} resizeMode="cover" />
                <TouchableOpacity
                  style={styles.removeImg}
                  onPress={() => setImage(null)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Ionicons name="close-circle" size={26} color={colors.danger} />
                </TouchableOpacity>
              </View>
            ) : (
              /* Botões de captura */
              <View style={styles.photoRow}>
                <TouchableOpacity style={styles.photoBtn} onPress={() => pickImage(true)}>
                  <Ionicons name="camera-outline" size={24} color={colors.secondary} />
                  <Text style={styles.photoBtnTxt}>Tirar Foto</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.photoBtn} onPress={() => pickImage(false)}>
                  <Ionicons name="images-outline" size={24} color={colors.secondary} />
                  <Text style={styles.photoBtnTxt}>Galeria</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>

          {/* ── Botões ── */}
          <View style={styles.btnGroup}>
            <Button
              title="Salvar Material"
              onPress={handleSave}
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
    marginHorizontal: 16, marginTop: 16,
    borderRadius: 12, padding: 16,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05, shadowRadius: 4, elevation: 2,
  },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 14 },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
  optionalLabel: { fontSize: 12, color: colors.textSecondary, marginLeft: 2 },

  // ── Unidade ──
  fieldWrap: { marginBottom: 16 },
  fieldLabel: { fontSize: 14, fontWeight: '600', color: colors.text, marginBottom: 8 },
  required: { color: colors.danger },
  unitsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  unitBtn: {
    paddingHorizontal: 16, paddingVertical: 9,
    borderRadius: 8, borderWidth: 1.5, borderColor: colors.border,
    backgroundColor: colors.background,
  },
  unitBtnActive: {
    borderColor: colors.secondary, backgroundColor: colors.secondary + '18',
  },
  unitTxt: { fontSize: 14, fontWeight: '500', color: colors.textSecondary },
  unitTxtActive: { color: colors.secondary, fontWeight: '700' },
  errorTxt: { fontSize: 12, color: colors.danger, marginTop: 4 },

  // ── Foto ──
  photoRow: { flexDirection: 'row', gap: 12 },
  photoBtn: {
    flex: 1, alignItems: 'center', gap: 6,
    paddingVertical: 18, borderRadius: 10,
    borderWidth: 1.5, borderColor: colors.border,
    borderStyle: 'dashed', backgroundColor: colors.background,
  },
  photoBtnTxt: { fontSize: 13, fontWeight: '600', color: colors.secondary },
  previewWrap: {
    borderRadius: 10, overflow: 'hidden',
    height: 180, position: 'relative',
  },
  preview: { width: '100%', height: '100%' },
  removeImg: {
    position: 'absolute', top: 8, right: 8,
    backgroundColor: '#fff', borderRadius: 13,
  },

  // ── Botões ──
  btnGroup: { paddingHorizontal: 16, marginTop: 24, gap: 12 },
});
