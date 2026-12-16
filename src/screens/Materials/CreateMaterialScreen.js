import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Alert,
  KeyboardAvoidingView,
  Platform,
  TouchableOpacity,
  Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { useMaterials } from '../../context/MaterialContext';
import { useAuth } from '../../context/AuthContext';
import Input from '../../components/Input';
import Button from '../../components/Button';
import { colors } from '../../styles/globalStyles';
import { getBranchTerms } from '../../services/companyService';
import {
  CONSUMPTION_UNITS,
  formatNumberForInput,
  getUnitShortLabel,
  parseNumericInput,
} from '../../utils/materials';

const createInitialState = (material) => ({
  name: material?.name ?? '',
  densityKgPerLiter: formatNumberForInput(material?.densityKgPerLiter ?? 1, 4),
  consumptionPerSquareMeter: parseNumericInput(material?.consumptionPerSquareMeter) > 0
    ? formatNumberForInput(material.consumptionPerSquareMeter, 4)
    : '',
  consumptionUnit: material?.consumptionUnit || CONSUMPTION_UNITS[0],
  image: material?.image ?? null,
  technicalSheetFile: material?.technicalSheetFile ?? null,
  technicalSheetLink: material?.technicalSheetLink ?? '',
});

function UnitSelector({ label, value, options, onSelect, error = null }) {
  return (
    <View style={styles.unitFieldWrap}>
      <Text style={styles.inputLabel}>
        {label}
        <Text style={styles.required}> *</Text>
      </Text>
      <View style={styles.unitChoiceRow}>
        {options.map((unit) => {
          const active = value === unit;

          return (
            <TouchableOpacity
              key={unit}
              style={[styles.unitChoiceBtn, active && styles.unitChoiceBtnActive]}
              onPress={() => onSelect(unit)}
              activeOpacity={0.7}
            >
              <Text style={[styles.unitChoiceText, active && styles.unitChoiceTextActive]}>
                {getUnitShortLabel(unit)}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
      {error ? <Text style={styles.fieldError}>{error}</Text> : null}
    </View>
  );
}

export default function CreateMaterialScreen({ navigation, route }) {
  const { materialId } = route.params ?? {};
  const { addMaterial, updateMaterial, getMaterial } = useMaterials();
  const { user, company } = useAuth();
  const terms = getBranchTerms(company);
  const isWorkshop = terms.isWorkshop;
  // Dono/admin da própria empresa também gerencia o catálogo (peças).
  const isAdmin =
    user?.role === 'admin' ||
    company?.company_role === 'owner' ||
    company?.company_role === 'admin';
  const material = getMaterial(materialId);
  const isEditing = Boolean(materialId);

  const [form, setForm] = useState(() => createInitialState(material));
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setForm(createInitialState(material));
  }, [material]);

  const clearError = (...fields) => {
    setErrors((prev) => {
      const next = { ...prev };
      fields.forEach((field) => {
        delete next[field];
      });
      return next;
    });
  };

  const setField = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    clearError(field);
  };

  const pickImage = async (useCamera) => {
    const permission = useCamera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (permission.status !== 'granted') {
      Alert.alert(
        'Permissao negada',
        useCamera ? 'Acesso a camara negado.' : 'Acesso a galeria negado.'
      );
      return;
    }

    const result = useCamera
      ? await ImagePicker.launchCameraAsync({ quality: 0.8 })
      : await ImagePicker.launchImageLibraryAsync({ quality: 0.8 });

    if (!result.canceled && result.assets?.length) {
      setField('image', result.assets[0].uri);
    }
  };

  const pickTechnicalSheet = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf'],
        copyToCacheDirectory: true,
      });

      if (result.canceled || !result.assets?.length) return;

      const asset = result.assets[0];
      setField('technicalSheetFile', {
        uri: asset.uri,
        name: asset.name || 'Ficha tecnica.pdf',
        mimeType: asset.mimeType || 'application/pdf',
        size: asset.size || 0,
      });
    } catch {
      Alert.alert('Erro', 'Nao foi possivel selecionar o PDF da ficha tecnica.');
    }
  };

  const validate = () => {
    const nextErrors = {};

    if (!form.name.trim()) nextErrors.name = 'O nome e obrigatorio';
    // Peças de oficina não têm densidade/consumo por m².
    if (!isWorkshop) {
      if (parseNumericInput(form.densityKgPerLiter) <= 0) {
        nextErrors.densityKgPerLiter = 'Informe uma densidade maior que zero';
      }
      if (parseNumericInput(form.consumptionPerSquareMeter) <= 0) {
        nextErrors.consumptionPerSquareMeter = 'Informe um consumo maior que zero';
      }
      if (!form.consumptionUnit) {
        nextErrors.consumptionUnit = 'Selecione a unidade de consumo';
      }
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSave = async () => {
    if (!validate()) return;

    setLoading(true);
    try {
      const payload = {
        name: form.name.trim(),
        densityKgPerLiter: parseNumericInput(form.densityKgPerLiter) || 1,
        consumptionPerSquareMeter: isWorkshop
          ? parseNumericInput(form.consumptionPerSquareMeter) || 1
          : parseNumericInput(form.consumptionPerSquareMeter),
        consumptionUnit: form.consumptionUnit,
        image: form.image ?? null,
        technicalSheetFile: form.technicalSheetFile ?? null,
        technicalSheetLink: form.technicalSheetLink.trim(),
        purchaseType: '',
        purchaseUnitQuantity: '',
        purchaseUnit: '',
        purchasePrice: '',
      };

      if (isEditing) {
        await updateMaterial(materialId, payload);
      } else {
        await addMaterial(payload);
      }

      navigation.goBack();
    } catch (error) {
      console.error('[CreateMaterialScreen] Erro ao salvar material:', error);
      Alert.alert(
        'Erro',
        error?.message || (
          isEditing
            ? `Nao foi possivel atualizar ${isWorkshop ? 'a peca' : 'o material'}. Tente novamente.`
            : `Nao foi possivel salvar ${isWorkshop ? 'a peca' : 'o material'}. Tente novamente.`
        )
      );
    } finally {
      setLoading(false);
    }
  };

  if (isEditing && !material) {
    return (
      <View style={styles.notFound}>
        <Text style={styles.notFoundText}>{terms.material} nao encontrad{isWorkshop ? 'a' : 'o'}.</Text>
      </View>
    );
  }

  if (!isAdmin) {
    return (
      <View style={styles.notFound}>
        <Ionicons name="lock-closed-outline" size={48} color={colors.border} />
        <Text style={styles.notFoundText}>Acesso restrito</Text>
      </View>
    );
  }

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
              <Ionicons name="cube-outline" size={16} color={colors.text} />
              <Text style={styles.sectionTitle}>
                {isEditing ? `Editar ${terms.material}` : isWorkshop ? 'Nova Peça' : 'Novo Material'}
              </Text>
            </View>

            <Input
              label={isWorkshop ? 'Nome da peça' : 'Nome do material'}
              value={form.name}
              onChangeText={(value) => setField('name', value)}
              placeholder={isWorkshop ? 'Ex: Pastilha de freio dianteira' : 'Ex: Resina epoxi'}
              required
              error={errors.name}
            />

            {!isWorkshop ? (
            <Input
              label="Densidade (kg/L)"
              value={form.densityKgPerLiter}
              onChangeText={(value) => setField('densityKgPerLiter', value)}
              placeholder="Ex: 1,0"
              keyboardType="decimal-pad"
              required
              error={errors.densityKgPerLiter}
            />
            ) : null}
          </View>

          {!isWorkshop ? (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Ionicons name="flask-outline" size={16} color={colors.text} />
              <Text style={styles.sectionTitle}>Consumo tecnico</Text>
            </View>

            <Input
              label="Consumo por M2"
              value={form.consumptionPerSquareMeter}
              onChangeText={(value) => setField('consumptionPerSquareMeter', value)}
              placeholder="Ex: 1,5"
              keyboardType="decimal-pad"
              required
              error={errors.consumptionPerSquareMeter}
            />

            <UnitSelector
              label="Unidade de consumo"
              value={form.consumptionUnit}
              options={CONSUMPTION_UNITS}
              onSelect={(value) => setField('consumptionUnit', value)}
              error={errors.consumptionUnit}
            />

            <Text style={styles.helperText}>
              Este valor sera usado como padrao ao adicionar o material a uma obra.
            </Text>
          </View>
          ) : null}

          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Ionicons name="document-text-outline" size={16} color={colors.text} />
              <Text style={styles.sectionTitle}>Ficha tecnica</Text>
              <Text style={styles.optionalLabel}>(opcional)</Text>
            </View>

            <TouchableOpacity style={styles.docBtn} onPress={pickTechnicalSheet} activeOpacity={0.8}>
              <Ionicons name="document-attach-outline" size={22} color={colors.secondary} />
              <View style={styles.docBtnTextWrap}>
                <Text style={styles.docBtnTitle}>
                  {form.technicalSheetFile ? 'Trocar PDF da ficha tecnica' : 'Selecionar PDF da ficha tecnica'}
                </Text>
                <Text style={styles.docBtnSubtitle}>
                  Apenas arquivos PDF
                </Text>
              </View>
            </TouchableOpacity>

            {form.technicalSheetFile ? (
              <View style={styles.fileCard}>
                <View style={styles.fileInfo}>
                  <Ionicons name="document-text-outline" size={18} color={colors.secondary} />
                  <Text style={styles.fileName} numberOfLines={2}>
                    {form.technicalSheetFile.name}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => setField('technicalSheetFile', null)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Ionicons name="trash-outline" size={18} color={colors.danger} />
                </TouchableOpacity>
              </View>
            ) : (
              <Text style={styles.helperText}>Nenhum PDF selecionado.</Text>
            )}

            <Input
              label="Link da ficha tecnica online"
              value={form.technicalSheetLink}
              onChangeText={(value) => setField('technicalSheetLink', value)}
              placeholder="Ex: https://site.com/ficha-tecnica"
              keyboardType="url"
              autoCapitalize="none"
            />
          </View>

          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Ionicons name="image-outline" size={16} color={colors.text} />
              <Text style={styles.sectionTitle}>Foto {isWorkshop ? 'da Peça' : 'do Material'}</Text>
              <Text style={styles.optionalLabel}>(opcional)</Text>
            </View>

            {form.image && (form.image.startsWith('http') || form.image.startsWith('file')) ? (
              <View style={styles.previewWrap}>
                <Image source={{ uri: form.image }} style={styles.preview} resizeMode="cover" />
                <TouchableOpacity
                  style={styles.removeImg}
                  onPress={() => setField('image', null)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Ionicons name="close-circle" size={26} color={colors.danger} />
                </TouchableOpacity>
              </View>
            ) : (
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

          <View style={styles.btnGroup}>
            {isAdmin && (
              <Button
                title={isEditing ? 'Salvar Alteracoes' : isWorkshop ? 'Salvar Peça' : 'Salvar Material'}
                onPress={handleSave}
                loading={loading}
                icon={
                  <Ionicons
                    name={isEditing ? 'save-outline' : 'checkmark-circle-outline'}
                    size={20}
                    color="#fff"
                  />
                }
              />
            )}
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
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 14 },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
  optionalLabel: { fontSize: 12, color: colors.textSecondary, marginLeft: 2 },
  inputLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.text,
    marginBottom: 6,
  },
  required: { color: colors.danger },
  unitFieldWrap: { marginTop: 8, marginBottom: 12 },
  unitChoiceRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  unitChoiceBtn: {
    minWidth: 62,
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
  unitChoiceBtnActive: {
    borderColor: colors.secondary,
    backgroundColor: colors.secondary + '18',
  },
  unitChoiceText: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  unitChoiceTextActive: {
    color: colors.secondary,
    fontWeight: '700',
  },
  fieldError: {
    fontSize: 12,
    color: colors.danger,
    marginTop: 4,
  },
  docBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 14,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderStyle: 'dashed',
    backgroundColor: colors.background,
    marginBottom: 10,
  },
  docBtnTextWrap: { flex: 1 },
  docBtnTitle: { fontSize: 13, fontWeight: '700', color: colors.secondary },
  docBtnSubtitle: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  fileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  fileInfo: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
  fileName: { flex: 1, fontSize: 12, color: colors.text },
  helperText: { fontSize: 12, color: colors.textSecondary, marginBottom: 12 },
  photoRow: { flexDirection: 'row', gap: 12 },
  photoBtn: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
    paddingVertical: 18,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderStyle: 'dashed',
    backgroundColor: colors.background,
  },
  photoBtnTxt: { fontSize: 13, fontWeight: '600', color: colors.secondary },
  previewWrap: {
    borderRadius: 10,
    overflow: 'hidden',
    height: 180,
    position: 'relative',
  },
  preview: { width: '100%', height: '100%' },
  removeImg: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: '#fff',
    borderRadius: 13,
  },
  btnGroup: { paddingHorizontal: 16, marginTop: 24, gap: 12 },
});
