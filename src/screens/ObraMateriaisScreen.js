import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  TouchableOpacity,
  Modal,
  Alert,
  Share,
  Image,
  TextInput,
  Linking,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useObras } from '../context/ObraContext';
import { useMaterials } from '../context/MaterialContext';
import Button from '../components/Button';
import KeyboardAwareScrollView from '../components/KeyboardAwareScrollView';
import { colors } from '../styles/globalStyles';
import {
  buildPurchaseMetricsInputForCalculation,
  calculateMaterialQuantity,
  calculatePurchaseMetrics,
  canConvertMeasurementUnits,
  canConvertQuantityUnit,
  CONSUMPTION_UNITS,
  convertLitersToKg,
  convertMeasurement,
  convertQuantityFromBase,
  convertQuantityToBase,
  formatNumber,
  formatNumberForInput,
  formatPurchasePackageContent,
  formatPurchasePackageDetails,
  formatPurchaseUnitSummary,
  getDensityKgPerLiter,
  getPurchaseTypeLabel,
  getQuantityDisplayUnits,
  getUnitShortLabel,
  hasValidDensity,
  isCountUnit,
  isDirectPurchaseType,
  isLiterUnit,
  isUnPurchaseUnit,
  LINEAR_METER_UNIT,
  PACKAGE_PURCHASE_TYPE,
  parseNumericInput,
  PURCHASE_TYPE_OPTIONS,
  PURCHASE_UNITS,
  resolveQuantityDisplayUnit,
} from '../utils/materials';
import { openPdfExternally } from '../utils/openPdfExternally';
import {
  CONSUMPTION_TYPES,
  calculateConsumption,
  describeConsumptionProfile,
  getConsumptionTypeLabel,
  normalizeConsumptionProfile,
} from '../utils/materialConsumption';

const formatEur = (value) => {
  const number = parseFloat(value) || 0;
  const formatted = number.toFixed(2)
    .replace('.', ',')
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `EUR ${formatted}`;
};

const normalizeLinkUrl = (value) => {
  const trimmed = (value ?? '').trim();
  if (!trimmed) return '';

  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }

  return `https://${trimmed}`;
};

const DEFAULT_PACKAGE_PURCHASE_UNIT = 'UN';
const KG_UNIT = CONSUMPTION_UNITS[1];

const AREA_UNITS = [
  { value: 'm2', label: 'M²' },
  { value: 'm3', label: 'M³' },
];

const getAreaUnitLabel = (unit) => unit === 'm3' ? 'm³' : 'm²';

const getMaterialDensity = (material) => getDensityKgPerLiter(material?.densityKgPerLiter);

const APPLICATION_AREA_UNITS = [
  ...AREA_UNITS,
  { value: 'ml', label: 'Metro linear' },
];

const getApplicationAreaUnitLabel = (unit) => (
  unit === 'ml' ? 'metro linear' : getAreaUnitLabel(unit)
);

const getInitialDensityInput = (material) => {
  const density = getDensityKgPerLiter(material?.densityKgPerLiter, 1);
  return formatNumberForInput(density, 4);
};

const getEquivalentKg = (quantity, densityKgPerLiter) =>
  convertLitersToKg(quantity, densityKgPerLiter);

const isUnitPackagePurchase = (purchaseType, purchaseUnit) => (
  purchaseType === PACKAGE_PURCHASE_TYPE && isUnPurchaseUnit(purchaseUnit)
);

const getMaterialApplicationArea = (material, fallbackAreaM2 = 0) => {
  const applicationArea = parseNumericInput(material?.applicationAreaM2);
  if (applicationArea > 0) return applicationArea;

  const calculatedArea = parseNumericInput(material?.calculatedAreaM2);
  if (calculatedArea > 0) return calculatedArea;

  return parseNumericInput(fallbackAreaM2);
};

const getInitialKgPerUnitInput = (material, purchaseUnit, consumptionUnit) => {
  if (!isUnPurchaseUnit(purchaseUnit)) return '';

  const explicitKg = parseNumericInput(material?.purchaseUnitKgQuantity);
  if (explicitKg > 0) {
    return formatNumberForInput(explicitKg, 4);
  }

  const legacyQuantity = parseNumericInput(material?.purchaseUnitQuantity);
  if (
    legacyQuantity > 0 &&
    canConvertMeasurementUnits(consumptionUnit, KG_UNIT)
  ) {
    return formatNumberForInput(
      convertMeasurement(legacyQuantity, consumptionUnit, KG_UNIT),
      4
    );
  }

  return '';
};

const getInitialLinearMeterPerUnitInput = (material, purchaseUnit, consumptionUnit) => {
  if (!isUnPurchaseUnit(purchaseUnit)) return '';

  const explicitMeters = parseNumericInput(material?.purchaseUnitLinearMeterQuantity);
  if (explicitMeters > 0) {
    return formatNumberForInput(explicitMeters, 4);
  }

  const legacyQuantity = parseNumericInput(material?.purchaseUnitQuantity);
  if (
    legacyQuantity > 0 &&
    canConvertMeasurementUnits(consumptionUnit, LINEAR_METER_UNIT)
  ) {
    return formatNumberForInput(
      convertMeasurement(legacyQuantity, consumptionUnit, LINEAR_METER_UNIT),
      4
    );
  }

  return '';
};

const usesLinearMeterPerUnit = (consumptionUnit) => {
  const effectiveConsumptionUnit = isLiterUnit(consumptionUnit) ? KG_UNIT : consumptionUnit;
  return canConvertMeasurementUnits(effectiveConsumptionUnit, LINEAR_METER_UNIT);
};

const isDirectMaterial = (material) => isDirectPurchaseType(material?.purchaseType);

const hasPurchaseConfiguration = (material) => {
  if (!material?.purchaseType || !material?.purchaseUnit) {
    return false;
  }

  if (isLiterUnit(material.consumptionUnit) && !hasValidDensity(material.densityKgPerLiter)) {
    return false;
  }

  if (parseNumericInput(material.purchasePrice) <= 0) {
    return false;
  }

  if (
    material.purchaseType === PACKAGE_PURCHASE_TYPE &&
    isUnitPackagePurchase(material.purchaseType, material.purchaseUnit) &&
    (
      usesLinearMeterPerUnit(material.consumptionUnit)
        ? parseNumericInput(material.purchaseUnitLinearMeterQuantity) <= 0
        : parseNumericInput(material.purchaseUnitKgQuantity) <= 0
    )
  ) {
    return false;
  }

  if (
    material.purchaseType === PACKAGE_PURCHASE_TYPE &&
    !isUnitPackagePurchase(material.purchaseType, material.purchaseUnit) &&
    parseNumericInput(material.purchaseUnitQuantity) <= 0
  ) {
    return false;
  }

  return true;
};

const normalizeOption = (option) =>
  typeof option === 'string'
    ? { value: option, label: option }
    : option;

const getSelectableUnits = (currentUnit, options) => {
  if (!currentUnit || options.includes(currentUnit)) {
    return options;
  }

  return [...options, currentUnit];
};

const getInitialPurchaseUnit = (purchaseType, currentUnit, fallbackMeasurementUnit) => {
  if (!purchaseType) return '';

  if (isDirectPurchaseType(purchaseType)) {
    if (currentUnit && !isCountUnit(currentUnit)) {
      return currentUnit;
    }

    return fallbackMeasurementUnit || CONSUMPTION_UNITS[1];
  }

  return currentUnit || DEFAULT_PACKAGE_PURCHASE_UNIT;
};

const getPriceLabel = (material) => (
  !material?.purchaseType || !material?.purchaseUnit || parseNumericInput(material.purchasePrice) <= 0
    ? 'Preco por definir'
    : isDirectMaterial(material)
      ? `${formatEur(material.purchasePrice)}/${getUnitShortLabel(material.purchaseUnit)}`
      : `${formatEur(material.purchasePrice)}/un`
);

const normalizeSearchText = (value) =>
  String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

const compareMaterialNames = (a, b) =>
  String(a?.name ?? '').localeCompare(String(b?.name ?? ''), 'pt-PT', {
    numeric: true,
    sensitivity: 'base',
  });

const hasMaterialImage = (material) =>
  typeof material?.image === 'string' && /^(https?:|file:|content:)/i.test(material.image);

const getBuySummary = (material) => (
  !hasPurchaseConfiguration(material) || isDirectMaterial(material)
    ? null
    : formatPurchaseUnitSummary(
      material.purchaseUnitsNeeded,
      material.purchaseUnitQuantity,
      material.purchaseUnit,
      material.consumptionUnit,
      material.purchaseUnitKgQuantity,
      material.purchaseUnitLinearMeterQuantity
    )
);

const getPurchaseDetailLine = (material) => {
  if (!material?.purchaseType) {
    return 'Tipo de compra definido na obra';
  }

  if (!material?.purchaseUnit) {
    return 'Unidade de compra/preco por definir';
  }

  if (isDirectMaterial(material)) {
    return `Preco direto: ${getPriceLabel(material)}`;
  }

  const purchaseDetails = (
    isUnitPackagePurchase(material.purchaseType, material.purchaseUnit) &&
    (
      usesLinearMeterPerUnit(material.consumptionUnit)
        ? parseNumericInput(material.purchaseUnitLinearMeterQuantity) <= 0
        : parseNumericInput(material.purchaseUnitKgQuantity) <= 0
    )
  )
    ? `${usesLinearMeterPerUnit(material.consumptionUnit) ? 'Metros lineares' : 'Kg'} por unidade por definir`
    : isCountUnit(material.purchaseUnit) && !material.consumptionUnit
      ? 'Conteudo tecnico definido na obra'
    : formatPurchasePackageDetails(
      material.purchaseUnitQuantity,
      material.purchaseUnit,
      material.consumptionUnit,
      material.purchaseUnitKgQuantity,
      material.purchaseUnitLinearMeterQuantity
    );

  return `Compra: ${purchaseDetails} · ${getPriceLabel(material)}`;
};

function ChoiceSelector({ label, value, options, onSelect, error = null }) {
  return (
    <View style={styles.consumptionFieldWrap}>
      <Text style={styles.quantityFieldLabel}>
        {label}
        <Text style={styles.required}> *</Text>
      </Text>
      <View style={styles.choiceRow}>
        {options.map((option) => {
          const normalized = normalizeOption(option);
          const active = value === normalized.value;

          return (
            <TouchableOpacity
              key={normalized.value}
              style={[styles.choiceBtn, active && styles.choiceBtnActive]}
              onPress={() => onSelect(normalized.value)}
              activeOpacity={0.7}
            >
              <Text style={[styles.choiceBtnText, active && styles.choiceBtnTextActive]}>
                {normalized.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
      {error ? <Text style={styles.fieldError}>{error}</Text> : null}
    </View>
  );
}

function SectionGroupHeader({ iconName, title, subtitle, tone = 'info' }) {
  const color = tone === 'cost' ? colors.success : colors.secondary;

  return (
    <View style={styles.sectionGroupHeader}>
      <View style={[styles.sectionGroupIcon, { backgroundColor: `${color}18` }]}>
        <Ionicons name={iconName} size={18} color={color} />
      </View>
      <View style={styles.sectionGroupText}>
        <Text style={styles.sectionGroupTitle}>{title}</Text>
        <Text style={styles.sectionGroupSubtitle}>{subtitle}</Text>
      </View>
    </View>
  );
}

function QuantityField({
  label,
  value,
  onChangeText,
  unitLabel,
  canConvert,
  onPressConvert,
  placeholder,
  popupKeyboard = false,
}) {
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const addKey = (key) => {
    if (key === 'backspace') {
      onChangeText(String(value || '').slice(0, -1));
      return;
    }
    if (key === 'clear') {
      onChangeText('');
      return;
    }
    if ((key === ',' || key === '.') && /[,.]/.test(String(value || ''))) return;
    onChangeText(`${value || ''}${key}`);
  };
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', 'backspace'];

  return (
    <View style={styles.quantityFieldWrap}>
      <Text style={styles.quantityFieldLabel}>
        {label}
        <Text style={styles.required}> *</Text>
      </Text>

      <View style={styles.quantityField}>
        {popupKeyboard ? (
          <TouchableOpacity
            style={styles.quantityInputTouch}
            onPress={() => setKeyboardVisible(true)}
            activeOpacity={0.75}
          >
            <Text style={[styles.quantityInputText, !value && styles.quantityPlaceholder]}>
              {value || placeholder}
            </Text>
          </TouchableOpacity>
        ) : (
          <TextInput
            style={styles.quantityInput}
            value={value}
            onChangeText={onChangeText}
            placeholder={placeholder}
            placeholderTextColor={colors.textSecondary}
            keyboardType="decimal-pad"
          />
        )}

        <View style={styles.quantityDivider} />

        {canConvert ? (
          <TouchableOpacity
            style={styles.quantityUnitButton}
            onPress={onPressConvert}
            activeOpacity={0.7}
          >
            <Text style={styles.quantityUnitButtonText}>{unitLabel}</Text>
            <Ionicons name="chevron-down" size={16} color={colors.textSecondary} />
          </TouchableOpacity>
        ) : (
          <View style={styles.quantityUnitStatic}>
            <Text style={styles.quantityUnitStaticText}>{unitLabel}</Text>
          </View>
        )}
      </View>
      <Modal
        visible={keyboardVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setKeyboardVisible(false)}
      >
        <TouchableOpacity
          style={styles.numericOverlay}
          activeOpacity={1}
          onPress={() => setKeyboardVisible(false)}
        >
          <TouchableOpacity style={styles.numericPad} activeOpacity={1}>
            <View style={styles.numericHeader}>
              <Text style={styles.numericTitle}>{label}</Text>
              <TouchableOpacity onPress={() => setKeyboardVisible(false)}>
                <Ionicons name="close" size={22} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
            <Text style={styles.numericValue}>{value || placeholder || '0'}</Text>
            <View style={styles.numericGrid}>
              {keys.map((key) => (
                <TouchableOpacity
                  key={key}
                  style={styles.numericKey}
                  onPress={() => addKey(key)}
                  activeOpacity={0.72}
                >
                  {key === 'backspace' ? (
                    <Ionicons name="backspace-outline" size={20} color={colors.text} />
                  ) : (
                    <Text style={styles.numericKeyText}>{key}</Text>
                  )}
                </TouchableOpacity>
              ))}
            </View>
            <View style={styles.numericActions}>
              <TouchableOpacity style={styles.numericClearBtn} onPress={() => addKey('clear')}>
                <Text style={styles.numericClearText}>Limpar</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.numericDoneBtn} onPress={() => setKeyboardVisible(false)}>
                <Text style={styles.numericDoneText}>Concluir</Text>
              </TouchableOpacity>
            </View>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

function UnitSelectorModal({
  visible,
  options,
  selectedUnit,
  onSelect,
  onClose,
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={onClose}>
        <View style={styles.unitSheet}>
          <Text style={styles.unitSheetTitle}>Converter unidade</Text>
          <Text style={styles.unitSheetSubtitle}>
            O valor base continua guardado para os calculos internos.
          </Text>

          {options.map((unit) => {
            const isSelected = unit === selectedUnit;

            return (
              <TouchableOpacity
                key={unit}
                style={[styles.unitOption, isSelected && styles.unitOptionSelected]}
                onPress={() => onSelect(unit)}
              >
                <Text style={[styles.unitOptionText, isSelected && styles.unitOptionTextSelected]}>
                  {unit}
                </Text>
                {isSelected ? (
                  <Ionicons name="checkmark-circle" size={18} color={colors.secondary} />
                ) : (
                  <Ionicons name="chevron-forward" size={16} color={colors.border} />
                )}
              </TouchableOpacity>
            );
          })}
        </View>
      </TouchableOpacity>
    </Modal>
  );
}

function DensityPromptModal({
  visible,
  value,
  error,
  onChangeText,
  onCancel,
  onConfirm,
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <KeyboardAvoidingView
        style={styles.centerOverlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.densitySheet}>
          <Text style={styles.densityTitle}>Densidade do material</Text>
          <Text style={styles.densitySubtitle}>
            Informe a densidade para converter Litros em kg nos calculos.
          </Text>

          <View style={styles.densityInputRow}>
            <TextInput
              style={styles.densityInput}
              value={value}
              onChangeText={onChangeText}
              placeholder="Ex: 1,1"
              placeholderTextColor={colors.textSecondary}
              keyboardType="decimal-pad"
              autoFocus
            />
            <View style={styles.quantityDivider} />
            <Text style={styles.densityUnit}>kg/L</Text>
          </View>

          {error ? <Text style={styles.fieldError}>{error}</Text> : null}

          <View style={styles.densityActions}>
            <TouchableOpacity style={styles.densityCancelButton} onPress={onCancel}>
              <Text style={styles.densityCancelText}>Cancelar</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.densityConfirmButton} onPress={onConfirm}>
              <Text style={styles.densityConfirmText}>Continuar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}


// Formulário adaptado ao tipo de consumo salvo no cadastro do material.
// O usuário informa só a medida do serviço; a conta aparece explicada.
function TypedConsumptionForm({ material, serviceInput, onChangeInput, price, onChangePrice }) {
  const profile = normalizeConsumptionProfile(material);
  const { type } = profile;
  const result = calculateConsumption({
    material,
    input: {
      areaM2: parseNumericInput(serviceInput.areaM2),
      serviceVolumeM3: parseNumericInput(serviceInput.serviceVolumeM3),
      thicknessCm: parseNumericInput(serviceInput.thicknessCm),
      serviceLengthM: parseNumericInput(serviceInput.serviceLengthM),
    },
    purchasePrice: parseNumericInput(price),
  });
  const set = (field) => (value) => onChangeInput({ ...serviceInput, [field]: value });
  const bulkByThickness = serviceInput.bulkMode === 'thickness';

  return (
    <>
      <SectionGroupHeader
        iconName="calculator-outline"
        title={getConsumptionTypeLabel(type)}
        subtitle={describeConsumptionProfile(material)}
      />
      <View style={styles.sectionCard}>
        {[CONSUMPTION_TYPES.AREA_COATING, CONSUMPTION_TYPES.SHEET_PIECE, CONSUMPTION_TYPES.PACKAGE_YIELD].includes(type) ? (
          <QuantityField
            label="Área do serviço"
            value={serviceInput.areaM2}
            onChangeText={set('areaM2')}
            unitLabel="m²"
            canConvert={false}
            placeholder="Ex: 30"
            popupKeyboard
          />
        ) : null}

        {type === CONSUMPTION_TYPES.BULK ? (
          <>
            <ChoiceSelector
              label="Como informar o serviço?"
              value={bulkByThickness ? 'thickness' : 'volume'}
              options={[
                { value: 'volume', label: 'Volume (m³)' },
                { value: 'thickness', label: 'Área + espessura' },
              ]}
              onSelect={(value) => onChangeInput({ ...serviceInput, bulkMode: value })}
            />
            {bulkByThickness ? (
              <>
                <QuantityField
                  label="Área do serviço"
                  value={serviceInput.areaM2}
                  onChangeText={set('areaM2')}
                  unitLabel="m²"
                  canConvert={false}
                  placeholder="Ex: 20"
                  popupKeyboard
                />
                <QuantityField
                  label="Espessura da camada"
                  value={serviceInput.thicknessCm}
                  onChangeText={set('thicknessCm')}
                  unitLabel="cm"
                  canConvert={false}
                  placeholder="Ex: 10"
                  popupKeyboard
                />
              </>
            ) : (
              <QuantityField
                label="Volume do serviço"
                value={serviceInput.serviceVolumeM3}
                onChangeText={set('serviceVolumeM3')}
                unitLabel="m³"
                canConvert={false}
                placeholder="Ex: 2"
                popupKeyboard
              />
            )}
          </>
        ) : null}

        {type === CONSUMPTION_TYPES.LINEAR ? (
          <QuantityField
            label="Comprimento do serviço"
            value={serviceInput.serviceLengthM}
            onChangeText={set('serviceLengthM')}
            unitLabel="m"
            canConvert={false}
            placeholder="Ex: 20"
            popupKeyboard
          />
        ) : null}

        <QuantityField
          label={`Preço por ${result.purchaseUnitLabel}`}
          value={price}
          onChangeText={onChangePrice}
          unitLabel="EUR"
          canConvert={false}
          placeholder="Ex: 25,00"
        />

        <Text style={styles.calculationHint}>{result.explanation}</Text>
        <Text style={styles.secondaryLineStrong}>
          {`Comprar: ${formatNumber(result.purchaseQuantity, result.countablePurchase ? 0 : 3)} ${result.purchaseUnitLabel} · Custo total: ${formatEur(result.totalCost)}`}
        </Text>
      </View>
    </>
  );
}

const buildTypedObraItem = (material, serviceInput, price) => {
  const input = {
    areaM2: parseNumericInput(serviceInput.areaM2),
    serviceVolumeM3: serviceInput.bulkMode === 'thickness'
      ? 0
      : parseNumericInput(serviceInput.serviceVolumeM3),
    thicknessCm: parseNumericInput(serviceInput.thicknessCm),
    serviceLengthM: parseNumericInput(serviceInput.serviceLengthM),
  };
  const result = calculateConsumption({
    material,
    input,
    purchasePrice: parseNumericInput(price),
  });
  const profile = normalizeConsumptionProfile(material);
  const areaUnit = result.type === CONSUMPTION_TYPES.BULK
    ? 'm3'
    : result.type === CONSUMPTION_TYPES.LINEAR
      ? 'ml'
      : 'm2';

  return {
    result,
    fields: {
      consumptionProfile: profile,
      consumptionType: profile.type,
      consumptionConfig: profile.config,
      serviceInput: input,
      calculationExplanation: result.explanation,
      purchaseUnitLabel: result.purchaseUnitLabel,
      requiredUnitLabel: result.requiredUnitLabel,
      applicationAreaM2: result.serviceQuantity,
      applicationAreaUnit: areaUnit,
      consumptionPerSquareMeter: parseNumericInput(material.consumptionPerSquareMeter),
      consumptionUnit: material.consumptionUnit,
      densityKgPerLiter: parseNumericInput(material.densityKgPerLiter) || 1,
      purchaseType: result.countablePurchase ? PACKAGE_PURCHASE_TYPE : 'direct_measure',
      purchaseUnitQuantity: profile.config.purchaseContentQuantity || 1,
      purchaseUnitKgQuantity: null,
      purchaseUnitLinearMeterQuantity: null,
      purchaseUnit: result.countablePurchase ? 'UN' : material.consumptionUnit,
      purchasePrice: parseNumericInput(price),
      requiredQuantity: result.requiredQuantity,
      quantityDisplayUnit: material.consumptionUnit,
    },
  };
};

const getDisplayData = (material) => {
  if (material?.consumptionProfile) {
    return {
      displayUnit: material.purchaseUnitLabel || 'UN',
      displayUnitShort: material.purchaseUnitLabel || 'UN',
      displayQuantity: parseNumericInput(
        material.purchaseUnitsNeeded ?? material.requiredQuantityInPurchaseUnit
      ),
    };
  }

  if (!isDirectMaterial(material)) {
    return {
      displayUnit: 'UN',
      displayUnitShort: 'UN',
      displayQuantity: parseNumericInput(material.purchaseUnitsNeeded),
    };
  }

  const displayUnit = resolveQuantityDisplayUnit(
    material.consumptionUnit,
    material.purchaseUnit,
    material.quantityDisplayUnit
  );
  const requiredQuantity = parseNumericInput(material.requiredQuantity);

  return {
    displayUnit,
    displayUnitShort: getUnitShortLabel(displayUnit),
    displayQuantity: convertQuantityFromBase(
      requiredQuantity,
      material.consumptionUnit,
      displayUnit
    ),
  };
};

const buildLiveMetrics = (material, totalAreaM2, requiredQuantityOverride) => {
  const requiredQuantity = requiredQuantityOverride === null
    ? calculateMaterialQuantity(totalAreaM2, material.consumptionPerSquareMeter)
    : parseNumericInput(requiredQuantityOverride);
  const densityKgPerLiter = getMaterialDensity(material);

  const purchaseMetrics = calculatePurchaseMetrics(buildPurchaseMetricsInputForCalculation({
    totalAreaM2,
    consumptionPerSquareMeter: material.consumptionPerSquareMeter,
    consumptionUnit: material.consumptionUnit,
    densityKgPerLiter,
    purchaseType: material.purchaseType,
    purchaseUnitQuantity: material.purchaseUnitQuantity,
    purchaseUnitKgQuantity: material.purchaseUnitKgQuantity,
    purchaseUnitLinearMeterQuantity: material.purchaseUnitLinearMeterQuantity,
    purchaseUnit: material.purchaseUnit,
    purchasePrice: material.purchasePrice,
    requiredQuantityOverride: requiredQuantity,
  }));

  return {
    ...purchaseMetrics,
    requiredQuantity,
    requiredQuantityInKg: isLiterUnit(material.consumptionUnit)
      ? getEquivalentKg(requiredQuantity, densityKgPerLiter)
      : null,
    consumptionPerSquareMeterInKg: isLiterUnit(material.consumptionUnit)
      ? getEquivalentKg(material.consumptionPerSquareMeter, densityKgPerLiter)
      : null,
  };
};

export default function ObraMateriaisScreen({ route, navigation }) {
  const { obraId } = route.params;
  const {
    getObra,
    addMaterialToObra,
    updateMaterialInObra,
    removeMaterialFromObra,
  } = useObras();
  const { materials: catalog } = useMaterials();

  const [menuMaterial, setMenuMaterial] = useState(null);
  const [pickModal, setPickModal] = useState(false);
  const [catalogSearch, setCatalogSearch] = useState('');
  const [pickedItem, setPickedItem] = useState(null);
  const [pickedQty, setPickedQty] = useState('');
  const [pickedRequiredQuantity, setPickedRequiredQuantity] = useState(0);
  const [pickedConsumption, setPickedConsumption] = useState('');
  const [pickedConsumptionUnit, setPickedConsumptionUnit] = useState(CONSUMPTION_UNITS[0]);
  const [pickedApplicationArea, setPickedApplicationArea] = useState('');
  const [pickedAreaUnit, setPickedAreaUnit] = useState('m2');
  const [pickedPurchaseType, setPickedPurchaseType] = useState('');
  const [pickedPurchaseUnitQuantity, setPickedPurchaseUnitQuantity] = useState('1');
  const [pickedPurchaseUnitKgQuantity, setPickedPurchaseUnitKgQuantity] = useState('');
  const [pickedPurchaseUnitLinearMeterQuantity, setPickedPurchaseUnitLinearMeterQuantity] = useState('');
  const [pickedPurchaseUnit, setPickedPurchaseUnit] = useState('');
  const [pickedPurchasePrice, setPickedPurchasePrice] = useState('');
  const [pickedDisplayUnit, setPickedDisplayUnit] = useState('');
  const [pickedDensityKgPerLiter, setPickedDensityKgPerLiter] = useState('');
  const [pickedServiceInput, setPickedServiceInput] = useState({});
  const [editServiceInput, setEditServiceInput] = useState({});
  const [editModal, setEditModal] = useState(null);
  const [editQty, setEditQty] = useState('');
  const [editRequiredQuantity, setEditRequiredQuantity] = useState(0);
  const [editConsumption, setEditConsumption] = useState('');
  const [editConsumptionUnit, setEditConsumptionUnit] = useState(CONSUMPTION_UNITS[0]);
  const [editApplicationArea, setEditApplicationArea] = useState('');
  const [editAreaUnit, setEditAreaUnit] = useState('m2');
  const [editPurchaseType, setEditPurchaseType] = useState('');
  const [editPurchaseUnitQuantity, setEditPurchaseUnitQuantity] = useState('1');
  const [editPurchaseUnitKgQuantity, setEditPurchaseUnitKgQuantity] = useState('');
  const [editPurchaseUnitLinearMeterQuantity, setEditPurchaseUnitLinearMeterQuantity] = useState('');
  const [editPurchaseUnit, setEditPurchaseUnit] = useState('');
  const [editPurchasePrice, setEditPurchasePrice] = useState('');
  const [editDisplayUnit, setEditDisplayUnit] = useState('');
  const [editDensityKgPerLiter, setEditDensityKgPerLiter] = useState('');
  const [unitSelectorTarget, setUnitSelectorTarget] = useState(null);
  const [densityPromptTarget, setDensityPromptTarget] = useState(null);
  const [densityDraft, setDensityDraft] = useState('');
  const [densityError, setDensityError] = useState('');
  const [loading, setLoading] = useState(false);

  const obra = getObra(obraId);
  const obraMaterials = obra?.materials ?? [];
  const obraArea = parseNumericInput(obra?.totalAreaM2);
  const visibleCatalog = useMemo(() => {
    const query = normalizeSearchText(catalogSearch);
    return [...(catalog ?? [])]
      .sort(compareMaterialNames)
      .filter((material) => {
        if (!query) return true;
        return normalizeSearchText(material?.name).includes(query);
      });
  }, [catalog, catalogSearch]);

  useEffect(() => {
    const total = obraMaterials.reduce(
      (sum, material) => sum + parseNumericInput(material.totalCost),
      0
    );

    navigation.setOptions({
      headerRight: () => (
        <Text style={{ color: '#fff', fontWeight: '700', fontSize: 15, marginRight: 4 }}>
          {formatEur(total)}
        </Text>
      ),
    });
  }, [navigation, obraMaterials]);

  const unitSelectorOptions = useMemo(() => {
    if (unitSelectorTarget === 'pick' && pickedItem) {
      return getQuantityDisplayUnits(pickedConsumptionUnit, pickedPurchaseUnit);
    }

    if (unitSelectorTarget === 'edit' && editModal) {
      return getQuantityDisplayUnits(editConsumptionUnit, editPurchaseUnit);
    }

    return [];
  }, [
    editConsumptionUnit,
    editModal,
    editPurchaseUnit,
    pickedConsumptionUnit,
    pickedItem,
    pickedPurchaseUnit,
    unitSelectorTarget,
  ]);

  const selectedUnitInSelector = unitSelectorTarget === 'pick'
    ? pickedDisplayUnit
    : editDisplayUnit;

  const pickedAreaValue = parseNumericInput(pickedApplicationArea);
  const editAreaValue = parseNumericInput(editApplicationArea);
  const pickedDensityValue = parseNumericInput(pickedDensityKgPerLiter);
  const editDensityValue = parseNumericInput(editDensityKgPerLiter);

  const pickedDraftMaterial = pickedItem
    ? {
      ...pickedItem,
      densityKgPerLiter: pickedDensityValue,
      applicationAreaM2: pickedAreaValue,
      consumptionPerSquareMeter: parseNumericInput(pickedConsumption),
      consumptionUnit: pickedConsumptionUnit,
      purchaseType: pickedPurchaseType,
      purchaseUnitQuantity: parseNumericInput(pickedPurchaseUnitQuantity),
      purchaseUnitKgQuantity: parseNumericInput(pickedPurchaseUnitKgQuantity),
      purchaseUnitLinearMeterQuantity: parseNumericInput(pickedPurchaseUnitLinearMeterQuantity),
      purchaseUnit: pickedPurchaseUnit,
      purchasePrice: parseNumericInput(pickedPurchasePrice),
    }
    : null;
  const editDraftMaterial = editModal
    ? {
      ...editModal,
      densityKgPerLiter: editDensityValue,
      applicationAreaM2: editAreaValue,
      consumptionPerSquareMeter: parseNumericInput(editConsumption),
      consumptionUnit: editConsumptionUnit,
      purchaseType: editPurchaseType,
      purchaseUnitQuantity: parseNumericInput(editPurchaseUnitQuantity),
      purchaseUnitKgQuantity: parseNumericInput(editPurchaseUnitKgQuantity),
      purchaseUnitLinearMeterQuantity: parseNumericInput(editPurchaseUnitLinearMeterQuantity),
      purchaseUnit: editPurchaseUnit,
      purchasePrice: parseNumericInput(editPurchasePrice),
    }
    : null;

  const pickedCanConvert = pickedItem
    ? canConvertQuantityUnit(pickedConsumptionUnit, pickedPurchaseUnit)
    : false;
  const editCanConvert = editModal
    ? canConvertQuantityUnit(editConsumptionUnit, editPurchaseUnit)
    : false;

  const pickedDisplayUnitShort = getUnitShortLabel(
    pickedDisplayUnit || pickedConsumptionUnit || pickedItem?.consumptionUnit
  );
  const editDisplayUnitShort = getUnitShortLabel(
    editDisplayUnit || editConsumptionUnit || editModal?.consumptionUnit
  );

  const pickedLiveMetrics = pickedDraftMaterial
    ? buildLiveMetrics(pickedDraftMaterial, pickedAreaValue, pickedRequiredQuantity)
    : null;
  const editLiveMetrics = editDraftMaterial
    ? buildLiveMetrics(editDraftMaterial, editAreaValue, editRequiredQuantity)
    : null;

  const pickedPurchaseUnitOptions = pickedPurchaseType
    ? getSelectableUnits(
      pickedPurchaseUnit,
      isDirectPurchaseType(pickedPurchaseType) ? CONSUMPTION_UNITS : PURCHASE_UNITS
    )
    : [];
  const editPurchaseUnitOptions = editPurchaseType
    ? getSelectableUnits(
      editPurchaseUnit,
      isDirectPurchaseType(editPurchaseType) ? CONSUMPTION_UNITS : PURCHASE_UNITS
    )
    : [];

  const validatePurchaseSetup = ({
    purchaseType,
    purchaseUnit,
    purchaseUnitQuantity,
    purchaseUnitKgQuantity,
    purchaseUnitLinearMeterQuantity,
    purchasePrice,
    consumptionUnit,
    densityKgPerLiter,
  }) => {
    const usesLiters = isLiterUnit(consumptionUnit);
    const effectiveConsumptionUnit = usesLiters ? KG_UNIT : consumptionUnit;
    const effectivePurchaseUnit = isLiterUnit(purchaseUnit) ? KG_UNIT : purchaseUnit;

    if (usesLiters && !hasValidDensity(densityKgPerLiter)) {
      return 'Defina a densidade do material para usar Litros.';
    }

    if (!purchaseType) {
      return 'Selecione o tipo de compra.';
    }

    if (!purchaseUnit) {
      return 'Selecione a unidade da compra/preco.';
    }

    if (isDirectPurchaseType(purchaseType) && isCountUnit(purchaseUnit)) {
      return 'Compra por medida direta aceita apenas g, kg, L ou m.';
    }

    if (
      purchaseType === PACKAGE_PURCHASE_TYPE &&
      isUnitPackagePurchase(purchaseType, purchaseUnit) &&
      !canConvertMeasurementUnits(effectiveConsumptionUnit, KG_UNIT) &&
      !canConvertMeasurementUnits(effectiveConsumptionUnit, LINEAR_METER_UNIT)
    ) {
      return 'Compra em UN exige unidade de consumo em g, kg ou m.';
    }

    if (
      purchaseType === PACKAGE_PURCHASE_TYPE &&
      isUnitPackagePurchase(purchaseType, purchaseUnit) &&
      canConvertMeasurementUnits(effectiveConsumptionUnit, KG_UNIT) &&
      parseNumericInput(purchaseUnitKgQuantity) <= 0
    ) {
      return 'Informe a quantidade de kg por unidade.';
    }

    if (
      purchaseType === PACKAGE_PURCHASE_TYPE &&
      isUnitPackagePurchase(purchaseType, purchaseUnit) &&
      canConvertMeasurementUnits(effectiveConsumptionUnit, LINEAR_METER_UNIT) &&
      parseNumericInput(purchaseUnitLinearMeterQuantity) <= 0
    ) {
      return 'Informe a quantidade de metro linear por unidade.';
    }

    if (
      purchaseType === PACKAGE_PURCHASE_TYPE &&
      !isUnitPackagePurchase(purchaseType, purchaseUnit) &&
      parseNumericInput(purchaseUnitQuantity) <= 0
    ) {
      return 'Insira uma quantidade por unidade de compra valida.';
    }

    if (parseNumericInput(purchasePrice) <= 0) {
      return 'Insira um preco valido.';
    }

    if (
      !isCountUnit(purchaseUnit) &&
      !canConvertMeasurementUnits(effectiveConsumptionUnit, effectivePurchaseUnit)
    ) {
      return 'A unidade de consumo precisa ser compativel com a unidade de compra/preco do material.';
    }

    return null;
  };

  const openPick = () => {
    setPickedItem(null);
    setCatalogSearch('');
    setPickedQty('');
    setPickedRequiredQuantity(0);
    setPickedConsumption('');
    setPickedConsumptionUnit(CONSUMPTION_UNITS[0]);
    setPickedApplicationArea('');
    setPickedAreaUnit('m2');
    setPickedPurchaseType('');
    setPickedPurchaseUnitQuantity('1');
    setPickedPurchaseUnitKgQuantity('');
    setPickedPurchaseUnitLinearMeterQuantity('');
    setPickedPurchaseUnit('');
    setPickedPurchasePrice('');
    setPickedDisplayUnit('');
    setPickedDensityKgPerLiter('');
    setDensityPromptTarget(null);
    setDensityDraft('');
    setDensityError('');
    setUnitSelectorTarget(null);
    setPickModal(true);
  };

  const selectCatalogMaterial = (item) => {
    const initialConsumptionUnit = (
      item.consumptionUnit ||
      (!isCountUnit(item.purchaseUnit) && item.purchaseUnit ? item.purchaseUnit : CONSUMPTION_UNITS[0])
    );
    const initialPurchaseType = (
      item.purchaseUnit && parseNumericInput(item.purchasePrice) > 0
        ? (item.purchaseType || '')
        : ''
    );
    const initialPurchaseUnit = getInitialPurchaseUnit(
      initialPurchaseType,
      item.purchaseUnit,
      initialConsumptionUnit
    );
    const initialPurchaseUnitQuantity = initialPurchaseType === PACKAGE_PURCHASE_TYPE
      ? formatNumberForInput(item.purchaseUnitQuantity || 1, 4)
      : '1';
    const initialPurchaseUnitKgQuantity = getInitialKgPerUnitInput(
      item,
      initialPurchaseUnit,
      initialConsumptionUnit
    );
    const initialPurchaseUnitLinearMeterQuantity = getInitialLinearMeterPerUnitInput(
      item,
      initialPurchaseUnit,
      initialConsumptionUnit
    );
    const initialPurchasePrice = parseNumericInput(item.purchasePrice) > 0
      ? formatNumberForInput(item.purchasePrice, 4)
      : '';
    const initialApplicationArea = getMaterialApplicationArea(item, obraArea);
    const initialConsumption = parseNumericInput(item.consumptionPerSquareMeter);
    const requiredQuantity = calculateMaterialQuantity(
      initialApplicationArea,
      initialConsumption
    );
    const displayUnit = resolveQuantityDisplayUnit(
      initialConsumptionUnit,
      initialPurchaseUnit,
      item.quantityDisplayUnit
    );
    const initialDensity = getInitialDensityInput(item);

    setPickedItem(item);
    setPickedServiceInput({
      areaM2: initialApplicationArea > 0 ? formatNumberForInput(initialApplicationArea, 4) : '',
      serviceVolumeM3: '',
      thicknessCm: '',
      serviceLengthM: '',
      bulkMode: 'volume',
    });
    setPickedAreaUnit(item.applicationAreaUnit || 'm2');
    setPickedConsumption(initialConsumption > 0 ? formatNumberForInput(initialConsumption, 4) : '');
    setPickedConsumptionUnit(initialConsumptionUnit);
    setPickedApplicationArea(
      initialApplicationArea > 0
        ? formatNumberForInput(initialApplicationArea, 4)
        : ''
    );
    setPickedPurchaseType(initialPurchaseType);
    setPickedPurchaseUnitQuantity(initialPurchaseUnitQuantity);
    setPickedPurchaseUnitKgQuantity(initialPurchaseUnitKgQuantity);
    setPickedPurchaseUnitLinearMeterQuantity(initialPurchaseUnitLinearMeterQuantity);
    setPickedPurchaseUnit(initialPurchaseUnit);
    setPickedPurchasePrice(initialPurchasePrice);
    setPickedDensityKgPerLiter(initialDensity);
    setPickedRequiredQuantity(requiredQuantity);
    setPickedDisplayUnit(displayUnit);
    setPickedQty(
      formatNumberForInput(
        convertQuantityFromBase(requiredQuantity, initialConsumptionUnit, displayUnit),
        4
      )
    );
  };

  const handlePickedQtyChange = (value) => {
    setPickedQty(value);

    if (!pickedItem) return;

    setPickedRequiredQuantity(
      convertQuantityToBase(value, pickedConsumptionUnit, pickedDisplayUnit)
    );
  };

  const handlePickedConsumptionChange = (value) => {
    setPickedConsumption(value);

    if (!pickedItem) return;

    const requiredQuantity = calculateMaterialQuantity(pickedAreaValue, value);
    setPickedRequiredQuantity(requiredQuantity);
    setPickedQty(
      formatNumberForInput(
        convertQuantityFromBase(requiredQuantity, pickedConsumptionUnit, pickedDisplayUnit),
        4
      )
    );
  };

  const handlePickedApplicationAreaChange = (value) => {
    setPickedApplicationArea(value);

    if (!pickedItem) return;

    const requiredQuantity = calculateMaterialQuantity(value, pickedConsumption);
    setPickedRequiredQuantity(requiredQuantity);
    setPickedQty(
      formatNumberForInput(
        convertQuantityFromBase(requiredQuantity, pickedConsumptionUnit, pickedDisplayUnit),
        4
      )
    );
  };

  const handlePickedConsumptionUnitChange = (unit) => {
    if (!pickedItem) return;

    const resolvedDisplayUnit = resolveQuantityDisplayUnit(
      unit,
      pickedPurchaseUnit,
      pickedDisplayUnit
    );
    const requiredQuantity = calculateMaterialQuantity(pickedAreaValue, pickedConsumption);

    setPickedConsumptionUnit(unit);
    setPickedDisplayUnit(resolvedDisplayUnit);
    setPickedRequiredQuantity(requiredQuantity);
    setPickedQty(
      formatNumberForInput(
        convertQuantityFromBase(requiredQuantity, unit, resolvedDisplayUnit),
        4
      )
    );

    if (isLiterUnit(unit)) {
      openDensityPrompt('pick');
    }
  };

  const handlePickedDisplayUnitChange = (nextUnit) => {
    if (!pickedItem) return;

    const resolvedUnit = resolveQuantityDisplayUnit(
      pickedConsumptionUnit,
      pickedPurchaseUnit,
      nextUnit
    );

    setPickedDisplayUnit(resolvedUnit);
    setPickedQty(
      formatNumberForInput(
        convertQuantityFromBase(
          pickedRequiredQuantity,
          pickedConsumptionUnit,
          resolvedUnit
        ),
        4
      )
    );
  };

  const handlePickedPurchaseTypeChange = (value) => {
    const nextUnit = getInitialPurchaseUnit(value, pickedPurchaseUnit, pickedConsumptionUnit);
    const resolvedDisplayUnit = resolveQuantityDisplayUnit(
      pickedConsumptionUnit,
      nextUnit,
      pickedDisplayUnit
    );

    setPickedPurchaseType(value);
    setPickedPurchaseUnit(nextUnit);
    setPickedPurchaseUnitQuantity(
      value === PACKAGE_PURCHASE_TYPE
        ? (pickedPurchaseUnitQuantity || '1')
        : '1'
    );
    setPickedDisplayUnit(resolvedDisplayUnit);
    setPickedQty(
      formatNumberForInput(
        convertQuantityFromBase(pickedRequiredQuantity, pickedConsumptionUnit, resolvedDisplayUnit),
        4
      )
    );
  };

  const handlePickedPurchaseUnitChange = (value) => {
    const resolvedDisplayUnit = resolveQuantityDisplayUnit(
      pickedConsumptionUnit,
      value,
      pickedDisplayUnit
    );

    setPickedPurchaseUnit(value);
    setPickedDisplayUnit(resolvedDisplayUnit);
    setPickedQty(
      formatNumberForInput(
        convertQuantityFromBase(pickedRequiredQuantity, pickedConsumptionUnit, resolvedDisplayUnit),
        4
      )
    );
  };

  const openDensityPrompt = (target) => {
    const currentValue = target === 'pick'
      ? pickedDensityKgPerLiter
      : editDensityKgPerLiter;

    setDensityDraft(currentValue || '1');
    setDensityError('');
    setDensityPromptTarget(target);
  };

  const closeDensityPrompt = () => {
    setDensityPromptTarget(null);
    setDensityDraft('');
    setDensityError('');
  };

  const confirmDensityPrompt = () => {
    const density = parseNumericInput(densityDraft);

    if (density <= 0) {
      setDensityError('Informe uma densidade maior que zero.');
      return;
    }

    const formattedDensity = formatNumberForInput(density, 4);

    if (densityPromptTarget === 'pick') {
      setPickedDensityKgPerLiter(formattedDensity);
    }

    if (densityPromptTarget === 'edit') {
      setEditDensityKgPerLiter(formattedDensity);
    }

    closeDensityPrompt();
  };

  const confirmAdd = async () => {
    if (pickedItem?.consumptionProfile) {
      const { result, fields } = buildTypedObraItem(
        pickedItem,
        pickedServiceInput,
        pickedPurchasePrice
      );
      if (result.serviceQuantity <= 0 || result.purchaseQuantity <= 0) {
        Alert.alert('Medida inválida', 'Informe a medida do serviço para calcular a quantidade.');
        return;
      }
      if (parseNumericInput(pickedPurchasePrice) <= 0) {
        Alert.alert('Preço inválido', 'Informe o preço de compra.');
        return;
      }
      setLoading(true);
      try {
        await addMaterialToObra(obraId, {
          materialId: pickedItem.id,
          name: pickedItem.name,
          ...fields,
          image: pickedItem.image ?? null,
        });
        setPickModal(false);
      } catch {
        Alert.alert('Erro', 'Não foi possível adicionar o material.');
      } finally {
        setLoading(false);
      }
      return;
    }

    const applicationAreaM2 = parseNumericInput(pickedApplicationArea);
    const consumptionPerSquareMeter = parseNumericInput(pickedConsumption);
    const requiredQuantity = parseNumericInput(pickedRequiredQuantity);

    if (applicationAreaM2 <= 0) {
      Alert.alert('Medida invalida', `Informe a medida em ${getApplicationAreaUnitLabel(pickedAreaUnit)} onde o produto sera aplicado.`);
      return;
    }

    if (consumptionPerSquareMeter <= 0) {
      Alert.alert('Consumo invalido', `Insira um consumo por ${getApplicationAreaUnitLabel(pickedAreaUnit)} valido.`);
      return;
    }

    if (!pickedConsumptionUnit) {
      Alert.alert('Unidade invalida', 'Selecione a unidade de consumo.');
      return;
    }

    const purchaseValidationError = validatePurchaseSetup({
      purchaseType: pickedPurchaseType,
      purchaseUnit: pickedPurchaseUnit,
      purchaseUnitQuantity: pickedPurchaseUnitQuantity,
      purchaseUnitKgQuantity: pickedPurchaseUnitKgQuantity,
      purchaseUnitLinearMeterQuantity: pickedPurchaseUnitLinearMeterQuantity,
      purchasePrice: pickedPurchasePrice,
      consumptionUnit: pickedConsumptionUnit,
      densityKgPerLiter: pickedDensityValue,
    });

    if (purchaseValidationError) {
      Alert.alert('Configuracao invalida', purchaseValidationError);
      return;
    }

    if (requiredQuantity <= 0) {
      Alert.alert('Quantidade invalida', 'Insira uma quantidade valida.');
      return;
    }

    setLoading(true);
    try {
      await addMaterialToObra(obraId, {
        materialId: pickedItem.id,
        name: pickedItem.name,
        densityKgPerLiter: pickedDensityValue,
        applicationAreaM2,
        applicationAreaUnit: pickedAreaUnit,
        consumptionPerSquareMeter,
        consumptionUnit: pickedConsumptionUnit,
        purchaseType: pickedPurchaseType,
        purchaseUnitQuantity: isDirectPurchaseType(pickedPurchaseType)
          ? 1
          : isUnitPackagePurchase(pickedPurchaseType, pickedPurchaseUnit)
            ? 1
          : parseNumericInput(pickedPurchaseUnitQuantity),
        purchaseUnitKgQuantity: isUnitPackagePurchase(pickedPurchaseType, pickedPurchaseUnit)
          ? parseNumericInput(pickedPurchaseUnitKgQuantity)
          : null,
        purchaseUnitLinearMeterQuantity: isUnitPackagePurchase(pickedPurchaseType, pickedPurchaseUnit)
          ? parseNumericInput(pickedPurchaseUnitLinearMeterQuantity)
          : null,
        purchaseUnit: pickedPurchaseUnit,
        purchasePrice: parseNumericInput(pickedPurchasePrice),
        requiredQuantity,
        quantityDisplayUnit: pickedDisplayUnit,
        image: pickedItem.image ?? null,
      });
      setPickModal(false);
    } catch {
      Alert.alert('Erro', 'Nao foi possivel adicionar o material.');
    } finally {
      setLoading(false);
    }
  };

  const handleEdit = (material) => {
    const initialConsumptionUnit = (
      material.consumptionUnit ||
      (!isCountUnit(material.purchaseUnit) && material.purchaseUnit ? material.purchaseUnit : CONSUMPTION_UNITS[0])
    );
    const initialPurchaseType = material.purchaseType || '';
    const initialPurchaseUnit = getInitialPurchaseUnit(
      initialPurchaseType,
      material.purchaseUnit,
      initialConsumptionUnit
    );
    const initialPurchaseUnitKgQuantity = getInitialKgPerUnitInput(
      material,
      initialPurchaseUnit,
      initialConsumptionUnit
    );
    const initialPurchaseUnitLinearMeterQuantity = getInitialLinearMeterPerUnitInput(
      material,
      initialPurchaseUnit,
      initialConsumptionUnit
    );
    const initialApplicationArea = getMaterialApplicationArea(material, obraArea);
    const displayUnit = resolveQuantityDisplayUnit(
      initialConsumptionUnit,
      initialPurchaseUnit,
      material.quantityDisplayUnit
    );
    const requiredQuantity = parseNumericInput(material.requiredQuantity);

    setMenuMaterial(null);
    setUnitSelectorTarget(null);
    setEditModal(material);
    setEditServiceInput({
      areaM2: material.serviceInput?.areaM2
        ? formatNumberForInput(material.serviceInput.areaM2, 4)
        : initialApplicationArea > 0
          ? formatNumberForInput(initialApplicationArea, 4)
          : '',
      serviceVolumeM3: material.serviceInput?.serviceVolumeM3
        ? formatNumberForInput(material.serviceInput.serviceVolumeM3, 4)
        : '',
      thicknessCm: material.serviceInput?.thicknessCm
        ? formatNumberForInput(material.serviceInput.thicknessCm, 4)
        : '',
      serviceLengthM: material.serviceInput?.serviceLengthM
        ? formatNumberForInput(material.serviceInput.serviceLengthM, 4)
        : '',
      bulkMode: material.serviceInput?.thicknessCm ? 'thickness' : 'volume',
    });
    setEditAreaUnit(material.applicationAreaUnit || 'm2');
    setEditConsumption(
      parseNumericInput(material.consumptionPerSquareMeter) > 0
        ? formatNumberForInput(material.consumptionPerSquareMeter, 4)
        : ''
    );
    setEditConsumptionUnit(initialConsumptionUnit);
    setEditApplicationArea(
      initialApplicationArea > 0
        ? formatNumberForInput(initialApplicationArea, 4)
        : ''
    );
    setEditPurchaseType(initialPurchaseType);
    setEditPurchaseUnitQuantity(
      initialPurchaseType === PACKAGE_PURCHASE_TYPE
        ? formatNumberForInput(material.purchaseUnitQuantity || 1, 4)
        : '1'
    );
    setEditPurchaseUnitKgQuantity(initialPurchaseUnitKgQuantity);
    setEditPurchaseUnitLinearMeterQuantity(initialPurchaseUnitLinearMeterQuantity);
    setEditPurchaseUnit(initialPurchaseUnit);
    setEditPurchasePrice(
      parseNumericInput(material.purchasePrice) > 0
        ? formatNumberForInput(material.purchasePrice, 4)
        : ''
    );
    setEditDensityKgPerLiter(getInitialDensityInput(material));
    setEditRequiredQuantity(requiredQuantity);
    setEditDisplayUnit(displayUnit);
    setEditQty(
      formatNumberForInput(
        convertQuantityFromBase(requiredQuantity, initialConsumptionUnit, displayUnit),
        4
      )
    );
  };

  const handleEditQtyChange = (value) => {
    setEditQty(value);

    if (!editModal) return;

    setEditRequiredQuantity(
      convertQuantityToBase(value, editConsumptionUnit, editDisplayUnit)
    );
  };

  const handleEditConsumptionChange = (value) => {
    setEditConsumption(value);

    if (!editModal) return;

    const requiredQuantity = calculateMaterialQuantity(editAreaValue, value);
    setEditRequiredQuantity(requiredQuantity);
    setEditQty(
      formatNumberForInput(
        convertQuantityFromBase(requiredQuantity, editConsumptionUnit, editDisplayUnit),
        4
      )
    );
  };

  const handleEditApplicationAreaChange = (value) => {
    setEditApplicationArea(value);

    if (!editModal) return;

    const requiredQuantity = calculateMaterialQuantity(value, editConsumption);
    setEditRequiredQuantity(requiredQuantity);
    setEditQty(
      formatNumberForInput(
        convertQuantityFromBase(requiredQuantity, editConsumptionUnit, editDisplayUnit),
        4
      )
    );
  };

  const handleEditConsumptionUnitChange = (unit) => {
    if (!editModal) return;

    const resolvedDisplayUnit = resolveQuantityDisplayUnit(
      unit,
      editPurchaseUnit,
      editDisplayUnit
    );
    const requiredQuantity = calculateMaterialQuantity(editAreaValue, editConsumption);

    setEditConsumptionUnit(unit);
    setEditDisplayUnit(resolvedDisplayUnit);
    setEditRequiredQuantity(requiredQuantity);
    setEditQty(
      formatNumberForInput(
        convertQuantityFromBase(requiredQuantity, unit, resolvedDisplayUnit),
        4
      )
    );

    if (isLiterUnit(unit)) {
      openDensityPrompt('edit');
    }
  };

  const handleEditDisplayUnitChange = (nextUnit) => {
    if (!editModal) return;

    const resolvedUnit = resolveQuantityDisplayUnit(
      editConsumptionUnit,
      editPurchaseUnit,
      nextUnit
    );

    setEditDisplayUnit(resolvedUnit);
    setEditQty(
      formatNumberForInput(
        convertQuantityFromBase(
          editRequiredQuantity,
          editConsumptionUnit,
          resolvedUnit
        ),
        4
      )
    );
  };

  const handleEditPurchaseTypeChange = (value) => {
    const nextUnit = getInitialPurchaseUnit(value, editPurchaseUnit, editConsumptionUnit);
    const resolvedDisplayUnit = resolveQuantityDisplayUnit(
      editConsumptionUnit,
      nextUnit,
      editDisplayUnit
    );

    setEditPurchaseType(value);
    setEditPurchaseUnit(nextUnit);
    setEditPurchaseUnitQuantity(
      value === PACKAGE_PURCHASE_TYPE
        ? (editPurchaseUnitQuantity || '1')
        : '1'
    );
    setEditDisplayUnit(resolvedDisplayUnit);
    setEditQty(
      formatNumberForInput(
        convertQuantityFromBase(editRequiredQuantity, editConsumptionUnit, resolvedDisplayUnit),
        4
      )
    );
  };

  const handleEditPurchaseUnitChange = (value) => {
    const resolvedDisplayUnit = resolveQuantityDisplayUnit(
      editConsumptionUnit,
      value,
      editDisplayUnit
    );

    setEditPurchaseUnit(value);
    setEditDisplayUnit(resolvedDisplayUnit);
    setEditQty(
      formatNumberForInput(
        convertQuantityFromBase(editRequiredQuantity, editConsumptionUnit, resolvedDisplayUnit),
        4
      )
    );
  };

  const confirmEdit = async () => {
    if (editModal?.consumptionProfile) {
      const { result, fields } = buildTypedObraItem(
        editModal,
        editServiceInput,
        editPurchasePrice
      );
      if (result.serviceQuantity <= 0 || result.purchaseQuantity <= 0) {
        Alert.alert('Medida inválida', 'Informe a medida do serviço para calcular a quantidade.');
        return;
      }
      if (parseNumericInput(editPurchasePrice) <= 0) {
        Alert.alert('Preço inválido', 'Informe o preço de compra.');
        return;
      }
      setLoading(true);
      try {
        await updateMaterialInObra(obraId, editModal.id, fields);
        setEditModal(null);
      } catch {
        Alert.alert('Erro', 'Não foi possível salvar as alterações.');
      } finally {
        setLoading(false);
      }
      return;
    }

    const applicationAreaM2 = parseNumericInput(editApplicationArea);
    const consumptionPerSquareMeter = parseNumericInput(editConsumption);
    const requiredQuantity = parseNumericInput(editRequiredQuantity);

    if (applicationAreaM2 <= 0) {
      Alert.alert('Medida invalida', `Informe a medida em ${getApplicationAreaUnitLabel(editAreaUnit)} onde o produto sera aplicado.`);
      return;
    }

    if (consumptionPerSquareMeter <= 0) {
      Alert.alert('Consumo invalido', `Insira um consumo por ${getApplicationAreaUnitLabel(editAreaUnit)} valido.`);
      return;
    }

    if (!editConsumptionUnit) {
      Alert.alert('Unidade invalida', 'Selecione a unidade de consumo.');
      return;
    }

    const purchaseValidationError = validatePurchaseSetup({
      purchaseType: editPurchaseType,
      purchaseUnit: editPurchaseUnit,
      purchaseUnitQuantity: editPurchaseUnitQuantity,
      purchaseUnitKgQuantity: editPurchaseUnitKgQuantity,
      purchaseUnitLinearMeterQuantity: editPurchaseUnitLinearMeterQuantity,
      purchasePrice: editPurchasePrice,
      consumptionUnit: editConsumptionUnit,
      densityKgPerLiter: editDensityValue,
    });

    if (purchaseValidationError) {
      Alert.alert('Configuracao invalida', purchaseValidationError);
      return;
    }

    if (requiredQuantity <= 0) {
      Alert.alert('Quantidade invalida', 'Insira uma quantidade valida.');
      return;
    }

    setLoading(true);
    try {
      await updateMaterialInObra(obraId, editModal.id, {
        applicationAreaM2,
        applicationAreaUnit: editAreaUnit,
        densityKgPerLiter: editDensityValue,
        consumptionPerSquareMeter,
        consumptionUnit: editConsumptionUnit,
        purchaseType: editPurchaseType,
        purchaseUnitQuantity: isDirectPurchaseType(editPurchaseType)
          ? 1
          : isUnitPackagePurchase(editPurchaseType, editPurchaseUnit)
            ? 1
          : parseNumericInput(editPurchaseUnitQuantity),
        purchaseUnitKgQuantity: isUnitPackagePurchase(editPurchaseType, editPurchaseUnit)
          ? parseNumericInput(editPurchaseUnitKgQuantity)
          : null,
        purchaseUnitLinearMeterQuantity: isUnitPackagePurchase(editPurchaseType, editPurchaseUnit)
          ? parseNumericInput(editPurchaseUnitLinearMeterQuantity)
          : null,
        purchaseUnit: editPurchaseUnit,
        purchasePrice: parseNumericInput(editPurchasePrice),
        requiredQuantity,
        quantityDisplayUnit: editDisplayUnit,
      });
      setEditModal(null);
    } catch {
      Alert.alert('Erro', 'Nao foi possivel salvar as alteracoes.');
    } finally {
      setLoading(false);
    }
  };

  const handleUnitSelect = (unit) => {
    if (unitSelectorTarget === 'pick') {
      handlePickedDisplayUnitChange(unit);
    }

    if (unitSelectorTarget === 'edit') {
      handleEditDisplayUnitChange(unit);
    }

    setUnitSelectorTarget(null);
  };

  const handleShare = async (material) => {
    setMenuMaterial(null);

    try {
      const { displayQuantity, displayUnitShort } = getDisplayData(material);
      const lines = [
        material.name,
        `Quantidade necessaria: ${formatNumber(displayQuantity)} ${displayUnitShort}`,
        `Custo total: ${formatEur(material.totalCost)}`,
      ];

      const buySummary = getBuySummary(material);
      if (!isDirectMaterial(material) && buySummary) {
        lines.splice(2, 0, `Comprar: ${buySummary}`);
      }

      await Share.share({ message: lines.join('\n') });
    } catch {
      Alert.alert('Erro', 'Nao foi possivel partilhar o material.');
    }
  };

  const openExternalResource = async (uri, failureMessage) => {
    try {
      await Linking.openURL(uri);
    } catch {
      Alert.alert('Erro', failureMessage);
    }
  };

  const handleOpenSheetPdf = async (uri) => {
    if (!uri) {
      Alert.alert('Aviso', 'O PDF da ficha tecnica nao esta disponivel.');
      return;
    }

    try {
      await openPdfExternally(uri);
    } catch {
      Alert.alert('Erro', 'Nao foi possivel abrir o PDF da ficha tecnica.');
    }
  };

  const handleOpenSheetLink = async (value) => {
    if (!value?.trim()) {
      Alert.alert('Aviso', 'O link da ficha tecnica nao esta disponivel.');
      return;
    }

    await openExternalResource(
      normalizeLinkUrl(value),
      'Nao foi possivel abrir o link da ficha tecnica.'
    );
  };

  const handleDelete = (material) => {
    setMenuMaterial(null);
    Alert.alert(
      'Apagar Material',
      `Deseja remover "${material.name}" desta obra?\nEsta acao nao pode ser desfeita.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Apagar',
          style: 'destructive',
          onPress: () => removeMaterialFromObra(obraId, material.id),
        },
      ]
    );
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['bottom']}>
      <FlatList
        data={obraMaterials}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[styles.list, obraMaterials.length === 0 && { flex: 1 }]}
        ListEmptyComponent={(
          <View style={styles.empty}>
            <Ionicons name="cube-outline" size={52} color={colors.border} />
            <Text style={styles.emptyTxt}>Nenhum material nesta obra</Text>
            <Text style={styles.emptyHint}>Toque em + para adicionar</Text>
          </View>
        )}
        renderItem={({ item }) => {
          const { displayQuantity, displayUnitShort } = getDisplayData(item);
          const buySummary = getBuySummary(item);
          const hasPdf = Boolean(item.technicalSheetFile?.uri);
          const hasLink = Boolean(item.technicalSheetLink?.trim());

          return (
            <View style={styles.card}>
              <View style={styles.info}>
                <Text style={styles.name}>{item.name}</Text>

                <View style={styles.metaRow}>
                  <View style={styles.pill}>
                    <Text style={styles.pillTxt}>
                      {item.consumptionProfile
                        ? describeConsumptionProfile(item)
                        : `${formatNumber(item.consumptionPerSquareMeter)} ${getUnitShortLabel(item.consumptionUnit)}/${getApplicationAreaUnitLabel(item.applicationAreaUnit)}`}
                    </Text>
                  </View>
                  <Text style={styles.unitPrice}>{getPriceLabel(item)}</Text>
                </View>
                {isLiterUnit(item.consumptionUnit) ? (
                  <Text style={styles.secondaryLine}>
                    {`Equivalente tecnico: ${formatNumber(
                      getEquivalentKg(item.consumptionPerSquareMeter, getMaterialDensity(item))
                    )} kg/${getApplicationAreaUnitLabel(item.applicationAreaUnit)}`}
                  </Text>
                ) : null}

                <Text style={styles.primaryLine}>
                  {item.consumptionProfile
                    ? `Comprar: ${formatNumber(displayQuantity, 3)} ${displayUnitShort}`
                    : `Quantidade necessaria: ${formatNumber(displayQuantity)} ${displayUnitShort}`}
                </Text>
                {item.consumptionProfile && item.calculationExplanation ? (
                  <Text style={styles.secondaryLine}>{item.calculationExplanation}</Text>
                ) : null}
                <Text style={styles.secondaryLine}>
                  {`Medida aplicada: ${formatNumber(
                    getMaterialApplicationArea(item, obraArea),
                    2
                  )} ${getApplicationAreaUnitLabel(item.applicationAreaUnit)}`}
                </Text>
                {!isDirectMaterial(item) && buySummary ? (
                  <Text style={styles.secondaryLine}>{`Comprar: ${buySummary}`}</Text>
                ) : null}
                <Text style={styles.secondaryLine}>
                  {`Custo total: ${formatEur(item.totalCost)}`}
                </Text>

                <View style={styles.sheetBlock}>
                  <Text style={styles.sheetTitle}>Ficha tecnica</Text>

                  {hasPdf || hasLink ? (
                    <View style={styles.sheetActions}>
                      {hasPdf ? (
                        <TouchableOpacity
                          style={styles.sheetButton}
                          onPress={() => handleOpenSheetPdf(item.technicalSheetFile.uri)}
                        >
                          <Ionicons name="document-text-outline" size={15} color={colors.secondary} />
                          <Text style={styles.sheetButtonText}>Abrir PDF</Text>
                        </TouchableOpacity>
                      ) : null}

                      {hasLink ? (
                        <TouchableOpacity
                          style={styles.sheetButton}
                          onPress={() => handleOpenSheetLink(item.technicalSheetLink)}
                        >
                          <Ionicons name="globe-outline" size={15} color={colors.secondary} />
                          <Text style={styles.sheetButtonText}>Abrir Link</Text>
                        </TouchableOpacity>
                      ) : null}
                    </View>
                  ) : (
                    <Text style={styles.sheetEmpty}>Ficha tecnica nao adicionada.</Text>
                  )}
                </View>
              </View>

              {item.image ? (
                <Image
                  source={{ uri: item.image }}
                  style={styles.materialImg}
                  resizeMode="cover"
                />
              ) : (
                <View style={styles.iconWrap}>
                  <Ionicons name="cube-outline" size={28} color="#888" />
                </View>
              )}

              <TouchableOpacity
                style={styles.menuBtn}
                onPress={() => setMenuMaterial(item)}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Ionicons name="ellipsis-vertical" size={20} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
          );
        }}
      />

      <TouchableOpacity style={styles.fab} onPress={openPick}>
        <Ionicons name="add" size={34} color={colors.text} />
      </TouchableOpacity>

      <Modal visible={pickModal} animationType="slide" presentationStyle="pageSheet">
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
          <View style={styles.modalHead}>
            <Text style={styles.modalTitle}>
              {pickedItem ? pickedItem.name : 'Escolher Material'}
            </Text>
            <TouchableOpacity
              onPress={() => (pickedItem ? setPickedItem(null) : setPickModal(false))}
            >
              <Ionicons
                name={pickedItem ? 'arrow-back' : 'close'}
                size={24}
                color={colors.textSecondary}
              />
            </TouchableOpacity>
          </View>

          {!pickedItem && (
            (catalog ?? []).length === 0 ? (
              <View style={styles.catalogEmpty}>
                <Ionicons name="cube-outline" size={52} color={colors.border} />
                <Text style={styles.emptyTxt}>Catalogo vazio</Text>
                <Text style={[styles.emptyHint, { textAlign: 'center' }]}>
                  Adicione materiais no catalogo global{'\n'}(icone no ecra principal)
                </Text>
              </View>
            ) : (
              <>
                <View style={styles.fixedSearchBar}>
                  <View style={styles.searchWrap}>
                    <Ionicons name="search-outline" size={18} color={colors.textSecondary} />
                    <TextInput
                      style={styles.searchInput}
                      value={catalogSearch}
                      onChangeText={setCatalogSearch}
                      placeholder="Buscar material por nome"
                      placeholderTextColor={colors.textSecondary}
                      autoCapitalize="none"
                      autoCorrect={false}
                    />
                    {catalogSearch ? (
                      <TouchableOpacity onPress={() => setCatalogSearch('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                        <Ionicons name="close-circle" size={18} color={colors.textSecondary} />
                      </TouchableOpacity>
                    ) : null}
                  </View>
                </View>

                <FlatList
                  data={visibleCatalog}
                  keyExtractor={(item) => item.id}
                  contentContainerStyle={[styles.catalogList, visibleCatalog.length === 0 && { flex: 1 }]}
                  ListEmptyComponent={(
                    <View style={styles.catalogEmpty}>
                      <Ionicons name="search-outline" size={52} color={colors.border} />
                      <Text style={styles.emptyTxt}>Nenhum material encontrado</Text>
                      <Text style={[styles.emptyHint, { textAlign: 'center' }]}>
                        Tente outro nome na busca.
                      </Text>
                    </View>
                  )}
                  renderItem={({ item }) => (
                    <TouchableOpacity
                      style={styles.catalogItem}
                      onPress={() => selectCatalogMaterial(item)}
                      activeOpacity={0.75}
                    >
                      {hasMaterialImage(item) ? (
                        <Image source={{ uri: item.image }} style={styles.catalogImage} resizeMode="cover" />
                      ) : (
                        <View style={styles.catalogIconWrap}>
                          <Ionicons name="cube-outline" size={22} color={colors.secondary} />
                        </View>
                      )}
                      <View style={styles.info}>
                        <Text style={styles.name}>{item.name}</Text>
                        <Text style={styles.secondaryLine}>
                          {item.consumptionProfile ? describeConsumptionProfile(item) : item.description || 'Defina tipo de compra e preco para esta obra.'}
                        </Text>
                      </View>
                      <Ionicons name="chevron-forward" size={18} color={colors.border} />
                    </TouchableOpacity>
                  )}
                />
              </>
            )
          )}

          {!!pickedItem && (
            <KeyboardAwareScrollView contentContainerStyle={{ padding: 20 }} extraBottomPadding={180}>
              <View style={styles.selectedCard}>
                {hasMaterialImage(pickedItem) ? (
                  <Image source={{ uri: pickedItem.image }} style={styles.catalogImage} resizeMode="cover" />
                ) : (
                  <View style={styles.catalogIconWrap}>
                    <Ionicons name="cube-outline" size={22} color={colors.secondary} />
                  </View>
                )}
                <View style={styles.info}>
                  <Text style={styles.name}>{pickedItem.name}</Text>
                  <Text style={styles.secondaryLine}>
                    {pickedItem.description || 'Esta configuracao sera definida apenas nesta obra.'}
                  </Text>
                </View>
              </View>

              {pickedItem.consumptionProfile ? (
                <TypedConsumptionForm
                  material={pickedItem}
                  serviceInput={pickedServiceInput}
                  onChangeInput={setPickedServiceInput}
                  price={pickedPurchasePrice}
                  onChangePrice={setPickedPurchasePrice}
                />
              ) : (
              <>
              <SectionGroupHeader
                iconName="cash-outline"
                title="Compra e custo"
                subtitle="Como o material e comprado e quanto custa cada unidade."
                tone="cost"
              />

              <View style={styles.sectionCard}>
                <View style={styles.sectionHeaderInline}>
                  <Ionicons name="swap-horizontal-outline" size={16} color={colors.text} />
                  <Text style={styles.sectionCardTitle}>Tipo de compra</Text>
                </View>

                <ChoiceSelector
                  label="Tipo de compra"
                  value={pickedPurchaseType}
                  options={PURCHASE_TYPE_OPTIONS}
                  onSelect={handlePickedPurchaseTypeChange}
                />
              </View>

              {!!pickedPurchaseType && (
                <View style={styles.sectionCard}>
                  <View style={styles.sectionHeaderInline}>
                    <Ionicons
                      name={isDirectPurchaseType(pickedPurchaseType) ? 'cash-outline' : 'cart-outline'}
                      size={16}
                      color={colors.text}
                    />
                    <Text style={styles.sectionCardTitle}>
                      {getPurchaseTypeLabel(pickedPurchaseType)}
                    </Text>
                  </View>

                  <ChoiceSelector
                    label={isDirectPurchaseType(pickedPurchaseType) ? 'Unidade do preco' : 'Unidade da compra'}
                    value={pickedPurchaseUnit}
                    options={pickedPurchaseUnitOptions}
                    onSelect={handlePickedPurchaseUnitChange}
                  />

                  {pickedPurchaseType === PACKAGE_PURCHASE_TYPE &&
                  isUnitPackagePurchase(pickedPurchaseType, pickedPurchaseUnit) ? (
                    <QuantityField
                      label={
                        usesLinearMeterPerUnit(pickedConsumptionUnit)
                          ? "Quantidade de metro linear por unidade"
                          : "Quantidade de kg por unidade"
                      }
                      value={
                        usesLinearMeterPerUnit(pickedConsumptionUnit)
                          ? pickedPurchaseUnitLinearMeterQuantity
                          : pickedPurchaseUnitKgQuantity
                      }
                      onChangeText={
                        usesLinearMeterPerUnit(pickedConsumptionUnit)
                          ? setPickedPurchaseUnitLinearMeterQuantity
                          : setPickedPurchaseUnitKgQuantity
                      }
                      unitLabel={usesLinearMeterPerUnit(pickedConsumptionUnit) ? 'm' : 'kg'}
                      canConvert={false}
                      placeholder={usesLinearMeterPerUnit(pickedConsumptionUnit) ? 'Ex: 50' : 'Ex: 25'}
                    />
                  ) : null}

                  {pickedPurchaseType === PACKAGE_PURCHASE_TYPE &&
                  !isUnitPackagePurchase(pickedPurchaseType, pickedPurchaseUnit) ? (
                    <QuantityField
                      label="Quantidade por unidade de compra"
                      value={pickedPurchaseUnitQuantity}
                      onChangeText={setPickedPurchaseUnitQuantity}
                      unitLabel={getUnitShortLabel(
                        pickedPurchaseUnit || DEFAULT_PACKAGE_PURCHASE_UNIT
                      )}
                      canConvert={false}
                      placeholder="Ex: 25"
                    />
                  ) : null}

                  <QuantityField
                    label={isDirectPurchaseType(pickedPurchaseType) ? 'Preco por unidade de medida' : 'Preco por unidade de compra'}
                    value={pickedPurchasePrice}
                    onChangeText={setPickedPurchasePrice}
                    unitLabel="EUR"
                    canConvert={false}
                    placeholder={isDirectPurchaseType(pickedPurchaseType) ? 'Ex: 6,70' : 'Ex: 150'}
                  />

                  {isDirectPurchaseType(pickedPurchaseType) && pickedPurchaseUnit ? (
                    <Text style={styles.sectionHint}>
                      {`O custo sera calculado diretamente por ${getUnitShortLabel(pickedPurchaseUnit)}.`}
                    </Text>
                  ) : null}

                  {pickedPurchaseType === PACKAGE_PURCHASE_TYPE &&
                  pickedPurchaseUnit ? (
                    <Text style={styles.sectionHint}>
                      {isUnitPackagePurchase(pickedPurchaseType, pickedPurchaseUnit)
                        ? usesLinearMeterPerUnit(pickedConsumptionUnit)
                          ? pickedPurchaseUnitLinearMeterQuantity
                            ? `Cada UN comprada equivale a ${formatNumber(
                              pickedPurchaseUnitLinearMeterQuantity
                            )} m.`
                            : 'Informe quantos metros lineares existem em cada UN.'
                          : pickedPurchaseUnitKgQuantity
                            ? `Cada UN comprada equivale a ${formatNumber(
                              pickedPurchaseUnitKgQuantity
                            )} kg.`
                            : 'Informe quantos kg existem em cada UN.'
                        : isCountUnit(pickedPurchaseUnit)
                          ? 'O conteudo tecnico da embalagem sera definido pelo consumo desta obra.'
                        : `Cada unidade comprada contem ${formatPurchasePackageContent(
                          pickedPurchaseUnitQuantity,
                          pickedPurchaseUnit,
                          pickedConsumptionUnit,
                          pickedPurchaseUnitKgQuantity,
                          pickedPurchaseUnitLinearMeterQuantity
                        )}.`}
                    </Text>
                  ) : null}
                </View>
              )}

              <SectionGroupHeader
                iconName="calculator-outline"
                title="Consumo e quantidade"
                subtitle="Quanto sera usado na obra e qual quantidade precisa ser prevista."
              />

              <View style={styles.sectionCard}>
                <View style={styles.sectionHeaderInline}>
                  <Ionicons name="flask-outline" size={16} color={colors.text} />
                  <Text style={styles.sectionCardTitle}>Consumo tecnico</Text>
                </View>

                <ChoiceSelector
                  label="Unidade da medida"
                  value={pickedAreaUnit}
                  options={APPLICATION_AREA_UNITS}
                  onSelect={setPickedAreaUnit}
                />

                <QuantityField
                  label={`Consumo por ${getApplicationAreaUnitLabel(pickedAreaUnit)}`}
                  value={pickedConsumption}
                  onChangeText={handlePickedConsumptionChange}
                  unitLabel={getUnitShortLabel(pickedConsumptionUnit)}
                  canConvert={false}
                  placeholder="Ex: 100"
                  popupKeyboard
                />

                <ChoiceSelector
                  label="Unidade de consumo"
                  value={pickedConsumptionUnit}
                  options={CONSUMPTION_UNITS}
                  onSelect={handlePickedConsumptionUnitChange}
                />

                {isLiterUnit(pickedConsumptionUnit) ? (
                  <Text style={styles.sectionHint}>
                    {hasValidDensity(pickedDensityValue)
                      ? `Densidade: ${formatNumber(pickedDensityValue)} kg/L. O calculo interno usa kg.`
                      : 'Defina a densidade do material para usar Litros.'}
                  </Text>
                ) : null}

                <QuantityField
                  label={`Medida aplicada na obra (${getApplicationAreaUnitLabel(pickedAreaUnit)})`}
                  value={pickedApplicationArea}
                  onChangeText={handlePickedApplicationAreaChange}
                  unitLabel={getApplicationAreaUnitLabel(pickedAreaUnit)}
                  canConvert={false}
                  placeholder="Ex: 120"
                  popupKeyboard
                />
              </View>

              <View style={styles.sectionCard}>
                <View style={styles.sectionHeaderInline}>
                  <Ionicons name="cube-outline" size={16} color={colors.text} />
                  <Text style={styles.sectionCardTitle}>Quantidade necessaria</Text>
                </View>

                <QuantityField
                  label="Quantidade necessaria"
                  value={pickedQty}
                  onChangeText={handlePickedQtyChange}
                  unitLabel={pickedDisplayUnitShort}
                  canConvert={pickedCanConvert}
                  onPressConvert={() => setUnitSelectorTarget('pick')}
                  placeholder="Ex: 10"
                  popupKeyboard
                />

                {pickedLiveMetrics && (
                  <>
                    <Text style={styles.calculationHint}>
                      {`Calculo base: ${formatNumber(pickedAreaValue)} ${getApplicationAreaUnitLabel(pickedAreaUnit)} x ${formatNumber(
                        pickedDraftMaterial.consumptionPerSquareMeter
                      )} ${getUnitShortLabel(pickedConsumptionUnit)} = ${formatNumber(
                        pickedLiveMetrics.requiredQuantity
                      )} ${getUnitShortLabel(pickedConsumptionUnit)}`}
                    </Text>
                    {isUnitPackagePurchase(
                      pickedDraftMaterial.purchaseType,
                      pickedDraftMaterial.purchaseUnit
                    ) && (
                      usesLinearMeterPerUnit(pickedConsumptionUnit)
                        ? parseNumericInput(pickedDraftMaterial.purchaseUnitLinearMeterQuantity) > 0
                        : parseNumericInput(pickedDraftMaterial.purchaseUnitKgQuantity) > 0
                    ) ? (
                      <Text style={styles.secondaryLine}>
                        {usesLinearMeterPerUnit(pickedConsumptionUnit)
                          ? `Conversao da compra: 1 UN = ${formatNumber(
                            pickedDraftMaterial.purchaseUnitLinearMeterQuantity
                          )} m`
                          : `Conversao da compra: 1 UN = ${formatNumber(
                            pickedDraftMaterial.purchaseUnitKgQuantity
                          )} kg`}
                      </Text>
                    ) : null}
                    {isLiterUnit(pickedConsumptionUnit) && pickedLiveMetrics.requiredQuantityInKg !== null ? (
                      <Text style={styles.secondaryLine}>
                        {`Equivalente a ${formatNumber(pickedLiveMetrics.requiredQuantityInKg)} kg`}
                      </Text>
                    ) : null}
                    {!hasPurchaseConfiguration(pickedDraftMaterial) ? (
                      <Text style={styles.secondaryLine}>
                        Complete a configuracao de compra para ver o custo total.
                      </Text>
                    ) : null}
                    {!isDirectMaterial(pickedDraftMaterial) && getBuySummary({
                      ...pickedDraftMaterial,
                      purchaseUnitsNeeded: pickedLiveMetrics.purchaseUnitsNeeded,
                    }) ? (
                      <Text style={styles.secondaryLine}>
                        {`Comprar: ${formatPurchaseUnitSummary(
                          pickedLiveMetrics.purchaseUnitsNeeded,
                          pickedDraftMaterial.purchaseUnitQuantity,
                          pickedDraftMaterial.purchaseUnit,
                          pickedConsumptionUnit,
                          pickedDraftMaterial.purchaseUnitKgQuantity,
                          pickedDraftMaterial.purchaseUnitLinearMeterQuantity
                        )}`}
                      </Text>
                    ) : null}
                    {hasPurchaseConfiguration(pickedDraftMaterial) ? (
                      <Text style={styles.secondaryLineStrong}>
                        {`Custo total: ${formatEur(pickedLiveMetrics.totalCost)}`}
                      </Text>
                    ) : null}
                  </>
                )}
              </View>

              </>
              )}

              <Button
                title="Adicionar a Obra"
                onPress={confirmAdd}
                loading={loading}
                icon={<Ionicons name="add-circle-outline" size={20} color="#fff" />}
              />
            </KeyboardAwareScrollView>
          )}
        </SafeAreaView>
      </Modal>

      <Modal visible={!!editModal} animationType="slide" presentationStyle="pageSheet">
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
          <View style={styles.modalHead}>
            <Text style={styles.modalTitle}>Editar Quantidade</Text>
            <TouchableOpacity onPress={() => setEditModal(null)}>
              <Ionicons name="close" size={24} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          <KeyboardAwareScrollView contentContainerStyle={{ padding: 20 }} extraBottomPadding={180}>
            {editModal && (
              <View style={styles.selectedCard}>
                <View style={styles.catalogIconWrap}>
                  <Ionicons name="cube-outline" size={22} color={colors.secondary} />
                </View>
                <View style={styles.info}>
                  <Text style={styles.name}>{editModal.name}</Text>
                  <Text style={styles.secondaryLine}>{getPurchaseDetailLine(editDraftMaterial)}</Text>
                </View>
              </View>
            )}

            {editModal?.consumptionProfile ? (
              <TypedConsumptionForm
                material={editModal}
                serviceInput={editServiceInput}
                onChangeInput={setEditServiceInput}
                price={editPurchasePrice}
                onChangePrice={setEditPurchasePrice}
              />
            ) : (
            <>
            <SectionGroupHeader
              iconName="cash-outline"
              title="Compra e custo"
              subtitle="Como o material e comprado e quanto custa cada unidade."
              tone="cost"
            />

            <View style={styles.sectionCard}>
              <View style={styles.sectionHeaderInline}>
                <Ionicons name="swap-horizontal-outline" size={16} color={colors.text} />
                <Text style={styles.sectionCardTitle}>Tipo de compra</Text>
              </View>

              <ChoiceSelector
                label="Tipo de compra"
                value={editPurchaseType}
                options={PURCHASE_TYPE_OPTIONS}
                onSelect={handleEditPurchaseTypeChange}
              />
            </View>

            {!!editPurchaseType && (
              <View style={styles.sectionCard}>
                <View style={styles.sectionHeaderInline}>
                  <Ionicons
                    name={isDirectPurchaseType(editPurchaseType) ? 'cash-outline' : 'cart-outline'}
                    size={16}
                    color={colors.text}
                  />
                  <Text style={styles.sectionCardTitle}>
                    {getPurchaseTypeLabel(editPurchaseType)}
                  </Text>
                </View>

                <ChoiceSelector
                  label={isDirectPurchaseType(editPurchaseType) ? 'Unidade do preco' : 'Unidade da compra'}
                  value={editPurchaseUnit}
                  options={editPurchaseUnitOptions}
                  onSelect={handleEditPurchaseUnitChange}
                />

                {editPurchaseType === PACKAGE_PURCHASE_TYPE &&
                isUnitPackagePurchase(editPurchaseType, editPurchaseUnit) ? (
                  <QuantityField
                    label={
                      usesLinearMeterPerUnit(editConsumptionUnit)
                        ? "Quantidade de metro linear por unidade"
                        : "Quantidade de kg por unidade"
                    }
                    value={
                      usesLinearMeterPerUnit(editConsumptionUnit)
                        ? editPurchaseUnitLinearMeterQuantity
                        : editPurchaseUnitKgQuantity
                    }
                    onChangeText={
                      usesLinearMeterPerUnit(editConsumptionUnit)
                        ? setEditPurchaseUnitLinearMeterQuantity
                        : setEditPurchaseUnitKgQuantity
                    }
                    unitLabel={usesLinearMeterPerUnit(editConsumptionUnit) ? 'm' : 'kg'}
                    canConvert={false}
                    placeholder={usesLinearMeterPerUnit(editConsumptionUnit) ? 'Ex: 50' : 'Ex: 25'}
                  />
                ) : null}

                {editPurchaseType === PACKAGE_PURCHASE_TYPE &&
                !isUnitPackagePurchase(editPurchaseType, editPurchaseUnit) ? (
                  <QuantityField
                    label="Quantidade por unidade de compra"
                    value={editPurchaseUnitQuantity}
                    onChangeText={setEditPurchaseUnitQuantity}
                    unitLabel={getUnitShortLabel(
                      editPurchaseUnit || DEFAULT_PACKAGE_PURCHASE_UNIT
                    )}
                    canConvert={false}
                    placeholder="Ex: 25"
                  />
                ) : null}

                <QuantityField
                  label={isDirectPurchaseType(editPurchaseType) ? 'Preco por unidade de medida' : 'Preco por unidade de compra'}
                  value={editPurchasePrice}
                  onChangeText={setEditPurchasePrice}
                  unitLabel="EUR"
                  canConvert={false}
                  placeholder={isDirectPurchaseType(editPurchaseType) ? 'Ex: 6,70' : 'Ex: 150'}
                />

                {isDirectPurchaseType(editPurchaseType) && editPurchaseUnit ? (
                  <Text style={styles.sectionHint}>
                    {`O custo sera calculado diretamente por ${getUnitShortLabel(editPurchaseUnit)}.`}
                  </Text>
                ) : null}

                {editPurchaseType === PACKAGE_PURCHASE_TYPE &&
                editPurchaseUnit ? (
                  <Text style={styles.sectionHint}>
                    {isUnitPackagePurchase(editPurchaseType, editPurchaseUnit)
                      ? usesLinearMeterPerUnit(editConsumptionUnit)
                        ? editPurchaseUnitLinearMeterQuantity
                          ? `Cada UN comprada equivale a ${formatNumber(
                            editPurchaseUnitLinearMeterQuantity
                          )} m.`
                          : 'Informe quantos metros lineares existem em cada UN.'
                        : editPurchaseUnitKgQuantity
                          ? `Cada UN comprada equivale a ${formatNumber(
                            editPurchaseUnitKgQuantity
                          )} kg.`
                          : 'Informe quantos kg existem em cada UN.'
                      : isCountUnit(editPurchaseUnit)
                        ? 'O conteudo tecnico da embalagem sera definido pelo consumo desta obra.'
                      : `Cada unidade comprada contem ${formatPurchasePackageContent(
                        editPurchaseUnitQuantity,
                        editPurchaseUnit,
                        editConsumptionUnit,
                        editPurchaseUnitKgQuantity,
                        editPurchaseUnitLinearMeterQuantity
                      )}.`}
                  </Text>
                ) : null}
              </View>
            )}

            <SectionGroupHeader
              iconName="calculator-outline"
              title="Consumo e quantidade"
              subtitle="Quanto sera usado na obra e qual quantidade precisa ser prevista."
            />

            <View style={styles.sectionCard}>
              <View style={styles.sectionHeaderInline}>
                <Ionicons name="flask-outline" size={16} color={colors.text} />
                <Text style={styles.sectionCardTitle}>Consumo tecnico</Text>
              </View>

              <ChoiceSelector
                label="Unidade da medida"
                value={editAreaUnit}
                options={APPLICATION_AREA_UNITS}
                onSelect={setEditAreaUnit}
              />

              <QuantityField
                label={`Consumo por ${getApplicationAreaUnitLabel(editAreaUnit)}`}
                value={editConsumption}
                onChangeText={handleEditConsumptionChange}
                unitLabel={getUnitShortLabel(editConsumptionUnit)}
                canConvert={false}
                placeholder="Ex: 100"
                popupKeyboard
              />

              <ChoiceSelector
                label="Unidade de consumo"
                value={editConsumptionUnit}
                options={CONSUMPTION_UNITS}
                onSelect={handleEditConsumptionUnitChange}
              />

              {isLiterUnit(editConsumptionUnit) ? (
                <Text style={styles.sectionHint}>
                  {hasValidDensity(editDensityValue)
                    ? `Densidade: ${formatNumber(editDensityValue)} kg/L. O calculo interno usa kg.`
                    : 'Defina a densidade do material para usar Litros.'}
                </Text>
              ) : null}

              <QuantityField
                label={`Medida aplicada na obra (${getApplicationAreaUnitLabel(editAreaUnit)})`}
                value={editApplicationArea}
                onChangeText={handleEditApplicationAreaChange}
                unitLabel={getApplicationAreaUnitLabel(editAreaUnit)}
                canConvert={false}
                placeholder="Ex: 120"
                popupKeyboard
              />
            </View>

            <View style={styles.sectionCard}>
              <View style={styles.sectionHeaderInline}>
                <Ionicons name="cube-outline" size={16} color={colors.text} />
                <Text style={styles.sectionCardTitle}>Quantidade necessaria</Text>
              </View>

              <QuantityField
                label="Quantidade necessaria"
                value={editQty}
                onChangeText={handleEditQtyChange}
                unitLabel={editDisplayUnitShort}
                canConvert={editCanConvert}
                onPressConvert={() => setUnitSelectorTarget('edit')}
                placeholder="Ex: 10"
                popupKeyboard
              />

              {editLiveMetrics && (
                <>
                  <Text style={styles.calculationHint}>
                    {`Calculo base: ${formatNumber(editAreaValue)} ${getApplicationAreaUnitLabel(editAreaUnit)} x ${formatNumber(
                      editDraftMaterial.consumptionPerSquareMeter
                    )} ${getUnitShortLabel(editConsumptionUnit)} = ${formatNumber(
                      editLiveMetrics.requiredQuantity
                    )} ${getUnitShortLabel(editConsumptionUnit)}`}
                  </Text>
                  {isUnitPackagePurchase(
                    editDraftMaterial.purchaseType,
                    editDraftMaterial.purchaseUnit
                  ) && (
                    usesLinearMeterPerUnit(editConsumptionUnit)
                      ? parseNumericInput(editDraftMaterial.purchaseUnitLinearMeterQuantity) > 0
                      : parseNumericInput(editDraftMaterial.purchaseUnitKgQuantity) > 0
                  ) ? (
                    <Text style={styles.secondaryLine}>
                      {usesLinearMeterPerUnit(editConsumptionUnit)
                        ? `Conversao da compra: 1 UN = ${formatNumber(
                          editDraftMaterial.purchaseUnitLinearMeterQuantity
                        )} m`
                        : `Conversao da compra: 1 UN = ${formatNumber(
                          editDraftMaterial.purchaseUnitKgQuantity
                        )} kg`}
                    </Text>
                  ) : null}
                  {isLiterUnit(editConsumptionUnit) && editLiveMetrics.requiredQuantityInKg !== null ? (
                    <Text style={styles.secondaryLine}>
                      {`Equivalente a ${formatNumber(editLiveMetrics.requiredQuantityInKg)} kg`}
                    </Text>
                  ) : null}
                  {!hasPurchaseConfiguration(editDraftMaterial) ? (
                    <Text style={styles.secondaryLine}>
                      Complete a configuracao de compra para ver o custo total.
                    </Text>
                  ) : null}
                  {!isDirectMaterial(editDraftMaterial) && getBuySummary({
                    ...editDraftMaterial,
                    purchaseUnitsNeeded: editLiveMetrics.purchaseUnitsNeeded,
                  }) ? (
                    <Text style={styles.secondaryLine}>
                      {`Comprar: ${formatPurchaseUnitSummary(
                        editLiveMetrics.purchaseUnitsNeeded,
                        editDraftMaterial.purchaseUnitQuantity,
                        editDraftMaterial.purchaseUnit,
                        editConsumptionUnit,
                        editDraftMaterial.purchaseUnitKgQuantity,
                        editDraftMaterial.purchaseUnitLinearMeterQuantity
                      )}`}
                    </Text>
                  ) : null}
                  {hasPurchaseConfiguration(editDraftMaterial) ? (
                    <Text style={styles.secondaryLineStrong}>
                      {`Custo total: ${formatEur(editLiveMetrics.totalCost)}`}
                    </Text>
                  ) : null}
                </>
              )}
            </View>

            </>
            )}

            <Button
              title="Salvar"
              onPress={confirmEdit}
              loading={loading}
              icon={<Ionicons name="save-outline" size={20} color="#fff" />}
              style={{ marginBottom: 12 }}
            />
            <Button
              title="Cancelar"
              onPress={() => setEditModal(null)}
              variant="outline"
              disabled={loading}
            />
          </KeyboardAwareScrollView>
        </SafeAreaView>
      </Modal>

      <Modal
        visible={!!menuMaterial}
        transparent
        animationType="fade"
        onRequestClose={() => setMenuMaterial(null)}
      >
        <TouchableOpacity
          style={styles.overlay}
          activeOpacity={1}
          onPress={() => setMenuMaterial(null)}
        >
          <View style={styles.menuSheet}>
            <View style={styles.menuHeader}>
              <View style={styles.menuIconWrapLg}>
                <Ionicons name="cube-outline" size={22} color={colors.secondary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.menuHeaderTxt} numberOfLines={1}>
                  {menuMaterial?.name ?? ''}
                </Text>
                {menuMaterial && (
                  <Text style={styles.menuHeaderSub}>
                    {`Necessario: ${formatNumber(getDisplayData(menuMaterial).displayQuantity)} ${getDisplayData(menuMaterial).displayUnitShort}`}
                    {!isDirectMaterial(menuMaterial) && getBuySummary(menuMaterial)
                      ? ` · Comprar: ${getBuySummary(menuMaterial)}`
                      : ''}
                    {` · Total: ${formatEur(menuMaterial.totalCost)}`}
                  </Text>
                )}
              </View>
            </View>
            <View style={styles.menuDivider} />

            <TouchableOpacity style={styles.menuItem} onPress={() => handleEdit(menuMaterial)}>
              <View style={[styles.menuIconWrap, { backgroundColor: colors.secondary + '18' }]}>
                <Ionicons name="pencil-outline" size={20} color={colors.secondary} />
              </View>
              <Text style={styles.menuItemTxt}>Editar</Text>
              <Ionicons name="chevron-forward" size={16} color={colors.border} />
            </TouchableOpacity>

            <TouchableOpacity style={styles.menuItem} onPress={() => handleShare(menuMaterial)}>
              <View style={[styles.menuIconWrap, { backgroundColor: colors.primary + '18' }]}>
                <Ionicons name="share-outline" size={20} color={colors.primary} />
              </View>
              <Text style={styles.menuItemTxt}>Partilhar</Text>
              <Ionicons name="chevron-forward" size={16} color={colors.border} />
            </TouchableOpacity>

            <TouchableOpacity style={styles.menuItem} onPress={() => handleDelete(menuMaterial)}>
              <View style={[styles.menuIconWrap, { backgroundColor: colors.danger + '18' }]}>
                <Ionicons name="trash-outline" size={20} color={colors.danger} />
              </View>
              <Text style={[styles.menuItemTxt, { color: colors.danger }]}>Apagar</Text>
              <Ionicons name="chevron-forward" size={16} color={colors.border} />
            </TouchableOpacity>

            <TouchableOpacity style={styles.menuCancel} onPress={() => setMenuMaterial(null)}>
              <Text style={styles.menuCancelTxt}>Cancelar</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      <DensityPromptModal
        visible={!!densityPromptTarget}
        value={densityDraft}
        error={densityError}
        onChangeText={(value) => {
          setDensityDraft(value.replace(/[^0-9.,]/g, ''));
          setDensityError('');
        }}
        onCancel={closeDensityPrompt}
        onConfirm={confirmDensityPrompt}
      />

      <UnitSelectorModal
        visible={!!unitSelectorTarget}
        options={unitSelectorOptions}
        selectedUnit={selectedUnitInSelector}
        onSelect={handleUnitSelect}
        onClose={() => setUnitSelectorTarget(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  list: { padding: 16, paddingBottom: 100 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
    gap: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 2,
  },
  info: { flex: 1 },
  materialImg: {
    width: 72,
    height: 72,
    borderRadius: 12,
  },
  iconWrap: {
    width: 72,
    height: 72,
    borderRadius: 12,
    backgroundColor: colors.secondary + '12',
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: { fontSize: 15, fontWeight: '700', color: colors.text, marginBottom: 5 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4, flexWrap: 'wrap' },
  pill: {
    backgroundColor: colors.border,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  pillTxt: { fontSize: 11, fontWeight: '600', color: colors.textSecondary },
  unitPrice: { fontSize: 13, color: colors.success, fontWeight: '600' },
  primaryLine: { fontSize: 13, fontWeight: '700', color: colors.primary, marginBottom: 3 },
  secondaryLine: { fontSize: 12, color: colors.textSecondary, marginBottom: 3 },
  secondaryLineStrong: { fontSize: 12, fontWeight: '700', color: colors.text, marginBottom: 12 },
  sheetBlock: { marginTop: 6 },
  sheetTitle: { fontSize: 12, fontWeight: '700', color: colors.text, marginBottom: 6 },
  sheetActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  sheetButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  sheetButtonText: { fontSize: 12, fontWeight: '600', color: colors.secondary },
  sheetEmpty: { fontSize: 12, color: colors.textSecondary },
  menuBtn: { padding: 6 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 },
  emptyTxt: { fontSize: 16, fontWeight: '700', color: colors.text },
  emptyHint: { fontSize: 13, color: colors.textSecondary },
  catalogEmpty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 32 },
  catalogList: { padding: 16, gap: 10 },
  fixedSearchBar: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 12,
    backgroundColor: colors.background,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    zIndex: 2,
    elevation: 2,
  },
  searchWrap: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
  },
  searchInput: {
    flex: 1,
    minHeight: 42,
    paddingVertical: 8,
    fontSize: 14,
    color: colors.text,
  },
  fab: {
    position: 'absolute',
    bottom: 24,
    right: 24,
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  modalHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 20,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  modalTitle: { fontSize: 18, fontWeight: '700', color: colors.text },
  catalogItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 2,
  },
  catalogIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: colors.secondary + '18',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  catalogImage: {
    width: 44,
    height: 44,
    borderRadius: 10,
    marginRight: 12,
    backgroundColor: colors.border,
  },
  selectedCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1.5,
    borderColor: colors.secondary,
    marginBottom: 6,
  },
  sectionCard: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 14,
    marginTop: 14,
    marginBottom: 6,
    borderWidth: 1,
    borderColor: colors.border,
  },
  sectionGroupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 18,
    marginBottom: 2,
    paddingHorizontal: 2,
  },
  sectionGroupIcon: {
    width: 34,
    height: 34,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionGroupText: { flex: 1 },
  sectionGroupTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.text,
  },
  sectionGroupSubtitle: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 2,
    lineHeight: 16,
  },
  sectionHeaderInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  sectionCardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.text,
  },
  sectionHint: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 4,
  },
  consumptionFieldWrap: {
    marginTop: 12,
  },
  quantityFieldWrap: { marginTop: 20, marginBottom: 12 },
  quantityFieldLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.text,
    marginBottom: 6,
  },
  required: { color: colors.danger },
  fieldError: {
    fontSize: 12,
    color: colors.danger,
    marginTop: 4,
  },
  choiceRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choiceBtn: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
  choiceBtnActive: {
    borderColor: colors.secondary,
    backgroundColor: colors.secondary + '18',
  },
  choiceBtnText: {
    fontSize: 14,
    fontWeight: '500',
    color: colors.textSecondary,
  },
  choiceBtnTextActive: {
    color: colors.secondary,
    fontWeight: '700',
  },
  quantityField: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F9FAFB',
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 10,
  },
  quantityInput: {
    flex: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: colors.text,
  },
  quantityInputTouch: {
    flex: 1,
    minHeight: 46,
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  quantityInputText: {
    fontSize: 15,
    color: colors.text,
  },
  quantityPlaceholder: {
    color: colors.textSecondary,
  },
  quantityDivider: {
    width: 1,
    alignSelf: 'stretch',
    backgroundColor: colors.border,
  },
  quantityUnitButton: {
    minWidth: 74,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 12,
  },
  quantityUnitButtonText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.secondary,
  },
  quantityUnitStatic: {
    minWidth: 74,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  quantityUnitStaticText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  calculationHint: {
    fontSize: 12,
    color: colors.textSecondary,
    marginBottom: 8,
  },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  numericOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.35)',
    justifyContent: 'flex-start',
    padding: 18,
    paddingTop: 56,
  },
  numericPad: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 14,
    elevation: 10,
  },
  numericHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  numericTitle: {
    flex: 1,
    paddingRight: 12,
    fontSize: 14,
    fontWeight: '700',
    color: colors.text,
  },
  numericValue: {
    minHeight: 42,
    borderRadius: 10,
    backgroundColor: colors.background,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 18,
    fontWeight: '700',
    color: colors.text,
    textAlign: 'right',
    marginBottom: 12,
  },
  numericGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  numericKey: {
    width: '31.5%',
    minHeight: 48,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: '#F9FAFB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  numericKeyText: {
    fontSize: 20,
    fontWeight: '700',
    color: colors.text,
  },
  numericActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  numericClearBtn: {
    flex: 1,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 12,
    alignItems: 'center',
  },
  numericClearText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  numericDoneBtn: {
    flex: 1,
    borderRadius: 10,
    backgroundColor: colors.secondary,
    paddingVertical: 12,
    alignItems: 'center',
  },
  numericDoneText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#fff',
  },
  centerOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  densitySheet: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 18,
  },
  densityTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: colors.text,
  },
  densitySubtitle: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 6,
    marginBottom: 16,
  },
  densityInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F9FAFB',
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 10,
  },
  densityInput: {
    flex: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: colors.text,
  },
  densityUnit: {
    minWidth: 74,
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '700',
    color: colors.textSecondary,
    paddingHorizontal: 12,
  },
  densityActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 18,
  },
  densityCancelButton: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: colors.background,
  },
  densityConfirmButton: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: colors.secondary,
  },
  densityCancelText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  densityConfirmText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#fff',
  },
  menuSheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingBottom: 32,
    paddingTop: 12,
    paddingHorizontal: 16,
  },
  menuHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  menuIconWrapLg: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: colors.secondary + '18',
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuHeaderTxt: { fontSize: 14, fontWeight: '700', color: colors.text },
  menuHeaderSub: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  menuDivider: { height: 1, backgroundColor: colors.border, marginVertical: 8 },
  menuItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, gap: 14 },
  menuIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuItemTxt: { flex: 1, fontSize: 16, fontWeight: '500', color: colors.text },
  menuCancel: {
    marginTop: 8,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: colors.background,
    alignItems: 'center',
  },
  menuCancelTxt: { fontSize: 16, fontWeight: '600', color: colors.textSecondary },
  unitSheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 16,
    paddingTop: 18,
    paddingBottom: 32,
  },
  unitSheetTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
  },
  unitSheetSubtitle: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 4,
    marginBottom: 16,
  },
  unitOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 4,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  unitOptionSelected: {
    backgroundColor: colors.secondary + '10',
  },
  unitOptionText: {
    fontSize: 15,
    color: colors.text,
    fontWeight: '500',
  },
  unitOptionTextSelected: {
    color: colors.secondary,
    fontWeight: '700',
  },
});
