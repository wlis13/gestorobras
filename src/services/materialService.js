// src/services/materialService.js
import AsyncStorage from '@react-native-async-storage/async-storage';
import { generateId } from '../utils/helpers';
import {
  CONSUMPTION_UNITS,
  DIRECT_PURCHASE_TYPE,
  ensurePositiveNumber,
  inferPurchaseType,
  normalizeMaterialUnit,
  normalizePurchaseType,
  parseNumericInput,
} from '../utils/materials';
import { GLOBAL_NAVY_SOURCE, mergeGlobalNavyMaterials } from './globalNavyMaterials';

const MATERIALS_KEY = '@gestor_obras:materials';

const normalizeStoredMaterial = (material) => {
  const legacyUnit = normalizeMaterialUnit(material?.unit);
  const purchaseUnit = normalizeMaterialUnit(
    material?.purchaseUnit || legacyUnit
  );
  const purchaseType = inferPurchaseType({
    purchaseType: material?.purchaseType,
    purchaseUnit,
    purchaseUnitQuantity: material?.purchaseUnitQuantity,
  });
  const normalizedPurchaseType = normalizePurchaseType(purchaseType) || DIRECT_PURCHASE_TYPE;
  const technicalSheetFile = material?.technicalSheetFile?.uri
    ? {
      uri: material.technicalSheetFile.uri,
      name: material.technicalSheetFile.name || 'Ficha tecnica.pdf',
      mimeType: material.technicalSheetFile.mimeType || 'application/pdf',
      size: parseNumericInput(material.technicalSheetFile.size),
    }
    : null;

  return {
    id: material?.id || generateId(),
    companyId: material?.companyId || null,
    source: material?.source || null,
    sourceName: material?.sourceName || null,
    externalId: material?.externalId ?? null,
    code: material?.code?.trim?.() || '',
    name: material?.name?.trim() || '',
    description: material?.description?.trim?.() || '',
    densityKgPerLiter: ensurePositiveNumber(material?.densityKgPerLiter, 1),
    consumptionPerSquareMeter: parseNumericInput(material?.consumptionPerSquareMeter),
    consumptionUnit: normalizeMaterialUnit(material?.consumptionUnit) || CONSUMPTION_UNITS[0],
    purchaseType: normalizedPurchaseType,
    purchaseUnitQuantity: ensurePositiveNumber(material?.purchaseUnitQuantity, 1),
    purchaseUnit,
    purchasePrice: parseNumericInput(
      material?.purchasePrice ?? material?.price
    ),
    image: material?.image ?? null,
    technicalSheetFile,
    technicalSheetLink: material?.technicalSheetLink?.trim() || '',
    readOnly: Boolean(material?.readOnly || material?.source === GLOBAL_NAVY_SOURCE),
    createdAt: material?.createdAt || new Date().toISOString(),
    updatedAt: material?.updatedAt || material?.createdAt || new Date().toISOString(),
  };
};

export const materialService = {
  getMaterials: async () => {
    try {
      const data = await AsyncStorage.getItem(MATERIALS_KEY);
      const materials = data ? JSON.parse(data) : [];
      const normalizedMaterials = mergeGlobalNavyMaterials(
        materials.map(normalizeStoredMaterial)
      );

      if (JSON.stringify(materials) !== JSON.stringify(normalizedMaterials)) {
        await AsyncStorage.setItem(MATERIALS_KEY, JSON.stringify(normalizedMaterials));
      }

      return normalizedMaterials;
    } catch (error) {
      console.error('[MaterialService] Erro ao carregar materiais:', error);
      return [];
    }
  },

  saveMaterial: async (materialData) => {
    try {
      const materials = await materialService.getMaterials();
      const newMaterial = normalizeStoredMaterial({
        ...materialData,
        id: generateId(),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });

      await AsyncStorage.setItem(MATERIALS_KEY, JSON.stringify([...materials, newMaterial]));
      return newMaterial;
    } catch (error) {
      console.error('[MaterialService] Erro ao salvar material:', error);
      throw error;
    }
  },

  updateMaterial: async (id, updates) => {
    try {
      const materials = await materialService.getMaterials();
      let updatedMaterial = null;

      const updatedMaterials = materials.map((material) => {
        if (material.id !== id) return material;

        updatedMaterial = normalizeStoredMaterial({
          ...material,
          ...updates,
          updatedAt: new Date().toISOString(),
        });

        return updatedMaterial;
      });

      await AsyncStorage.setItem(MATERIALS_KEY, JSON.stringify(updatedMaterials));
      return updatedMaterial;
    } catch (error) {
      console.error('[MaterialService] Erro ao atualizar material:', error);
      throw error;
    }
  },

  deleteMaterial: async (id) => {
    try {
      const materials = await materialService.getMaterials();
      await AsyncStorage.setItem(
        MATERIALS_KEY,
        JSON.stringify(materials.filter((material) => material.id !== id))
      );
      return true;
    } catch (error) {
      console.error('[MaterialService] Erro ao apagar material:', error);
      throw error;
    }
  },
};
