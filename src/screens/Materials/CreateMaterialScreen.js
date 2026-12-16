import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Alert,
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
import KeyboardAwareScrollView from '../../components/KeyboardAwareScrollView';
import Button from '../../components/Button';
import { colors } from '../../styles/globalStyles';
import { getBranchTerms } from '../../services/companyService';
import {
  CONSUMPTION_UNITS,
  formatNumberForInput,
  getUnitShortLabel,
  parseNumericInput,
} from '../../utils/materials';
import {
  CONSUMPTION_TYPES,
  CONSUMPTION_TYPE_OPTIONS,
  buildConsumptionProfile,
  describeConsumptionProfile,
  getDefaultConsumptionTypeForBranch,
  normalizeConsumptionProfile,
} from '../../utils/materialConsumption';

const fmt = (value) => (
  parseNumericInput(value) > 0 ? formatNumberForInput(value, 4) : ''
);

const createInitialState = (material, branchId) => {
  const profile = normalizeConsumptionProfile(material);
  const config = profile.config;
  // Material novo: tipo pré-selecionado pelo ramo. Material antigo sem
  // perfil salvo entra como revestimento por área, sem perder os dados.
  const consumptionType = material?.consumptionProfile || material?.consumptionType
    ? profile.type
    : material
      ? CONSUMPTION_TYPES.AREA_COATING
      : getDefaultConsumptionTypeForBranch(branchId);

  return {
    name: material?.name ?? '',
    consumptionType,
    densityKgPerLiter: formatNumberForInput(config.densityKgPerLiter ?? material?.densityKgPerLiter ?? 1, 4),
    consumptionPerSquareMeter: fmt(config.consumptionPerSquareMeter ?? material?.consumptionPerSquareMeter),
    consumptionUnit: config.consumptionUnit || material?.consumptionUnit || CONSUMPTION_UNITS[0],
    coats: fmt(config.coats) || '1',
    wastePercent: fmt(config.wastePercent),
    pieceLengthM: fmt(config.pieceLengthM),
    pieceWidthM: fmt(config.pieceWidthM),
    consumptionPerServiceVolume: fmt(config.consumptionPerServiceVolume),
    volumePerBagM3: fmt(config.volumePerBagM3),
    densityKgPerM3: fmt(config.densityKgPerM3),
    yieldM2PerPackage: fmt(config.yieldM2PerPackage),
    packageLabel: config.packageLabel || 'rolo',
    metersPerServiceMeter: fmt(config.metersPerServiceMeter) || '1',
    barLengthM: fmt(config.barLengthM),
    purchaseUnit: config.purchaseUnit || material?.purchaseUnit || '',
    purchaseContentQuantity: fmt(config.purchaseContentQuantity),
    purchasePrice: fmt(material?.purchasePrice ?? material?.price),
    image: material?.image ?? null,
    technicalSheetFile: material?.technicalSheetFile ?? null,
    technicalSheetLink: material?.technicalSheetLink ?? '',
  };
};

const PURCHASE_UNIT_OPTIONS = {
  [CONSUMPTION_TYPES.AREA_COATING]: ['kg', 'L', 'lata', 'balde', 'UN'],
  [CONSUMPTION_TYPES.SHEET_PIECE]: ['placa', 'peça', 'caixa', 'UN'],
  [CONSUMPTION_TYPES.BULK]: ['m3', 'saco', 'tonelada'],
  [CONSUMPTION_TYPES.PACKAGE_YIELD]: ['rolo', 'caixa', 'lata', 'UN'],
  [CONSUMPTION_TYPES.LINEAR]: ['barra', 'm', 'rolo'],
};

const PURCHASE_UNIT_LABELS = { m3: 'm³', m: 'metro (m)' };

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
                {PURCHASE_UNIT_LABELS[unit] || getUnitShortLabel(unit)}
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

  const [form, setForm] = useState(() => createInitialState(material, company?.branch));
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setForm(createInitialState(material, company?.branch));
  }, [material, company?.branch]);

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
    const positive = (field, message) => {
      if (parseNumericInput(form[field]) <= 0) nextErrors[field] = message;
    };

    if (!form.name.trim()) nextErrors.name = 'O nome é obrigatório';
    // Peças de oficina não têm consumo técnico.
    if (!isWorkshop) {
      if (form.consumptionType === CONSUMPTION_TYPES.AREA_COATING) {
        positive('densityKgPerLiter', 'Informe uma densidade maior que zero');
        positive('consumptionPerSquareMeter', 'Informe um consumo maior que zero');
        if (!form.consumptionUnit) nextErrors.consumptionUnit = 'Selecione a unidade de consumo';
      }
      if (form.consumptionType === CONSUMPTION_TYPES.SHEET_PIECE) {
        positive('pieceLengthM', 'Informe o comprimento da peça');
        positive('pieceWidthM', 'Informe a largura da peça');
      }
      if (form.consumptionType === CONSUMPTION_TYPES.BULK) {
        positive('consumptionPerServiceVolume', 'Informe quantos m³ vão por m³ de serviço');
        if (form.purchaseUnit === 'saco') {
          positive('volumePerBagM3', 'Informe quantos m³ tem cada saco');
        }
        if (form.purchaseUnit === 'tonelada') {
          positive('densityKgPerM3', 'Informe a densidade em kg/m³');
        }
      }
      if (form.consumptionType === CONSUMPTION_TYPES.PACKAGE_YIELD) {
        positive('yieldM2PerPackage', 'Informe quantos m² rende cada embalagem');
      }
      if (form.consumptionType === CONSUMPTION_TYPES.LINEAR) {
        positive('metersPerServiceMeter', 'Informe os metros por metro de serviço');
        if (form.purchaseUnit === 'barra') {
          positive('barLengthM', 'Informe o tamanho da barra');
        }
      }
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSave = async () => {
    if (!validate()) return;

    setLoading(true);
    try {
      const config = {
        consumptionPerSquareMeter: parseNumericInput(form.consumptionPerSquareMeter),
        consumptionUnit: form.consumptionUnit,
        densityKgPerLiter: parseNumericInput(form.densityKgPerLiter) || 1,
        coats: parseNumericInput(form.coats) || 1,
        wastePercent: parseNumericInput(form.wastePercent),
        pieceLengthM: parseNumericInput(form.pieceLengthM),
        pieceWidthM: parseNumericInput(form.pieceWidthM),
        consumptionPerServiceVolume: parseNumericInput(form.consumptionPerServiceVolume),
        volumePerBagM3: parseNumericInput(form.volumePerBagM3),
        densityKgPerM3: parseNumericInput(form.densityKgPerM3),
        yieldM2PerPackage: parseNumericInput(form.yieldM2PerPackage),
        packageLabel: form.packageLabel || form.purchaseUnit || 'unidade',
        metersPerServiceMeter: parseNumericInput(form.metersPerServiceMeter) || 1,
        barLengthM: parseNumericInput(form.barLengthM),
        purchaseUnit: form.purchaseUnit || '',
        purchaseContentQuantity: parseNumericInput(form.purchaseContentQuantity),
      };
      const profile = isWorkshop
        ? null
        : buildConsumptionProfile(form.consumptionType, config);
      const pieceArea = config.pieceLengthM * config.pieceWidthM;
      // Campos antigos preenchidos a partir do perfil, para telas e
      // orçamentos que ainda leem consumo por m² continuarem certos.
      const legacyConsumption = {
        [CONSUMPTION_TYPES.AREA_COATING]: config.consumptionPerSquareMeter,
        [CONSUMPTION_TYPES.SHEET_PIECE]: pieceArea > 0 ? 1 / pieceArea : 0,
        [CONSUMPTION_TYPES.BULK]: config.consumptionPerServiceVolume,
        [CONSUMPTION_TYPES.PACKAGE_YIELD]: config.yieldM2PerPackage > 0 ? 1 / config.yieldM2PerPackage : 0,
        [CONSUMPTION_TYPES.LINEAR]: config.metersPerServiceMeter,
      }[form.consumptionType] ?? config.consumptionPerSquareMeter;
      const legacyUnit = {
        [CONSUMPTION_TYPES.AREA_COATING]: form.consumptionUnit,
        [CONSUMPTION_TYPES.SHEET_PIECE]: 'UN',
        [CONSUMPTION_TYPES.BULK]: 'm3',
        [CONSUMPTION_TYPES.PACKAGE_YIELD]: 'UN',
        [CONSUMPTION_TYPES.LINEAR]: 'metros lineares (m)',
      }[form.consumptionType] || form.consumptionUnit;

      const payload = {
        name: form.name.trim(),
        consumptionType: isWorkshop ? null : form.consumptionType,
        consumptionConfig: isWorkshop ? null : profile.config,
        consumptionProfile: profile,
        densityKgPerLiter: config.densityKgPerLiter,
        consumptionPerSquareMeter: isWorkshop
          ? parseNumericInput(form.consumptionPerSquareMeter) || 1
          : legacyConsumption,
        consumptionUnit: isWorkshop ? form.consumptionUnit : legacyUnit,
        image: form.image ?? null,
        technicalSheetFile: form.technicalSheetFile ?? null,
        technicalSheetLink: form.technicalSheetLink.trim(),
        purchaseType: config.purchaseContentQuantity > 0
          || [CONSUMPTION_TYPES.SHEET_PIECE, CONSUMPTION_TYPES.PACKAGE_YIELD].includes(form.consumptionType)
          ? 'package_unit'
          : 'direct_measure',
        purchaseUnitQuantity: config.purchaseContentQuantity || 1,
        purchaseUnit: form.purchaseUnit || legacyUnit,
        purchasePrice: parseNumericInput(form.purchasePrice),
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
      <KeyboardAwareScrollView
        contentContainerStyle={styles.scroll}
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

            {!isWorkshop && form.consumptionType === CONSUMPTION_TYPES.AREA_COATING ? (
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
              <Text style={styles.sectionTitle}>Como esse material é consumido?</Text>
            </View>

            {CONSUMPTION_TYPE_OPTIONS.map((option) => {
              const active = form.consumptionType === option.value;
              return (
                <TouchableOpacity
                  key={option.value}
                  style={[styles.typeCard, active && styles.typeCardActive]}
                  onPress={() => {
                    setField('consumptionType', option.value);
                    const units = PURCHASE_UNIT_OPTIONS[option.value] || [];
                    if (!units.includes(form.purchaseUnit)) {
                      setField('purchaseUnit', units[0] || '');
                    }
                  }}
                  activeOpacity={0.75}
                >
                  <Ionicons
                    name={option.icon}
                    size={22}
                    color={active ? colors.secondary : colors.textSecondary}
                  />
                  <View style={styles.typeCardText}>
                    <Text style={[styles.typeCardTitle, active && styles.typeCardTitleActive]}>
                      {option.label}
                    </Text>
                    <Text style={styles.typeCardHint}>{option.hint}</Text>
                  </View>
                  {active ? (
                    <Ionicons name="checkmark-circle" size={22} color={colors.secondary} />
                  ) : null}
                </TouchableOpacity>
              );
            })}

            {form.consumptionType === CONSUMPTION_TYPES.AREA_COATING ? (
              <>
                <Input
                  label="Consumo por m²"
                  value={form.consumptionPerSquareMeter}
                  onChangeText={(value) => setField('consumptionPerSquareMeter', value)}
                  placeholder="Ex: 300"
                  keyboardType="decimal-pad"
                  required
                  error={errors.consumptionPerSquareMeter}
                />
                <UnitSelector
                  label="Unidade de consumo"
                  value={form.consumptionUnit}
                  options={CONSUMPTION_UNITS.slice(0, 3)}
                  onSelect={(value) => setField('consumptionUnit', value)}
                  error={errors.consumptionUnit}
                />
                <Input
                  label="Número de demãos"
                  value={form.coats}
                  onChangeText={(value) => setField('coats', value)}
                  placeholder="Ex: 2"
                  keyboardType="decimal-pad"
                />
              </>
            ) : null}

            {form.consumptionType === CONSUMPTION_TYPES.SHEET_PIECE ? (
              <>
                <Input
                  label="Comprimento da peça (m)"
                  value={form.pieceLengthM}
                  onChangeText={(value) => setField('pieceLengthM', value)}
                  placeholder="Ex: 2,50"
                  keyboardType="decimal-pad"
                  required
                  error={errors.pieceLengthM}
                />
                <Input
                  label="Largura da peça (m)"
                  value={form.pieceWidthM}
                  onChangeText={(value) => setField('pieceWidthM', value)}
                  placeholder="Ex: 1,20"
                  keyboardType="decimal-pad"
                  required
                  error={errors.pieceWidthM}
                />
                {parseNumericInput(form.pieceLengthM) > 0 && parseNumericInput(form.pieceWidthM) > 0 ? (
                  <Text style={styles.helperText}>
                    {`Cada peça cobre ${(parseNumericInput(form.pieceLengthM) * parseNumericInput(form.pieceWidthM)).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} m².`}
                  </Text>
                ) : null}
              </>
            ) : null}

            {form.consumptionType === CONSUMPTION_TYPES.BULK ? (
              <>
                <Input
                  label="Consumo (m³ por m³ de serviço)"
                  value={form.consumptionPerServiceVolume}
                  onChangeText={(value) => setField('consumptionPerServiceVolume', value)}
                  placeholder="Ex: 0,8 para areia no concreto"
                  keyboardType="decimal-pad"
                  required
                  error={errors.consumptionPerServiceVolume}
                />
                {form.purchaseUnit === 'saco' ? (
                  <Input
                    label="Volume de cada saco (m³)"
                    value={form.volumePerBagM3}
                    onChangeText={(value) => setField('volumePerBagM3', value)}
                    placeholder="Ex: 0,05"
                    keyboardType="decimal-pad"
                    required
                    error={errors.volumePerBagM3}
                  />
                ) : null}
                {form.purchaseUnit === 'tonelada' ? (
                  <Input
                    label="Densidade do material (kg/m³)"
                    value={form.densityKgPerM3}
                    onChangeText={(value) => setField('densityKgPerM3', value)}
                    placeholder="Ex: 1500"
                    keyboardType="decimal-pad"
                    required
                    error={errors.densityKgPerM3}
                  />
                ) : null}
              </>
            ) : null}

            {form.consumptionType === CONSUMPTION_TYPES.PACKAGE_YIELD ? (
              <Input
                label="Rendimento por embalagem (m²)"
                value={form.yieldM2PerPackage}
                onChangeText={(value) => setField('yieldM2PerPackage', value)}
                placeholder="Ex: 10"
                keyboardType="decimal-pad"
                required
                error={errors.yieldM2PerPackage}
              />
            ) : null}

            {form.consumptionType === CONSUMPTION_TYPES.LINEAR ? (
              <>
                <Input
                  label="Metros por metro de serviço"
                  value={form.metersPerServiceMeter}
                  onChangeText={(value) => setField('metersPerServiceMeter', value)}
                  placeholder="Ex: 1"
                  keyboardType="decimal-pad"
                  required
                  error={errors.metersPerServiceMeter}
                />
                {form.purchaseUnit === 'barra' ? (
                  <Input
                    label="Tamanho da barra (m)"
                    value={form.barLengthM}
                    onChangeText={(value) => setField('barLengthM', value)}
                    placeholder="Ex: 3"
                    keyboardType="decimal-pad"
                    required
                    error={errors.barLengthM}
                  />
                ) : null}
              </>
            ) : null}

            <Input
              label="Perda (%)"
              value={form.wastePercent}
              onChangeText={(value) => setField('wastePercent', value)}
              placeholder="Ex: 10"
              keyboardType="decimal-pad"
            />

            <UnitSelector
              label="Unidade de compra"
              value={form.purchaseUnit}
              options={PURCHASE_UNIT_OPTIONS[form.consumptionType] || []}
              onSelect={(value) => {
                setField('purchaseUnit', value);
                if (form.consumptionType === CONSUMPTION_TYPES.PACKAGE_YIELD) {
                  setField('packageLabel', value);
                }
              }}
            />

            {form.consumptionType === CONSUMPTION_TYPES.AREA_COATING
              && ['lata', 'balde', 'UN'].includes(form.purchaseUnit) ? (
              <Input
                label={`Conteúdo de cada ${form.purchaseUnit}`}
                value={form.purchaseContentQuantity}
                onChangeText={(value) => setField('purchaseContentQuantity', value)}
                placeholder="Ex: 5000"
                keyboardType="decimal-pad"
              />
              ) : null}

            <Input
              label="Preço de compra (opcional)"
              value={form.purchasePrice}
              onChangeText={(value) => setField('purchasePrice', value)}
              placeholder="Ex: 25,00"
              keyboardType="decimal-pad"
            />

            <Text style={styles.helperText}>
              {describeConsumptionProfile({
                consumptionType: form.consumptionType,
                consumptionConfig: {
                  consumptionPerSquareMeter: parseNumericInput(form.consumptionPerSquareMeter),
                  consumptionUnit: form.consumptionUnit,
                  coats: parseNumericInput(form.coats),
                  wastePercent: parseNumericInput(form.wastePercent),
                  pieceLengthM: parseNumericInput(form.pieceLengthM),
                  pieceWidthM: parseNumericInput(form.pieceWidthM),
                  consumptionPerServiceVolume: parseNumericInput(form.consumptionPerServiceVolume),
                  yieldM2PerPackage: parseNumericInput(form.yieldM2PerPackage),
                  packageLabel: form.packageLabel,
                  metersPerServiceMeter: parseNumericInput(form.metersPerServiceMeter),
                  barLengthM: parseNumericInput(form.barLengthM),
                },
              })}
              {' — ao adicionar na obra, a tela se adapta a esse tipo.'}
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
      </KeyboardAwareScrollView>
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
    minHeight: 48,
    justifyContent: 'center',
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
  typeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 60,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.background,
    marginBottom: 10,
  },
  typeCardActive: {
    borderColor: colors.secondary,
    backgroundColor: colors.secondary + '14',
  },
  typeCardText: { flex: 1 },
  typeCardTitle: { fontSize: 14, fontWeight: '700', color: colors.text },
  typeCardTitleActive: { color: colors.secondary },
  typeCardHint: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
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
