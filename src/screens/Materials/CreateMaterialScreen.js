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
import { useMaterials } from '../../context/MaterialContext';
import Input from '../../components/Input';
import Button from '../../components/Button';
import { colors } from '../../styles/globalStyles';
import {
  canConvertMeasurementUnits,
  CONSUMPTION_UNITS,
  formatPurchasePackageContent,
  getPurchaseTypeLabel,
  getUnitShortLabel,
  isCountUnit,
  isDirectPurchaseType,
  PACKAGE_PURCHASE_TYPE,
  parseNumericInput,
  PURCHASE_TYPE_OPTIONS,
  PURCHASE_UNITS,
} from '../../utils/materials';

const normalizeOption = (option) =>
  typeof option === 'string'
    ? { value: option, label: option }
    : option;

const getSelectableUnits = (currentUnit, defaultUnits) => {
  if (!currentUnit || defaultUnits.includes(currentUnit)) {
    return defaultUnits;
  }

  return [...defaultUnits, currentUnit];
};

const createInitialState = (material) => ({
  name: material?.name ?? '',
  purchaseType: material?.purchaseType ?? '',
  purchaseUnitQuantity: material?.purchaseUnitQuantity
    ? String(material.purchaseUnitQuantity).replace('.', ',')
    : '',
  purchaseUnit: material?.purchaseUnit ?? '',
  purchasePrice: material?.purchasePrice
    ? String(material.purchasePrice).replace('.', ',')
    : '',
  image: material?.image ?? null,
});

function ChoiceSelector({ label, value, options, onSelect, error }) {
  return (
    <View style={styles.fieldWrap}>
      <Text style={styles.fieldLabel}>
        {label} <Text style={styles.required}>*</Text>
      </Text>
      <View style={styles.unitsRow}>
        {options.map((option) => {
          const normalized = normalizeOption(option);
          const active = value === normalized.value;

          return (
            <TouchableOpacity
              key={normalized.value}
              style={[styles.unitBtn, active && styles.unitBtnActive]}
              onPress={() => onSelect(normalized.value)}
              activeOpacity={0.7}
            >
              <Text style={[styles.unitTxt, active && styles.unitTxtActive]}>
                {normalized.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
      {error ? <Text style={styles.errorTxt}>{error}</Text> : null}
    </View>
  );
}

export default function CreateMaterialScreen({ navigation, route }) {
  const { materialId } = route.params ?? {};
  const { addMaterial, updateMaterial, getMaterial } = useMaterials();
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
    setForm((prev) => {
      const next = { ...prev, [field]: value };

      if (field === 'purchaseType' && isDirectPurchaseType(value)) {
        if (!next.purchaseUnit || isCountUnit(next.purchaseUnit)) {
          next.purchaseUnit = CONSUMPTION_UNITS[1];
        }
      }

      return next;
    });

    if (field === 'purchaseType') {
      clearError('purchaseType', 'purchaseUnitQuantity', 'purchaseUnit', 'purchasePrice');
      return;
    }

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

  const validate = () => {
    const nextErrors = {};
    const parsedPurchaseQty = parseNumericInput(form.purchaseUnitQuantity);
    const parsedPurchasePrice = parseNumericInput(form.purchasePrice);
    const isDirect = isDirectPurchaseType(form.purchaseType);
    const isPackage = form.purchaseType === PACKAGE_PURCHASE_TYPE;

    if (!form.name.trim()) nextErrors.name = 'O nome e obrigatorio';

    if (!form.purchaseType) {
      nextErrors.purchaseType = 'Selecione o tipo de compra';
    }

    if (!form.purchaseUnit) {
      nextErrors.purchaseUnit = isDirect
        ? 'Selecione a unidade do preco'
        : 'Selecione a unidade da compra';
    }

    if (isPackage) {
      if (!form.purchaseUnitQuantity.trim()) {
        nextErrors.purchaseUnitQuantity = 'A quantidade por unidade de compra e obrigatoria';
      } else if (parsedPurchaseQty <= 0) {
        nextErrors.purchaseUnitQuantity = 'A quantidade por unidade deve ser maior que zero';
      }
    }

    if (!form.purchasePrice.trim()) {
      nextErrors.purchasePrice = isDirect
        ? 'O preco por unidade de medida e obrigatorio'
        : 'O preco por unidade de compra e obrigatorio';
    } else if (parsedPurchasePrice <= 0) {
      nextErrors.purchasePrice = 'O preco deve ser maior que zero';
    }

    if (isDirect && form.purchaseUnit && isCountUnit(form.purchaseUnit)) {
      nextErrors.purchaseUnit = 'Compra por medida direta aceita apenas g, kg ou L';
    }

    if (
      form.purchaseUnit &&
      !isCountUnit(form.purchaseUnit) &&
      !canConvertMeasurementUnits(CONSUMPTION_UNITS[0], form.purchaseUnit) &&
      !canConvertMeasurementUnits(CONSUMPTION_UNITS[1], form.purchaseUnit) &&
      !canConvertMeasurementUnits(CONSUMPTION_UNITS[2], form.purchaseUnit)
    ) {
      nextErrors.purchaseUnit = 'A unidade do preco/compra deve ser compativel com a unidade de consumo';
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSave = async () => {
    if (!validate()) return;

    setLoading(true);
    try {
      const isDirect = isDirectPurchaseType(form.purchaseType);
      const payload = {
        name: form.name.trim(),
        purchaseType: form.purchaseType,
        purchaseUnitQuantity: isDirect ? 1 : parseNumericInput(form.purchaseUnitQuantity),
        purchaseUnit: form.purchaseUnit,
        purchasePrice: parseNumericInput(form.purchasePrice),
        image: form.image ?? null,
      };

      if (isEditing) {
        await updateMaterial(materialId, payload);
      } else {
        await addMaterial(payload);
      }

      navigation.goBack();
    } catch {
      Alert.alert(
        'Erro',
        isEditing
          ? 'Nao foi possivel atualizar o material. Tente novamente.'
          : 'Nao foi possivel salvar o material. Tente novamente.'
      );
    } finally {
      setLoading(false);
    }
  };

  if (isEditing && !material) {
    return (
      <View style={styles.notFound}>
        <Text style={styles.notFoundText}>Material nao encontrado.</Text>
      </View>
    );
  }

  const isDirect = isDirectPurchaseType(form.purchaseType);
  const isPackage = form.purchaseType === PACKAGE_PURCHASE_TYPE;
  const purchaseUnits = getSelectableUnits(
    form.purchaseUnit,
    isDirect ? CONSUMPTION_UNITS : PURCHASE_UNITS
  );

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
                {isEditing ? 'Editar Material' : 'Novo Material'}
              </Text>
            </View>

            <Input
              label="Nome do material"
              value={form.name}
              onChangeText={(value) => setField('name', value)}
              placeholder="Ex: Resina epoxi"
              required
              error={errors.name}
            />
          </View>

          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Ionicons name="swap-horizontal-outline" size={16} color={colors.text} />
              <Text style={styles.sectionTitle}>Tipo de compra</Text>
            </View>

            <ChoiceSelector
              label="Tipo de compra"
              value={form.purchaseType}
              options={PURCHASE_TYPE_OPTIONS}
              onSelect={(value) => setField('purchaseType', value)}
              error={errors.purchaseType}
            />
          </View>

          {!!form.purchaseType && (
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Ionicons
                  name={isDirect ? 'cash-outline' : 'cart-outline'}
                  size={16}
                  color={colors.text}
                />
                <Text style={styles.sectionTitle}>
                  {getPurchaseTypeLabel(form.purchaseType)}
                </Text>
              </View>

              {isPackage ? (
                <Input
                  label="Quantidade por unidade de compra"
                  value={form.purchaseUnitQuantity}
                  onChangeText={(value) => setField('purchaseUnitQuantity', value)}
                  placeholder="Ex: 25"
                  keyboardType="decimal-pad"
                  required
                  error={errors.purchaseUnitQuantity}
                />
              ) : null}

              <ChoiceSelector
                label={isDirect ? 'Unidade do preco' : 'Unidade da compra'}
                value={form.purchaseUnit}
                options={purchaseUnits}
                onSelect={(value) => setField('purchaseUnit', value)}
                error={errors.purchaseUnit}
              />

              <Input
                label={isDirect ? 'Preco por unidade de medida (€)' : 'Preco por unidade de compra (€)'}
                value={form.purchasePrice}
                onChangeText={(value) => setField('purchasePrice', value)}
                placeholder={isDirect ? 'Ex: 6,70' : 'Ex: 150'}
                keyboardType="decimal-pad"
                required
                error={errors.purchasePrice}
              />

              {isDirect && form.purchaseUnit ? (
                <Text style={styles.helperText}>
                  {`O custo sera calculado diretamente por ${getUnitShortLabel(form.purchaseUnit)}.`}
                </Text>
              ) : null}

              {isPackage && form.purchaseUnitQuantity && form.purchaseUnit ? (
                <Text style={styles.helperText}>
                  {isCountUnit(form.purchaseUnit)
                    ? 'O conteudo tecnico da embalagem sera definido dentro de cada obra.'
                    : `Cada unidade comprada contem ${formatPurchasePackageContent(
                      form.purchaseUnitQuantity,
                      form.purchaseUnit,
                      form.purchaseUnit
                    )}.`}
                </Text>
              ) : null}
            </View>
          )}

          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Ionicons name="image-outline" size={16} color={colors.text} />
              <Text style={styles.sectionTitle}>Foto do Material</Text>
              <Text style={styles.optionalLabel}>(opcional)</Text>
            </View>

            {form.image ? (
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
            <Button
              title={isEditing ? 'Salvar Alteracoes' : 'Salvar Material'}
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
  fieldWrap: { marginBottom: 16 },
  fieldLabel: { fontSize: 14, fontWeight: '600', color: colors.text, marginBottom: 8 },
  required: { color: colors.danger },
  unitsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  unitBtn: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
  unitBtnActive: {
    borderColor: colors.secondary,
    backgroundColor: colors.secondary + '18',
  },
  unitTxt: { fontSize: 14, fontWeight: '500', color: colors.textSecondary },
  unitTxtActive: { color: colors.secondary, fontWeight: '700' },
  errorTxt: { fontSize: 12, color: colors.danger, marginTop: 4 },
  helperText: { fontSize: 12, color: colors.textSecondary, marginTop: -4 },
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
