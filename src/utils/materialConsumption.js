// Tipos de consumo de materiais.
//
// Cada material do catálogo declara COMO é consumido e a tela de adicionar
// material na obra/serviço se adapta a esse tipo. Materiais antigos, sem
// perfil salvo, continuam como "revestimento por área" (comportamento atual).
import { parseNumericInput } from './materials';

export const CONSUMPTION_TYPES = {
  AREA_COATING: 'area_coating',
  SHEET_PIECE: 'sheet_piece',
  BULK: 'bulk',
  PACKAGE_YIELD: 'package_yield',
  LINEAR: 'linear',
};

export const CONSUMPTION_TYPE_OPTIONS = [
  {
    value: CONSUMPTION_TYPES.AREA_COATING,
    label: 'Revestimento por área',
    hint: 'Epóxi, tinta, primário: consumo por m²',
    icon: 'color-fill-outline',
  },
  {
    value: CONSUMPTION_TYPES.SHEET_PIECE,
    label: 'Placa / peça',
    hint: 'Pladur, cerâmica, telha: tamanho da peça',
    icon: 'grid-outline',
  },
  {
    value: CONSUMPTION_TYPES.BULK,
    label: 'A granel',
    hint: 'Areia, brita, cimento: por volume do serviço',
    icon: 'layers-outline',
  },
  {
    value: CONSUMPTION_TYPES.PACKAGE_YIELD,
    label: 'Unidade / rolo / caixa',
    hint: 'Rendimento por embalagem',
    icon: 'cube-outline',
  },
  {
    value: CONSUMPTION_TYPES.LINEAR,
    label: 'Por comprimento',
    hint: 'Perfis, tubos, cabos: metros por metro',
    icon: 'resize-outline',
  },
];

const TYPE_VALUES = CONSUMPTION_TYPE_OPTIONS.map((option) => option.value);

export const normalizeConsumptionType = (value) => (
  TYPE_VALUES.includes(value) ? value : CONSUMPTION_TYPES.AREA_COATING
);

export const getConsumptionTypeLabel = (value) => (
  CONSUMPTION_TYPE_OPTIONS.find(
    (option) => option.value === normalizeConsumptionType(value)
  )?.label || ''
);

// Tipo pré-selecionado conforme o ramo da empresa (sempre trocável).
export const getDefaultConsumptionTypeForBranch = (branchId) => {
  if (branchId === 'remodelacoes') return CONSUMPTION_TYPES.SHEET_PIECE;
  return CONSUMPTION_TYPES.AREA_COATING;
};

const num = (value, fallback = 0) => {
  const parsed = parseNumericInput(value);
  return parsed > 0 ? parsed : fallback;
};

const wasteFactor = (config) => 1 + Math.max(0, parseNumericInput(config?.wastePercent)) / 100;

const round4 = (value) => Number(parseNumericInput(value).toFixed(4));
const round2 = (value) => Number(parseNumericInput(value).toFixed(2));
const ceilPurchase = (value) => (value > 0 ? Math.ceil(value - 1e-9) : 0);

export const formatCalcNumber = (value, digits = 2) => (
  parseNumericInput(value).toLocaleString('pt-BR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: digits,
  })
);

// Normaliza o perfil salvo no material (coluna consumption_profile) ou
// montado a partir dos campos antigos. Nunca lança.
export const normalizeConsumptionProfile = (material) => {
  const saved = material?.consumptionProfile || material?.consumption_profile || {};
  const type = normalizeConsumptionType(
    material?.consumptionType || saved.type
  );
  const config = { ...(saved.config || {}), ...(material?.consumptionConfig || {}) };

  if (type === CONSUMPTION_TYPES.AREA_COATING) {
    config.consumptionPerSquareMeter = num(
      config.consumptionPerSquareMeter,
      parseNumericInput(material?.consumptionPerSquareMeter)
    );
    config.consumptionUnit = config.consumptionUnit || material?.consumptionUnit || 'gramas (g)';
    config.densityKgPerLiter = num(config.densityKgPerLiter, num(material?.densityKgPerLiter, 1));
    config.coats = num(config.coats, 1);
    config.wastePercent = Math.max(0, parseNumericInput(config.wastePercent));
    config.purchaseUnit = config.purchaseUnit || material?.purchaseUnit || '';
    config.purchaseContentQuantity = num(config.purchaseContentQuantity, 0);
  }

  if (type === CONSUMPTION_TYPES.SHEET_PIECE) {
    config.pieceLengthM = num(config.pieceLengthM, 0);
    config.pieceWidthM = num(config.pieceWidthM, 0);
    config.wastePercent = Math.max(0, parseNumericInput(config.wastePercent));
    config.purchaseUnit = config.purchaseUnit || 'placa';
  }

  if (type === CONSUMPTION_TYPES.BULK) {
    // m³ de material por m³ de serviço (ex.: areia por m³ de concreto).
    config.consumptionPerServiceVolume = num(config.consumptionPerServiceVolume, 0);
    config.purchaseUnit = config.purchaseUnit || 'm3';
    config.volumePerBagM3 = num(config.volumePerBagM3, 0);
    config.densityKgPerM3 = num(config.densityKgPerM3, 0);
    config.wastePercent = Math.max(0, parseNumericInput(config.wastePercent));
  }

  if (type === CONSUMPTION_TYPES.PACKAGE_YIELD) {
    config.yieldM2PerPackage = num(config.yieldM2PerPackage, 0);
    config.packageLabel = config.packageLabel || config.purchaseUnit || 'unidade';
    config.purchaseUnit = config.packageLabel;
    config.wastePercent = Math.max(0, parseNumericInput(config.wastePercent));
  }

  if (type === CONSUMPTION_TYPES.LINEAR) {
    config.metersPerServiceMeter = num(config.metersPerServiceMeter, 1);
    config.barLengthM = num(config.barLengthM, 0);
    config.purchaseUnit = config.purchaseUnit || (config.barLengthM > 0 ? 'barra' : 'm');
    config.wastePercent = Math.max(0, parseNumericInput(config.wastePercent));
  }

  return { type, config };
};

export const buildConsumptionProfile = (type, config) => (
  normalizeConsumptionProfile({ consumptionType: type, consumptionConfig: config })
);

// Resumo curto do perfil para listas/cartões.
export const describeConsumptionProfile = (material) => {
  const { type, config } = normalizeConsumptionProfile(material);
  const waste = parseNumericInput(config.wastePercent) > 0
    ? ` · perda ${formatCalcNumber(config.wastePercent)}%`
    : '';

  switch (type) {
    case CONSUMPTION_TYPES.SHEET_PIECE: {
      const area = config.pieceLengthM * config.pieceWidthM;
      return area > 0
        ? `Placa ${formatCalcNumber(config.pieceLengthM)} × ${formatCalcNumber(config.pieceWidthM)} m (${formatCalcNumber(area)} m²/peça)${waste}`
        : 'Placa/peça';
    }
    case CONSUMPTION_TYPES.BULK:
      return config.consumptionPerServiceVolume > 0
        ? `${formatCalcNumber(config.consumptionPerServiceVolume, 3)} m³ por m³ de serviço${waste}`
        : 'A granel';
    case CONSUMPTION_TYPES.PACKAGE_YIELD:
      return config.yieldM2PerPackage > 0
        ? `Rende ${formatCalcNumber(config.yieldM2PerPackage)} m² por ${config.packageLabel}${waste}`
        : 'Por embalagem';
    case CONSUMPTION_TYPES.LINEAR:
      return `${formatCalcNumber(config.metersPerServiceMeter)} m por metro de serviço${config.barLengthM > 0 ? ` · barra de ${formatCalcNumber(config.barLengthM)} m` : ''}${waste}`;
    default: {
      const unit = String(config.consumptionUnit || '').match(/\(([^)]+)\)/)?.[1] || config.consumptionUnit;
      const coats = config.coats > 1 ? ` · ${formatCalcNumber(config.coats, 0)} demãos` : '';
      return config.consumptionPerSquareMeter > 0
        ? `${formatCalcNumber(config.consumptionPerSquareMeter, 3)} ${unit}/m²${coats}${waste}`
        : 'Revestimento por área';
    }
  }
};

/**
 * Calcula a quantidade necessária e de compra conforme o tipo.
 * input: { areaM2, serviceVolumeM3, thicknessCm, serviceLengthM, quantity }
 * Retorna também a explicação da conta para mostrar ao usuário.
 */
export const calculateConsumption = ({ material, profile, input = {}, purchasePrice = 0 }) => {
  const { type, config } = profile
    ? normalizeConsumptionProfile({ consumptionType: profile.type, consumptionConfig: profile.config })
    : normalizeConsumptionProfile(material);
  const price = parseNumericInput(purchasePrice ?? material?.purchasePrice);
  const waste = wasteFactor(config);
  const wasteText = parseNumericInput(config.wastePercent) > 0
    ? ` + ${formatCalcNumber(config.wastePercent)}% de perda`
    : '';

  const finish = (partial) => ({
    type,
    config,
    purchasePrice: price,
    totalCost: round2(partial.purchaseQuantity * price),
    ...partial,
    requiredQuantity: round4(partial.requiredQuantity),
    purchaseQuantity: round4(partial.purchaseQuantity),
  });

  if (type === CONSUMPTION_TYPES.SHEET_PIECE) {
    const area = num(input.areaM2);
    const pieceArea = config.pieceLengthM * config.pieceWidthM;
    const exact = pieceArea > 0 ? (area / pieceArea) * waste : 0;
    const pieces = ceilPurchase(exact);
    return finish({
      serviceQuantity: area,
      serviceUnit: 'm²',
      requiredQuantity: exact,
      requiredUnitLabel: config.purchaseUnit || 'placa',
      purchaseQuantity: pieces,
      purchaseUnitLabel: config.purchaseUnit || 'placa',
      countablePurchase: true,
      explanation: pieceArea > 0
        ? `${formatCalcNumber(area)} m² ÷ ${formatCalcNumber(pieceArea)} m² por peça${wasteText} = ${formatCalcNumber(exact)} → ${pieces} ${config.purchaseUnit || 'placa'}(s)`
        : 'Informe o tamanho da peça no cadastro do material.',
    });
  }

  if (type === CONSUMPTION_TYPES.BULK) {
    const thicknessM = num(input.thicknessCm) / 100;
    const serviceVolume = num(input.serviceVolumeM3) > 0
      ? num(input.serviceVolumeM3)
      : num(input.areaM2) * thicknessM;
    const requiredM3 = serviceVolume * config.consumptionPerServiceVolume * waste;
    let purchaseQuantity = requiredM3;
    let purchaseUnitLabel = 'm³';
    let countablePurchase = false;
    let conversionText = '';

    if (config.purchaseUnit === 'saco' && config.volumePerBagM3 > 0) {
      purchaseQuantity = ceilPurchase(requiredM3 / config.volumePerBagM3);
      purchaseUnitLabel = 'saco';
      countablePurchase = true;
      conversionText = ` ÷ ${formatCalcNumber(config.volumePerBagM3, 3)} m³ por saco`;
    } else if (config.purchaseUnit === 'tonelada' && config.densityKgPerM3 > 0) {
      purchaseQuantity = (requiredM3 * config.densityKgPerM3) / 1000;
      purchaseUnitLabel = 'tonelada';
      conversionText = ` × ${formatCalcNumber(config.densityKgPerM3, 0)} kg/m³`;
    }

    return finish({
      serviceQuantity: round4(serviceVolume),
      serviceUnit: 'm³',
      requiredQuantity: requiredM3,
      requiredUnitLabel: 'm³',
      purchaseQuantity,
      purchaseUnitLabel,
      countablePurchase,
      explanation: `${formatCalcNumber(serviceVolume, 3)} m³ de serviço × ${formatCalcNumber(config.consumptionPerServiceVolume, 3)} m³/m³${wasteText} = ${formatCalcNumber(requiredM3, 3)} m³${conversionText} → ${formatCalcNumber(purchaseQuantity, countablePurchase ? 0 : 3)} ${purchaseUnitLabel}`,
    });
  }

  if (type === CONSUMPTION_TYPES.PACKAGE_YIELD) {
    const area = num(input.areaM2);
    const exact = config.yieldM2PerPackage > 0
      ? (area / config.yieldM2PerPackage) * waste
      : 0;
    const packages = ceilPurchase(exact);
    return finish({
      serviceQuantity: area,
      serviceUnit: 'm²',
      requiredQuantity: exact,
      requiredUnitLabel: config.packageLabel,
      purchaseQuantity: packages,
      purchaseUnitLabel: config.packageLabel,
      countablePurchase: true,
      explanation: `${formatCalcNumber(area)} m² ÷ ${formatCalcNumber(config.yieldM2PerPackage)} m² por ${config.packageLabel}${wasteText} = ${formatCalcNumber(exact)} → ${packages} ${config.packageLabel}(s)`,
    });
  }

  if (type === CONSUMPTION_TYPES.LINEAR) {
    const serviceLength = num(input.serviceLengthM);
    const requiredMeters = serviceLength * config.metersPerServiceMeter * waste;
    const byBar = config.barLengthM > 0 && config.purchaseUnit === 'barra';
    const purchaseQuantity = byBar
      ? ceilPurchase(requiredMeters / config.barLengthM)
      : requiredMeters;
    return finish({
      serviceQuantity: serviceLength,
      serviceUnit: 'm',
      requiredQuantity: requiredMeters,
      requiredUnitLabel: 'm',
      purchaseQuantity,
      purchaseUnitLabel: byBar ? 'barra' : 'm',
      countablePurchase: byBar,
      explanation: `${formatCalcNumber(serviceLength)} m × ${formatCalcNumber(config.metersPerServiceMeter)} m/m${wasteText} = ${formatCalcNumber(requiredMeters)} m${byBar ? ` ÷ barra de ${formatCalcNumber(config.barLengthM)} m → ${purchaseQuantity} barra(s)` : ''}`,
    });
  }

  // Revestimento por área (inclui materiais antigos).
  const area = num(input.areaM2);
  const unitShort = String(config.consumptionUnit || '').match(/\(([^)]+)\)/)?.[1]
    || config.consumptionUnit || 'g';
  const required = area
    * config.consumptionPerSquareMeter
    * num(config.coats, 1)
    * waste;

  // Compra: embalagem com conteúdo conhecido arredonda para cima;
  // sem conteúdo, compra direta na unidade de consumo.
  const content = num(config.purchaseContentQuantity);
  const countablePurchase = content > 0;
  const purchaseQuantity = countablePurchase
    ? ceilPurchase(required / content)
    : required;

  return finish({
    serviceQuantity: area,
    serviceUnit: 'm²',
    requiredQuantity: required,
    requiredUnitLabel: unitShort,
    purchaseQuantity,
    purchaseUnitLabel: countablePurchase
      ? (config.purchaseUnit || 'unidade')
      : unitShort,
    countablePurchase,
    explanation: `${formatCalcNumber(area)} m² × ${formatCalcNumber(config.consumptionPerSquareMeter, 3)} ${unitShort}/m²${config.coats > 1 ? ` × ${formatCalcNumber(config.coats, 0)} demãos` : ''}${wasteText} = ${formatCalcNumber(required)} ${unitShort}${countablePurchase ? ` ÷ ${formatCalcNumber(content)} ${unitShort} por ${config.purchaseUnit || 'unidade'} → ${purchaseQuantity} ${config.purchaseUnit || 'unidade'}(s)` : ''}`,
  });
};
