// src/services/obraService.js
import { storageService } from './storage';
import { materialService } from './materialService';
import {
  generateId,
  normalizeStatus,
  resolveLegacyManualStatus,
  resolveStatus,
} from '../utils/helpers';
import {
  buildPurchaseMetricsInputForCalculation,
  calculateMaterialQuantity,
  calculatePurchaseMetrics,
  CONSUMPTION_UNITS,
  inferPurchaseType,
  ensurePositiveNumber,
  getDensityKgPerLiter,
  normalizeMaterialUnit,
  normalizePurchaseType,
  parseNumericInput,
  resolveQuantityDisplayUnit,
} from '../utils/materials';
import { normalizeServiceItems, servicesToDescription } from '../utils/services';
import { normalizeToolItems } from '../utils/tools';
import {
  calculateConsumption,
  normalizeConsumptionProfile,
} from '../utils/materialConsumption';

const normalizeText = (value) => (value ?? '').toString().trim().toLowerCase();

const ensureArray = (value) => (Array.isArray(value) ? value : []);

const hasValue = (value) => value !== null && value !== undefined;

const normalizeAreaValue = (value) => parseNumericInput(value);

const normalizeApplicationAreaUnit = (unit) => (
  ['m2', 'm3', 'ml'].includes(unit) ? unit : 'm2'
);

const haveServicesChanged = (currentServices, normalizedServices) => {
  if (!Array.isArray(currentServices)) return normalizedServices.length > 0;
  if (currentServices.length !== normalizedServices.length) return true;

  return normalizedServices.some((service, index) => {
    const current = currentServices[index] ?? {};
    return (
      (current.id ?? '') !== service.id ||
      (current.title ?? current.description ?? current.text ?? '') !== service.title ||
      Boolean(current.completed) !== service.completed
    );
  });
};

const getConsumptionUnit = (material) =>
  normalizeMaterialUnit(material?.consumptionUnit ?? material?.unit);

const getPurchaseUnit = (material) =>
  normalizeMaterialUnit(material?.purchaseUnit ?? material?.unit);

const getPurchaseType = (material) =>
  inferPurchaseType({
    purchaseType: material?.purchaseType,
    purchaseUnit: material?.purchaseUnit ?? material?.unit,
    purchaseUnitQuantity: material?.purchaseUnitQuantity,
  });

const normalizeObraMaterialShape = (material) => ({
  id: material?.id,
  materialId: material?.materialId ?? null,
  name: material?.name?.trim() || '',
  densityKgPerLiter: getDensityKgPerLiter(material?.densityKgPerLiter, 1),
  applicationAreaM2: hasValue(material?.applicationAreaM2)
    ? normalizeAreaValue(material.applicationAreaM2)
    : null,
  applicationAreaUnit: normalizeApplicationAreaUnit(material?.applicationAreaUnit),
  consumptionPerSquareMeter: parseNumericInput(material?.consumptionPerSquareMeter),
  consumptionUnit: getConsumptionUnit(material),
  purchaseType: getPurchaseType(material),
  purchaseUnitQuantity: ensurePositiveNumber(material?.purchaseUnitQuantity, 1),
  purchaseUnitKgQuantity: hasValue(material?.purchaseUnitKgQuantity)
    ? parseNumericInput(material.purchaseUnitKgQuantity)
    : null,
  purchaseUnitLinearMeterQuantity: hasValue(material?.purchaseUnitLinearMeterQuantity)
    ? parseNumericInput(material.purchaseUnitLinearMeterQuantity)
    : null,
  purchaseUnit: getPurchaseUnit(material),
  purchasePrice: parseNumericInput(material?.purchasePrice ?? material?.price),
  requiredQuantity: parseNumericInput(material?.requiredQuantity ?? material?.quantity),
  quantityDisplayUnit: material?.quantityDisplayUnit ?? null,
  calculatedAreaM2: hasValue(material?.calculatedAreaM2)
    ? normalizeAreaValue(material.calculatedAreaM2)
    : null,
  image: material?.image ?? null,
  technicalSheetFile: material?.technicalSheetFile?.uri
    ? {
      uri: material.technicalSheetFile.uri,
      name: material.technicalSheetFile.name || 'Ficha tecnica.pdf',
      mimeType: material.technicalSheetFile.mimeType || 'application/pdf',
      size: parseNumericInput(material.technicalSheetFile.size),
    }
    : null,
  technicalSheetLink: material?.technicalSheetLink?.trim() || '',
  consumptionProfile: material?.consumptionProfile || material?.consumptionType
    ? normalizeConsumptionProfile(material)
    : null,
  consumptionType: material?.consumptionProfile || material?.consumptionType
    ? normalizeConsumptionProfile(material).type
    : null,
  consumptionConfig: material?.consumptionProfile || material?.consumptionType
    ? normalizeConsumptionProfile(material).config
    : null,
  serviceInput: material?.serviceInput && typeof material.serviceInput === 'object'
    ? material.serviceInput
    : null,
  calculationExplanation: material?.calculationExplanation || '',
  purchaseUnitLabel: material?.purchaseUnitLabel || '',
  requiredUnitLabel: material?.requiredUnitLabel || '',
});

// Material com perfil de consumo: a conta segue o tipo (placa, granel,
// embalagem, comprimento ou revestimento), não a fórmula antiga por m².
const buildTypedConsumptionMetrics = (material, calculationAreaM2, purchasePrice) => {
  if (!material?.consumptionProfile && !material?.consumptionType) return null;
  const serviceInput = material.serviceInput || {};
  const input = {
    areaM2: serviceInput.areaM2 ?? calculationAreaM2,
    serviceVolumeM3: serviceInput.serviceVolumeM3
      ?? (material.applicationAreaUnit === 'm3' ? calculationAreaM2 : 0),
    thicknessCm: serviceInput.thicknessCm ?? 0,
    serviceLengthM: serviceInput.serviceLengthM
      ?? (material.applicationAreaUnit === 'ml' ? calculationAreaM2 : 0),
  };
  const result = calculateConsumption({
    material,
    input,
    purchasePrice: purchasePrice ?? material.purchasePrice,
  });
  return {
    result,
    requiredQuantity: result.requiredQuantity,
    requiredQuantityInPurchaseUnit: result.purchaseQuantity,
    purchaseUnitsNeeded: result.countablePurchase ? result.purchaseQuantity : null,
    totalCost: result.totalCost,
    calculationExplanation: result.explanation,
    purchaseUnitLabel: result.purchaseUnitLabel,
    requiredUnitLabel: result.requiredUnitLabel,
    serviceInput: input,
  };
};

const matchCatalogMaterial = (obraMaterial, catalogMaterials) => {
  if (obraMaterial?.materialId) {
    return catalogMaterials.find((item) => item.id === obraMaterial.materialId) || null;
  }

  const name = normalizeText(obraMaterial?.name);

  if (!name) return null;

  return catalogMaterials.find((item) => normalizeText(item.name) === name) || null;
};

const syncObraMaterialWithCatalog = (
  obraMaterial,
  catalogMaterials,
  totalAreaM2,
  options = {}
) => {
  const catalogMaterial = matchCatalogMaterial(obraMaterial, catalogMaterials);
  if (!catalogMaterial) return null;

  const currentMaterial = normalizeObraMaterialShape(obraMaterial);
  const normalizedObraArea = normalizeAreaValue(totalAreaM2);
  const normalizedApplicationArea = parseNumericInput(currentMaterial.applicationAreaM2) > 0
    ? normalizeAreaValue(currentMaterial.applicationAreaM2)
    : null;
  const calculationAreaM2 = normalizedApplicationArea ?? normalizedObraArea;
  const resolvedPurchaseUnit = normalizeMaterialUnit(
    currentMaterial.purchaseUnit || catalogMaterial?.purchaseUnit
  );
  const resolvedPurchaseType = normalizePurchaseType(
    currentMaterial.purchaseType ||
    inferPurchaseType({
      purchaseType: catalogMaterial?.purchaseType,
      purchaseUnit: resolvedPurchaseUnit,
      purchaseUnitQuantity: currentMaterial.purchaseUnitQuantity || catalogMaterial?.purchaseUnitQuantity,
    })
  );
  const resolvedPurchaseUnitQuantity = (
    parseNumericInput(currentMaterial.purchaseUnitQuantity) > 0
      ? parseNumericInput(currentMaterial.purchaseUnitQuantity)
      : ensurePositiveNumber(catalogMaterial?.purchaseUnitQuantity, 1)
  );
  const resolvedPurchasePrice = (
    parseNumericInput(currentMaterial.purchasePrice) > 0
      ? parseNumericInput(currentMaterial.purchasePrice)
      : parseNumericInput(catalogMaterial?.purchasePrice)
  );
  const fallbackConsumptionUnit = normalizeMaterialUnit(
    (!['UN', 'sacos'].includes(resolvedPurchaseUnit)
      ? resolvedPurchaseUnit
      : CONSUMPTION_UNITS[0])
  );
  const normalizedConsumption = parseNumericInput(currentMaterial.consumptionPerSquareMeter);
  const normalizedConsumptionUnit = currentMaterial.consumptionUnit || fallbackConsumptionUnit;
  const resolvedDensityKgPerLiter = hasValue(obraMaterial?.densityKgPerLiter)
    ? getDensityKgPerLiter(currentMaterial.densityKgPerLiter, 1)
    : getDensityKgPerLiter(catalogMaterial?.densityKgPerLiter, 1);
  const normalizedRequiredQuantity = parseNumericInput(currentMaterial.requiredQuantity);
  const hasCalculationSnapshot = hasValue(currentMaterial.calculatedAreaM2);
  const previousArea = normalizeAreaValue(currentMaterial.calculatedAreaM2);
  const isRequiredQuantityMissing =
    !hasValue(obraMaterial?.requiredQuantity) &&
    !hasValue(obraMaterial?.quantity);

  const shouldRecalculate =
    options.forceRecalculate ||
    (hasCalculationSnapshot && previousArea !== calculationAreaM2);

  const shouldUseCalculatedRequiredQuantity =
    shouldRecalculate ||
    isRequiredQuantityMissing ||
    (
      options.useCalculatedQuantityWhenMissing &&
      isRequiredQuantityMissing
    );

  const requiredQuantity = shouldUseCalculatedRequiredQuantity
    ? calculateMaterialQuantity(calculationAreaM2, normalizedConsumption)
    : normalizedRequiredQuantity;
  const typedMaterial = currentMaterial.consumptionProfile
    ? currentMaterial
    : catalogMaterial?.consumptionProfile
      ? { ...currentMaterial, consumptionProfile: catalogMaterial.consumptionProfile }
      : currentMaterial;
  const typedMetrics = buildTypedConsumptionMetrics(
    typedMaterial,
    calculationAreaM2,
    resolvedPurchasePrice
  );
  const metrics = typedMetrics || calculatePurchaseMetrics(buildPurchaseMetricsInputForCalculation({
    totalAreaM2: calculationAreaM2,
    consumptionPerSquareMeter: normalizedConsumption,
    consumptionUnit: normalizedConsumptionUnit,
    densityKgPerLiter: resolvedDensityKgPerLiter,
    purchaseType: resolvedPurchaseType,
    purchaseUnitQuantity: resolvedPurchaseUnitQuantity,
    purchaseUnitKgQuantity: currentMaterial.purchaseUnitKgQuantity,
    purchaseUnitLinearMeterQuantity: currentMaterial.purchaseUnitLinearMeterQuantity,
    purchaseUnit: resolvedPurchaseUnit,
    purchasePrice: resolvedPurchasePrice,
    requiredQuantityOverride: requiredQuantity,
  }));

  return {
    ...currentMaterial,
    materialId: catalogMaterial.id,
    name: catalogMaterial.name,
    densityKgPerLiter: resolvedDensityKgPerLiter,
    applicationAreaM2: normalizedApplicationArea,
    consumptionPerSquareMeter: normalizedConsumption,
    consumptionUnit: normalizedConsumptionUnit,
    purchaseType: resolvedPurchaseType,
    purchaseUnitQuantity: resolvedPurchaseUnitQuantity,
    purchaseUnitKgQuantity: currentMaterial.purchaseUnitKgQuantity,
    purchaseUnitLinearMeterQuantity: currentMaterial.purchaseUnitLinearMeterQuantity,
    purchaseUnit: resolvedPurchaseUnit,
    purchasePrice: resolvedPurchasePrice,
    image: catalogMaterial.image ?? null,
    technicalSheetFile: catalogMaterial.technicalSheetFile ?? null,
    technicalSheetLink: catalogMaterial.technicalSheetLink ?? '',
    requiredQuantity: typedMetrics ? typedMetrics.requiredQuantity : requiredQuantity,
    requiredQuantityInPurchaseUnit: metrics.requiredQuantityInPurchaseUnit,
    purchaseUnitsNeeded: metrics.purchaseUnitsNeeded,
    totalCost: metrics.totalCost,
    consumptionProfile: typedMaterial.consumptionProfile || null,
    consumptionType: typedMaterial.consumptionProfile
      ? normalizeConsumptionProfile(typedMaterial).type
      : null,
    consumptionConfig: typedMaterial.consumptionProfile
      ? normalizeConsumptionProfile(typedMaterial).config
      : null,
    serviceInput: typedMetrics ? typedMetrics.serviceInput : currentMaterial.serviceInput,
    calculationExplanation: typedMetrics
      ? typedMetrics.calculationExplanation
      : currentMaterial.calculationExplanation,
    purchaseUnitLabel: typedMetrics
      ? typedMetrics.purchaseUnitLabel
      : currentMaterial.purchaseUnitLabel,
    requiredUnitLabel: typedMetrics
      ? typedMetrics.requiredUnitLabel
      : currentMaterial.requiredUnitLabel,
    calculatedAreaM2: calculationAreaM2,
    quantityDisplayUnit: resolveQuantityDisplayUnit(
      normalizedConsumptionUnit,
      resolvedPurchaseUnit,
      obraMaterial.quantityDisplayUnit
    ),
  };
};

const hasMaterialSnapshotChanged = (currentMaterial, syncedMaterial) => (
  normalizeText(currentMaterial.materialId) !== normalizeText(syncedMaterial.materialId) ||
  (currentMaterial.name ?? '') !== (syncedMaterial.name ?? '') ||
  parseNumericInput(currentMaterial.densityKgPerLiter) !== parseNumericInput(syncedMaterial.densityKgPerLiter) ||
  normalizePurchaseType(currentMaterial.purchaseType) !== normalizePurchaseType(syncedMaterial.purchaseType) ||
  normalizeMaterialUnit(currentMaterial.consumptionUnit) !== normalizeMaterialUnit(syncedMaterial.consumptionUnit) ||
  normalizeMaterialUnit(currentMaterial.purchaseUnit) !== normalizeMaterialUnit(syncedMaterial.purchaseUnit) ||
  parseNumericInput(currentMaterial.purchaseUnitQuantity) !== parseNumericInput(syncedMaterial.purchaseUnitQuantity) ||
  parseNumericInput(currentMaterial.purchaseUnitKgQuantity) !== parseNumericInput(syncedMaterial.purchaseUnitKgQuantity) ||
  parseNumericInput(currentMaterial.purchaseUnitLinearMeterQuantity) !== parseNumericInput(syncedMaterial.purchaseUnitLinearMeterQuantity) ||
  parseNumericInput(currentMaterial.purchasePrice) !== parseNumericInput(syncedMaterial.purchasePrice) ||
  parseNumericInput(currentMaterial.requiredQuantity) !== parseNumericInput(syncedMaterial.requiredQuantity) ||
  parseNumericInput(currentMaterial.requiredQuantityInPurchaseUnit) !== parseNumericInput(syncedMaterial.requiredQuantityInPurchaseUnit) ||
  parseNumericInput(currentMaterial.purchaseUnitsNeeded) !== parseNumericInput(syncedMaterial.purchaseUnitsNeeded) ||
  parseNumericInput(currentMaterial.totalCost) !== parseNumericInput(syncedMaterial.totalCost) ||
  parseNumericInput(currentMaterial.consumptionPerSquareMeter) !== parseNumericInput(syncedMaterial.consumptionPerSquareMeter) ||
  (currentMaterial.applicationAreaUnit ?? 'm2') !== (syncedMaterial.applicationAreaUnit ?? 'm2') ||
  normalizeAreaValue(currentMaterial.applicationAreaM2) !== normalizeAreaValue(syncedMaterial.applicationAreaM2) ||
  normalizeAreaValue(currentMaterial.calculatedAreaM2) !== normalizeAreaValue(syncedMaterial.calculatedAreaM2) ||
  (currentMaterial.quantityDisplayUnit ?? '') !== (syncedMaterial.quantityDisplayUnit ?? '') ||
  (currentMaterial.image ?? null) !== (syncedMaterial.image ?? null) ||
  (currentMaterial.technicalSheetFile?.uri ?? null) !== (syncedMaterial.technicalSheetFile?.uri ?? null) ||
  (currentMaterial.technicalSheetFile?.name ?? '') !== (syncedMaterial.technicalSheetFile?.name ?? '') ||
  (currentMaterial.technicalSheetLink ?? '') !== (syncedMaterial.technicalSheetLink ?? '') ||
  JSON.stringify(currentMaterial.consumptionProfile ?? null)
    !== JSON.stringify(syncedMaterial.consumptionProfile ?? null) ||
  (currentMaterial.calculationExplanation ?? '')
    !== (syncedMaterial.calculationExplanation ?? '')
);

const normalizeObra = (obra, catalogMaterials) => {
  const documents = ensureArray(obra.documents);
  const activities = ensureArray(obra.activities);
  const photos = ensureArray(obra.photos);
  const services = normalizeServiceItems(obra.services, obra.description);
  const tools = normalizeToolItems(obra.tools);
  const originalMaterials = ensureArray(obra.materials);
  const totalAreaM2 = normalizeAreaValue(obra.totalAreaM2);
  const manualStatus = resolveLegacyManualStatus(
    obra.manualStatus,
    obra.status,
    obra.startDate,
    obra.endDate
  );

  let materialsChanged = !Array.isArray(obra.materials);
  const materials = [];

  originalMaterials.forEach((material) => {
    const syncedMaterial = syncObraMaterialWithCatalog(material, catalogMaterials, totalAreaM2);

    if (!syncedMaterial) {
      materialsChanged = true;
      return;
    }

    if (hasMaterialSnapshotChanged(material, syncedMaterial)) {
      materialsChanged = true;
    }

    materials.push(syncedMaterial);
  });

  const status = resolveStatus(obra.startDate, obra.endDate, manualStatus);
  const changed = (
    documents !== obra.documents ||
    activities !== obra.activities ||
    photos !== obra.photos ||
    haveServicesChanged(obra.services, services) ||
    JSON.stringify(tools) !== JSON.stringify(normalizeToolItems(obra.tools)) ||
    !Array.isArray(obra.tools) ||
    servicesToDescription(services) !== (obra.description ?? '') ||
    totalAreaM2 !== obra.totalAreaM2 ||
    materialsChanged ||
    materials.length !== originalMaterials.length ||
    manualStatus !== (obra.manualStatus ?? null) ||
    status !== obra.status
  );

  if (!changed) return obra;

  return {
    ...obra,
    manualStatus,
    status,
    totalAreaM2,
    documents,
    activities,
    photos,
    services,
    tools,
    description: servicesToDescription(services),
    materials,
    updatedAt: new Date().toISOString(),
  };
};

const loadNormalizedData = async () => {
  const [storedObras, catalogMaterials] = await Promise.all([
    storageService.getObras(),
    materialService.getMaterials(),
  ]);

  let changed = false;
  const obras = storedObras.map((obra) => {
    const normalizedObra = normalizeObra(obra, catalogMaterials);
    if (normalizedObra !== obra) changed = true;
    return normalizedObra;
  });

  if (changed) {
    await storageService.saveObras(obras);
  }

  return { obras, catalogMaterials };
};

export const obraService = {
  /** Carrega obras normalizadas com status e materiais sincronizados */
  getObras: async () => {
    const { obras } = await loadNormalizedData();
    return obras;
  },

  /** Cria uma nova obra e salva no storage */
  createObra: async (obraData) => {
    const { obras } = await loadNormalizedData();
    const startDate = obraData.startDate || new Date().toISOString();
    const endDate = obraData.endDate || null;
    const manualStatus = normalizeStatus(obraData.manualStatus);
    const services = normalizeServiceItems(obraData.services, obraData.description);
    const tools = normalizeToolItems(obraData.tools);
    const newObra = {
      id: generateId(),
      // Empresa dona da obra (multi-empresa); null = comportamento legado.
      // normalizeObra usa spread, entao o campo e preservado nas leituras.
      companyId: obraData.companyId || null,
      name: obraData.name?.trim() || '',
      client: obraData.client?.trim() || '',
      description: servicesToDescription(services),
      services,
      tools,
      address: obraData.address?.trim() || '',
      totalAreaM2: normalizeAreaValue(obraData.totalAreaM2),
      manualStatus,
      status: resolveStatus(startDate, endDate, manualStatus),
      startDate,
      endDate,
      documents: [],
      activities: [],
      photos: [],
      materials: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    await storageService.saveObras([...obras, newObra]);
    return newObra;
  },

  /** Atualiza campos de uma obra existente */
  updateObra: async (id, updates) => {
    const { obras, catalogMaterials } = await loadNormalizedData();
    let updatedObra = null;

    const updatedObras = obras.map((obra) => {
      if (obra.id !== id) return obra;

      updatedObra = normalizeObra(
        { ...obra, ...updates, updatedAt: new Date().toISOString() },
        catalogMaterials
      );

      return updatedObra;
    });

    await storageService.saveObras(updatedObras);
    return updatedObra;
  },

  /** Remove uma obra pelo id */
  deleteObra: async (id) => {
    const { obras } = await loadNormalizedData();
    await storageService.saveObras(obras.filter((o) => o.id !== id));
    return true;
  },

  /** Adiciona um documento a uma obra */
  addDocument: async (obraId, document) => {
    const { obras } = await loadNormalizedData();
    const updated = obras.map((obra) =>
      obra.id === obraId
        ? {
          ...obra,
          documents: [
            ...obra.documents,
            { ...document, id: generateId(), uploadedAt: new Date().toISOString() },
          ],
          updatedAt: new Date().toISOString(),
        }
        : obra
    );
    await storageService.saveObras(updated);
  },

  /** Adiciona uma atividade a uma obra */
  addActivity: async (obraId, activity) => {
    const { obras } = await loadNormalizedData();
    const updated = obras.map((obra) =>
      obra.id === obraId
        ? {
          ...obra,
          activities: [
            ...obra.activities,
            { ...activity, id: generateId(), date: new Date().toISOString() },
          ],
          updatedAt: new Date().toISOString(),
        }
        : obra
    );
    await storageService.saveObras(updated);
  },

  /** Adiciona uma foto a uma obra */
  addPhoto: async (obraId, photo) => {
    const { obras } = await loadNormalizedData();
    const updated = obras.map((obra) =>
      obra.id === obraId
        ? {
          ...obra,
          photos: [
            ...obra.photos,
            { ...photo, id: generateId(), date: new Date().toISOString() },
          ],
          updatedAt: new Date().toISOString(),
        }
        : obra
    );
    await storageService.saveObras(updated);
  },

  /** Atualiza uma atividade dentro de uma obra */
  updateActivity: async (obraId, activityId, updates) => {
    const { obras } = await loadNormalizedData();
    const updated = obras.map((obra) =>
      obra.id === obraId
        ? {
          ...obra,
          activities: obra.activities.map((a) =>
            a.id === activityId ? { ...a, ...updates } : a
          ),
          updatedAt: new Date().toISOString(),
        }
        : obra
    );
    await storageService.saveObras(updated);
  },

  /** Remove uma atividade de uma obra */
  removeActivity: async (obraId, activityId) => {
    const { obras } = await loadNormalizedData();
    const updated = obras.map((obra) =>
      obra.id === obraId
        ? {
          ...obra,
          activities: obra.activities.filter((a) => a.id !== activityId),
          updatedAt: new Date().toISOString(),
        }
        : obra
    );
    await storageService.saveObras(updated);
  },

  /** Atualiza uma foto dentro de uma obra */
  updatePhoto: async (obraId, photoId, updates) => {
    const { obras } = await loadNormalizedData();
    const updated = obras.map((obra) =>
      obra.id === obraId
        ? {
          ...obra,
          photos: obra.photos.map((p) =>
            p.id === photoId ? { ...p, ...updates } : p
          ),
          updatedAt: new Date().toISOString(),
        }
        : obra
    );
    await storageService.saveObras(updated);
  },

  /** Remove uma foto de uma obra */
  removePhoto: async (obraId, photoId) => {
    const { obras } = await loadNormalizedData();
    const updated = obras.map((obra) =>
      obra.id === obraId
        ? {
          ...obra,
          photos: obra.photos.filter((p) => p.id !== photoId),
          updatedAt: new Date().toISOString(),
        }
        : obra
    );
    await storageService.saveObras(updated);
  },

  /** Atualiza um documento dentro de uma obra */
  updateDocument: async (obraId, documentId, updates) => {
    const { obras } = await loadNormalizedData();
    const updated = obras.map((obra) =>
      obra.id === obraId
        ? {
          ...obra,
          documents: obra.documents.map((d) =>
            d.id === documentId ? { ...d, ...updates } : d
          ),
          updatedAt: new Date().toISOString(),
        }
        : obra
    );
    await storageService.saveObras(updated);
  },

  /** Remove um documento de uma obra */
  removeDocument: async (obraId, documentId) => {
    const { obras } = await loadNormalizedData();
    const updated = obras.map((obra) =>
      obra.id === obraId
        ? {
          ...obra,
          documents: obra.documents.filter((d) => d.id !== documentId),
          updatedAt: new Date().toISOString(),
        }
        : obra
    );
    await storageService.saveObras(updated);
  },

  /** Adiciona um material a uma obra */
  addMaterial: async (obraId, material) => {
    const { obras, catalogMaterials } = await loadNormalizedData();
    const materialId = generateId();
    const updated = obras.map((obra) =>
      obra.id === obraId
        ? {
          ...obra,
          materials: [
            ...obra.materials,
            syncObraMaterialWithCatalog(
              { ...material, id: materialId, image: material.image ?? null },
              catalogMaterials,
              obra.totalAreaM2,
              { useCalculatedQuantityWhenMissing: true }
            ) ?? (() => {
              const fallbackMaterial = normalizeObraMaterialShape({
                ...material,
                id: materialId,
                image: material.image ?? null,
              });
              const calculationAreaM2 = fallbackMaterial.applicationAreaM2 ?? normalizeAreaValue(obra.totalAreaM2);
              const requiredQuantityOverride = hasValue(material.requiredQuantity) || hasValue(material.quantity)
                ? (material.requiredQuantity ?? material.quantity)
                : null;
              const metrics = buildTypedConsumptionMetrics(
                fallbackMaterial,
                calculationAreaM2,
                fallbackMaterial.purchasePrice
              ) || calculatePurchaseMetrics(buildPurchaseMetricsInputForCalculation({
                totalAreaM2: calculationAreaM2,
                consumptionPerSquareMeter: fallbackMaterial.consumptionPerSquareMeter,
                consumptionUnit: fallbackMaterial.consumptionUnit,
                densityKgPerLiter: fallbackMaterial.densityKgPerLiter,
                purchaseType: fallbackMaterial.purchaseType,
                purchaseUnitQuantity: fallbackMaterial.purchaseUnitQuantity,
                purchaseUnitKgQuantity: fallbackMaterial.purchaseUnitKgQuantity,
                purchaseUnitLinearMeterQuantity: fallbackMaterial.purchaseUnitLinearMeterQuantity,
                purchaseUnit: fallbackMaterial.purchaseUnit,
                purchasePrice: fallbackMaterial.purchasePrice,
                requiredQuantityOverride,
              }));

              return {
                ...fallbackMaterial,
                requiredQuantity: requiredQuantityOverride === null
                  ? calculateMaterialQuantity(
                    calculationAreaM2,
                    fallbackMaterial.consumptionPerSquareMeter
                  )
                  : parseNumericInput(requiredQuantityOverride),
                requiredQuantityInPurchaseUnit: metrics.requiredQuantityInPurchaseUnit,
                purchaseUnitsNeeded: metrics.purchaseUnitsNeeded,
                totalCost: metrics.totalCost,
                calculatedAreaM2: calculationAreaM2,
                quantityDisplayUnit: resolveQuantityDisplayUnit(
                  fallbackMaterial.consumptionUnit,
                  fallbackMaterial.purchaseUnit,
                  fallbackMaterial.quantityDisplayUnit
                ),
              };
            })(),
          ],
          updatedAt: new Date().toISOString(),
        }
        : obra
    );
    await storageService.saveObras(updated);
  },

  /** Atualiza um material dentro de uma obra */
  updateMaterial: async (obraId, materialId, updates) => {
    const { obras, catalogMaterials } = await loadNormalizedData();
    const updated = obras.map((obra) =>
      obra.id === obraId
        ? {
          ...obra,
          materials: obra.materials.map((m) =>
            m.id === materialId
              ? (
                syncObraMaterialWithCatalog(
                  { ...m, ...updates, image: m.image ?? null },
                  catalogMaterials,
                  obra.totalAreaM2
                ) ?? (() => {
                  const mergedMaterial = normalizeObraMaterialShape({
                    ...m,
                    ...updates,
                    image: m.image ?? null,
                  });
                  const calculationAreaM2 = mergedMaterial.applicationAreaM2 ?? normalizeAreaValue(obra.totalAreaM2);
                  const requiredQuantityOverride = hasValue(updates.requiredQuantity) || hasValue(updates.quantity)
                    ? (updates.requiredQuantity ?? updates.quantity)
                    : mergedMaterial.requiredQuantity;
                  const metrics = buildTypedConsumptionMetrics(
                    mergedMaterial,
                    calculationAreaM2,
                    mergedMaterial.purchasePrice
                  ) || calculatePurchaseMetrics(buildPurchaseMetricsInputForCalculation({
                    totalAreaM2: calculationAreaM2,
                    consumptionPerSquareMeter: mergedMaterial.consumptionPerSquareMeter,
                    consumptionUnit: mergedMaterial.consumptionUnit,
                    densityKgPerLiter: mergedMaterial.densityKgPerLiter,
                    purchaseType: mergedMaterial.purchaseType,
                    purchaseUnitQuantity: mergedMaterial.purchaseUnitQuantity,
                    purchaseUnitKgQuantity: mergedMaterial.purchaseUnitKgQuantity,
                    purchaseUnitLinearMeterQuantity: mergedMaterial.purchaseUnitLinearMeterQuantity,
                    purchaseUnit: mergedMaterial.purchaseUnit,
                    purchasePrice: mergedMaterial.purchasePrice,
                    requiredQuantityOverride,
                  }));

                  return {
                    ...mergedMaterial,
                    requiredQuantity: parseNumericInput(requiredQuantityOverride),
                    requiredQuantityInPurchaseUnit: metrics.requiredQuantityInPurchaseUnit,
                    purchaseUnitsNeeded: metrics.purchaseUnitsNeeded,
                    totalCost: metrics.totalCost,
                    calculatedAreaM2: hasValue(updates.calculatedAreaM2)
                      ? normalizeAreaValue(updates.calculatedAreaM2)
                      : calculationAreaM2,
                    quantityDisplayUnit: resolveQuantityDisplayUnit(
                      mergedMaterial.consumptionUnit,
                      mergedMaterial.purchaseUnit,
                      hasValue(updates.quantityDisplayUnit)
                        ? updates.quantityDisplayUnit
                        : m.quantityDisplayUnit
                    ),
                    image: m.image ?? null,
                  };
                })()
              )
              : m
          ),
          updatedAt: new Date().toISOString(),
        }
        : obra
    );
    await storageService.saveObras(updated);
  },

  /** Remove um material de uma obra */
  removeMaterial: async (obraId, materialId) => {
    const { obras } = await loadNormalizedData();
    const updated = obras.map((obra) =>
      obra.id === obraId
        ? {
          ...obra,
          materials: obra.materials.filter((m) => m.id !== materialId),
          updatedAt: new Date().toISOString(),
        }
        : obra
    );
    await storageService.saveObras(updated);
  },
};
