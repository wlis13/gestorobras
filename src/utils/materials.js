export const DIRECT_PURCHASE_TYPE = 'direct_measure';
export const PACKAGE_PURCHASE_TYPE = 'package_unit';

export const PURCHASE_TYPE_OPTIONS = [
  { value: DIRECT_PURCHASE_TYPE, label: 'Por medida direta' },
  { value: PACKAGE_PURCHASE_TYPE, label: 'Por unidade (embalagem)' },
];

const PURCHASE_TYPE_LABELS = {
  [DIRECT_PURCHASE_TYPE]: 'Por medida direta',
  [PACKAGE_PURCHASE_TYPE]: 'Por unidade (embalagem)',
};

const PURCHASE_TYPE_ALIASES = {
  [DIRECT_PURCHASE_TYPE]: DIRECT_PURCHASE_TYPE,
  [PACKAGE_PURCHASE_TYPE]: PACKAGE_PURCHASE_TYPE,
  'por medida direta': DIRECT_PURCHASE_TYPE,
  'medida direta': DIRECT_PURCHASE_TYPE,
  'por unidade': PACKAGE_PURCHASE_TYPE,
  embalagem: PACKAGE_PURCHASE_TYPE,
  'por unidade (embalagem)': PACKAGE_PURCHASE_TYPE,
};

export const CONSUMPTION_UNITS = [
  'gramas (g)',
  'quilos (kg)',
  'litros (L)',
  'metros lineares (m)',
];

export const GRAM_UNIT = CONSUMPTION_UNITS[0];
export const KG_UNIT = CONSUMPTION_UNITS[1];
export const LITER_UNIT = CONSUMPTION_UNITS[2];
export const LINEAR_METER_UNIT = CONSUMPTION_UNITS[3];

export const PURCHASE_UNITS = [
  'gramas (g)',
  'quilos (kg)',
  'litros (L)',
  'metros lineares (m)',
  'UN',
];

// Mantido por compatibilidade com imports antigos.
export const MATERIAL_UNITS = PURCHASE_UNITS;

const UNIT_SHORT_LABELS = {
  'gramas (g)': 'g',
  'quilos (kg)': 'kg',
  'litros (L)': 'L',
  'metros lineares (m)': 'm',
  sacos: 'sacos',
  UN: 'UN',
};

const LEGACY_UNIT_MAP = {
  g: 'gramas (g)',
  grama: 'gramas (g)',
  gramas: 'gramas (g)',
  kg: 'quilos (kg)',
  quilo: 'quilos (kg)',
  quilos: 'quilos (kg)',
  l: 'litros (L)',
  litro: 'litros (L)',
  litros: 'litros (L)',
  m: 'metros lineares (m)',
  metro: 'metros lineares (m)',
  metros: 'metros lineares (m)',
  'metro linear': 'metros lineares (m)',
  'metros lineares': 'metros lineares (m)',
  un: 'UN',
  unidade: 'UN',
  unidades: 'UN',
  saco: 'sacos',
  sacos: 'sacos',
};

const UNIT_FAMILY_MAP = {
  'gramas (g)': 'mass',
  'quilos (kg)': 'mass',
  'litros (L)': 'volume',
  'metros lineares (m)': 'length',
  sacos: 'count',
  UN: 'count',
};

const COUNT_UNIT_LABELS = {
  sacos: { singular: 'saco', plural: 'sacos' },
  UN: { singular: 'unidade', plural: 'unidades' },
};

const hasValue = (value) => value !== null && value !== undefined;

export const normalizePurchaseType = (value) => {
  const raw = (value ?? '').toString().trim().toLowerCase();
  return PURCHASE_TYPE_ALIASES[raw] || '';
};

export const inferPurchaseType = ({
  purchaseType,
  purchaseUnit,
  purchaseUnitQuantity,
}) => {
  const normalizedType = normalizePurchaseType(purchaseType);
  if (normalizedType) return normalizedType;

  const normalizedPurchaseUnit = normalizeMaterialUnit(purchaseUnit);
  if (isCountUnit(normalizedPurchaseUnit)) {
    return PACKAGE_PURCHASE_TYPE;
  }

  if (!hasValue(purchaseUnitQuantity) || purchaseUnitQuantity === '') {
    return DIRECT_PURCHASE_TYPE;
  }

  return parseNumericInput(purchaseUnitQuantity) > 1
    ? PACKAGE_PURCHASE_TYPE
    : DIRECT_PURCHASE_TYPE;
};

export const isDirectPurchaseType = (value) =>
  normalizePurchaseType(value) === DIRECT_PURCHASE_TYPE;

export const isPackagePurchaseType = (value) =>
  normalizePurchaseType(value) === PACKAGE_PURCHASE_TYPE;

export const getPurchaseTypeLabel = (value) =>
  PURCHASE_TYPE_LABELS[normalizePurchaseType(value)] || '';

export const normalizeMaterialUnit = (value) => {
  const raw = (value ?? '').toString().trim();
  if (!raw) return '';

  return LEGACY_UNIT_MAP[raw.toLowerCase()] || raw;
};

export const getUnitFamily = (unit) =>
  UNIT_FAMILY_MAP[normalizeMaterialUnit(unit)] || null;

export const getUnitShortLabel = (unit) => {
  const normalizedUnit = normalizeMaterialUnit(unit);
  return UNIT_SHORT_LABELS[normalizedUnit] || normalizedUnit;
};

export const isCountUnit = (unit) => getUnitFamily(unit) === 'count';

export const isUnPurchaseUnit = (unit) => normalizeMaterialUnit(unit) === 'UN';

export const getPurchaseContentUnit = (
  purchaseType,
  purchaseUnit,
  consumptionUnit,
  purchaseUnitKgQuantity = null,
  purchaseUnitLinearMeterQuantity = null
) => {
  const normalizedPurchaseUnit = normalizeMaterialUnit(purchaseUnit);
  const normalizedConsumptionUnit = normalizeMaterialUnit(consumptionUnit);

  if (isDirectPurchaseType(purchaseType)) {
    return normalizedPurchaseUnit || normalizedConsumptionUnit;
  }

  if (
    isUnPurchaseUnit(normalizedPurchaseUnit) &&
    normalizedConsumptionUnit === LINEAR_METER_UNIT &&
    parseNumericInput(purchaseUnitLinearMeterQuantity) > 0
  ) {
    return LINEAR_METER_UNIT;
  }

  if (
    isUnPurchaseUnit(normalizedPurchaseUnit) &&
    parseNumericInput(purchaseUnitKgQuantity) > 0
  ) {
    return 'quilos (kg)';
  }

  if (isCountUnit(normalizedPurchaseUnit)) {
    return normalizedConsumptionUnit;
  }

  return normalizedPurchaseUnit || normalizedConsumptionUnit;
};

const resolvePackageContentQuantity = (
  purchaseUnit,
  purchaseUnitQuantity,
  purchaseUnitKgQuantity = null,
  purchaseUnitLinearMeterQuantity = null,
  consumptionUnit = null
) => {
  const normalizedConsumptionUnit = normalizeMaterialUnit(consumptionUnit);

  if (
    isUnPurchaseUnit(purchaseUnit) &&
    normalizedConsumptionUnit === LINEAR_METER_UNIT &&
    parseNumericInput(purchaseUnitLinearMeterQuantity) > 0
  ) {
    return parseNumericInput(purchaseUnitLinearMeterQuantity);
  }

  if (
    isUnPurchaseUnit(purchaseUnit) &&
    parseNumericInput(purchaseUnitKgQuantity) > 0
  ) {
    return parseNumericInput(purchaseUnitKgQuantity);
  }

  if (
    isUnPurchaseUnit(purchaseUnit) &&
    parseNumericInput(purchaseUnitLinearMeterQuantity) > 0
  ) {
    return parseNumericInput(purchaseUnitLinearMeterQuantity);
  }

  return parseNumericInput(purchaseUnitQuantity);
};

export const getPurchaseContainerLabel = (purchaseUnit, count = 2) => {
  const normalizedPurchaseUnit = normalizeMaterialUnit(purchaseUnit);
  const labels = COUNT_UNIT_LABELS[normalizedPurchaseUnit];

  if (labels) {
    return count === 1 ? labels.singular : labels.plural;
  }

  return count === 1 ? 'unidade' : 'unidades';
};

export const parseNumericInput = (value) => {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : 0;
  }

  if (typeof value === 'string') {
    const normalized = value.trim().replace(',', '.');
    if (!normalized) return 0;

    const parsed = parseFloat(normalized);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  return 0;
};

export const ensurePositiveNumber = (value, fallback = 0) => {
  const parsed = parseNumericInput(value);
  return parsed > 0 ? parsed : fallback;
};

export const getDensityKgPerLiter = (value, fallback = 0) =>
  ensurePositiveNumber(value, fallback);

export const hasValidDensity = (value) => getDensityKgPerLiter(value) > 0;

export const isLiterUnit = (unit) => normalizeMaterialUnit(unit) === LITER_UNIT;

export const convertLitersToKg = (quantity, densityKgPerLiter) => {
  const density = getDensityKgPerLiter(densityKgPerLiter);
  return Number((parseNumericInput(quantity) * density).toFixed(4));
};

export const formatNumberForInput = (value, fractionDigits = 4) => {
  const parsed = parseNumericInput(value);
  const rounded = Number(parsed.toFixed(fractionDigits));

  if (Number.isInteger(rounded)) {
    return String(rounded);
  }

  return rounded.toString().replace('.', ',');
};

export const formatNumber = (value, fractionDigits = 4) => {
  const parsed = parseNumericInput(value);

  return parsed.toLocaleString('pt-PT', {
    minimumFractionDigits: 0,
    maximumFractionDigits: fractionDigits,
  });
};

export const calculateMaterialQuantity = (totalAreaM2, consumptionPerSquareMeter) => {
  const area = parseNumericInput(totalAreaM2);
  const consumption = parseNumericInput(consumptionPerSquareMeter);

  return Number((area * consumption).toFixed(4));
};

export const canConvertMeasurementUnits = (fromUnit, toUnit) => {
  const fromFamily = getUnitFamily(fromUnit);
  const toFamily = getUnitFamily(toUnit);

  return Boolean(fromFamily && toFamily && fromFamily === toFamily);
};

export const convertMeasurement = (quantity, fromUnit, toUnit) => {
  const parsedQuantity = parseNumericInput(quantity);
  const normalizedFromUnit = normalizeMaterialUnit(fromUnit);
  const normalizedToUnit = normalizeMaterialUnit(toUnit);

  if (!parsedQuantity || normalizedFromUnit === normalizedToUnit) {
    return parsedQuantity;
  }

  if (!canConvertMeasurementUnits(normalizedFromUnit, normalizedToUnit)) {
    return parsedQuantity;
  }

  if (normalizedFromUnit === 'gramas (g)' && normalizedToUnit === 'quilos (kg)') {
    return Number((parsedQuantity / 1000).toFixed(4));
  }

  if (normalizedFromUnit === 'quilos (kg)' && normalizedToUnit === 'gramas (g)') {
    return Number((parsedQuantity * 1000).toFixed(4));
  }

  return parsedQuantity;
};

export const getQuantityDisplayUnits = (consumptionUnit, purchaseUnit = null) => {
  const normalizedConsumptionUnit = normalizeMaterialUnit(consumptionUnit);
  const normalizedPurchaseUnit = normalizeMaterialUnit(purchaseUnit || consumptionUnit);
  const family = getUnitFamily(normalizedConsumptionUnit);

  if (!family || family === 'count') {
    return [normalizedConsumptionUnit].filter(Boolean);
  }

  if (family === 'mass') {
    return ['gramas (g)', 'quilos (kg)'];
  }

  if (family === 'volume') {
    return ['litros (L)'];
  }

  if (family === 'length') {
    return ['metros lineares (m)'];
  }

  return [normalizedConsumptionUnit, normalizedPurchaseUnit].filter(Boolean);
};

export const canConvertQuantityUnit = (consumptionUnit, purchaseUnit = null) => {
  const normalizedConsumptionUnit = normalizeMaterialUnit(consumptionUnit);
  const family = getUnitFamily(normalizedConsumptionUnit);

  if (family === 'count') {
    return false;
  }

  return getQuantityDisplayUnits(consumptionUnit, purchaseUnit).length > 1;
};

export const resolveQuantityDisplayUnit = (
  consumptionUnit,
  purchaseUnit = null,
  preferredDisplayUnit = null
) => {
  const normalizedConsumptionUnit = normalizeMaterialUnit(consumptionUnit);
  const normalizedPurchaseUnit = normalizeMaterialUnit(purchaseUnit || consumptionUnit);
  const normalizedPreferredUnit = normalizeMaterialUnit(preferredDisplayUnit);
  const options = getQuantityDisplayUnits(normalizedConsumptionUnit, normalizedPurchaseUnit);

  if (normalizedPreferredUnit && options.includes(normalizedPreferredUnit)) {
    return normalizedPreferredUnit;
  }

  if (
    normalizedPurchaseUnit &&
    options.includes(normalizedPurchaseUnit) &&
    canConvertMeasurementUnits(normalizedConsumptionUnit, normalizedPurchaseUnit)
  ) {
    return normalizedPurchaseUnit;
  }

  return normalizedConsumptionUnit;
};

export const convertQuantityFromBase = (quantity, baseUnit, displayUnit) => {
  const resolvedDisplayUnit = resolveQuantityDisplayUnit(baseUnit, displayUnit, displayUnit);
  return convertMeasurement(quantity, baseUnit, resolvedDisplayUnit);
};

export const convertQuantityToBase = (quantity, baseUnit, displayUnit) => {
  const resolvedDisplayUnit = resolveQuantityDisplayUnit(baseUnit, displayUnit, displayUnit);
  return convertMeasurement(quantity, resolvedDisplayUnit, baseUnit);
};

export const formatPurchasePackageContent = (
  purchaseUnitQuantity,
  purchaseUnit,
  consumptionUnit,
  purchaseUnitKgQuantity = null,
  purchaseUnitLinearMeterQuantity = null
) => {
  const quantity = resolvePackageContentQuantity(
    purchaseUnit,
    purchaseUnitQuantity,
    purchaseUnitKgQuantity,
    purchaseUnitLinearMeterQuantity,
    consumptionUnit
  );
  const contentUnit = getPurchaseContentUnit(
    PACKAGE_PURCHASE_TYPE,
    purchaseUnit,
    consumptionUnit,
    purchaseUnitKgQuantity,
    purchaseUnitLinearMeterQuantity
  );

  return `${formatNumber(quantity)} ${getUnitShortLabel(contentUnit)}`;
};

export const formatPurchasePackageDetails = (
  purchaseUnitQuantity,
  purchaseUnit,
  consumptionUnit,
  purchaseUnitKgQuantity = null,
  purchaseUnitLinearMeterQuantity = null
) => {
  const content = formatPurchasePackageContent(
    purchaseUnitQuantity,
    purchaseUnit,
    consumptionUnit,
    purchaseUnitKgQuantity,
    purchaseUnitLinearMeterQuantity
  );

  if (isCountUnit(purchaseUnit)) {
    return `${content} por ${getPurchaseContainerLabel(purchaseUnit, 1)}`;
  }

  return `${content} por unidade`;
};

export const calculatePurchaseMetrics = ({
  totalAreaM2,
  consumptionPerSquareMeter,
  consumptionUnit,
  purchaseType,
  purchaseUnitQuantity,
  purchaseUnitKgQuantity = null,
  purchaseUnitLinearMeterQuantity = null,
  purchaseUnit,
  purchasePrice,
  requiredQuantityOverride = null,
}) => {
  const requiredQuantity = requiredQuantityOverride === null
    ? calculateMaterialQuantity(totalAreaM2, consumptionPerSquareMeter)
    : parseNumericInput(requiredQuantityOverride);
  const normalizedPurchaseType = inferPurchaseType({
    purchaseType,
    purchaseUnit,
    purchaseUnitQuantity,
  });
  const normalizedConsumptionUnit = normalizeMaterialUnit(consumptionUnit);
  const normalizedPurchaseUnit = normalizeMaterialUnit(purchaseUnit);
  const pricingUnit = getPurchaseContentUnit(
    normalizedPurchaseType,
    normalizedPurchaseUnit,
    normalizedConsumptionUnit,
    purchaseUnitKgQuantity,
    purchaseUnitLinearMeterQuantity
  );
  const normalizedPurchaseUnitQuantity = ensurePositiveNumber(
    resolvePackageContentQuantity(
      normalizedPurchaseUnit,
      purchaseUnitQuantity,
      purchaseUnitKgQuantity,
      purchaseUnitLinearMeterQuantity,
      normalizedConsumptionUnit
    ),
    1
  );
  const normalizedPurchasePrice = parseNumericInput(purchasePrice);
  const requiredQuantityInPricingUnit = convertMeasurement(
    requiredQuantity,
    normalizedConsumptionUnit,
    pricingUnit
  );

  if (isDirectPurchaseType(normalizedPurchaseType)) {
    return {
      requiredQuantity,
      requiredQuantityInPricingUnit,
      requiredQuantityInPurchaseUnit: requiredQuantityInPricingUnit,
      purchaseUnitsNeeded: null,
      totalCost: Number((requiredQuantityInPricingUnit * normalizedPurchasePrice).toFixed(2)),
    };
  }

  const purchaseUnitsNeeded = requiredQuantityInPricingUnit > 0
    ? Math.ceil(requiredQuantityInPricingUnit / normalizedPurchaseUnitQuantity)
    : 0;

  return {
    requiredQuantity,
    requiredQuantityInPricingUnit,
    requiredQuantityInPurchaseUnit: requiredQuantityInPricingUnit,
    purchaseUnitsNeeded,
    totalCost: Number((purchaseUnitsNeeded * normalizedPurchasePrice).toFixed(2)),
  };
};

export const buildPurchaseMetricsInputForCalculation = ({
  totalAreaM2,
  consumptionPerSquareMeter,
  consumptionUnit,
  densityKgPerLiter,
  purchaseType,
  purchaseUnitQuantity,
  purchaseUnitKgQuantity = null,
  purchaseUnitLinearMeterQuantity = null,
  purchaseUnit,
  purchasePrice,
  requiredQuantityOverride = null,
}) => {
  if (!isLiterUnit(consumptionUnit)) {
    return {
      totalAreaM2,
      consumptionPerSquareMeter,
      consumptionUnit,
      purchaseType,
      purchaseUnitQuantity,
      purchaseUnitKgQuantity,
      purchaseUnitLinearMeterQuantity,
      purchaseUnit,
      purchasePrice,
      requiredQuantityOverride,
    };
  }

  const density = getDensityKgPerLiter(densityKgPerLiter);
  const normalizedPurchaseUnit = normalizeMaterialUnit(purchaseUnit);
  const normalizedPurchaseType = normalizePurchaseType(purchaseType);
  const purchaseUnitUsesLiters = isLiterUnit(normalizedPurchaseUnit);
  const directPricePerKg = (
    isDirectPurchaseType(normalizedPurchaseType) &&
    purchaseUnitUsesLiters &&
    density > 0
  )
    ? Number((parseNumericInput(purchasePrice) / density).toFixed(6))
    : purchasePrice;

  return {
    totalAreaM2,
    consumptionPerSquareMeter: convertLitersToKg(consumptionPerSquareMeter, density),
    consumptionUnit: KG_UNIT,
    purchaseType,
    purchaseUnitQuantity: purchaseUnitUsesLiters
      ? convertLitersToKg(purchaseUnitQuantity, density)
      : purchaseUnitQuantity,
    purchaseUnitKgQuantity,
    purchaseUnitLinearMeterQuantity,
    purchaseUnit: purchaseUnitUsesLiters ? KG_UNIT : purchaseUnit,
    purchasePrice: directPricePerKg,
    requiredQuantityOverride: requiredQuantityOverride === null
      ? null
      : convertLitersToKg(requiredQuantityOverride, density),
  };
};

export const formatPurchaseUnitSummary = (
  purchaseUnitsNeeded,
  purchaseUnitQuantity,
  purchaseUnit,
  consumptionUnit = null,
  purchaseUnitKgQuantity = null,
  purchaseUnitLinearMeterQuantity = null
) => {
  const count = parseNumericInput(purchaseUnitsNeeded);
  const content = formatPurchasePackageContent(
    purchaseUnitQuantity,
    purchaseUnit,
    consumptionUnit,
    purchaseUnitKgQuantity,
    purchaseUnitLinearMeterQuantity
  );
  const packageLabel = getPurchaseContainerLabel(
    purchaseUnit,
    count === 1 ? 1 : 2
  );

  if (count <= 0) {
    return `0 ${packageLabel} de ${content}`;
  }

  return `${formatNumber(count, 0)} ${packageLabel} de ${content}`;
};
