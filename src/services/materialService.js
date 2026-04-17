// src/services/materialService.js
import AsyncStorage from '@react-native-async-storage/async-storage';
import { generateId } from '../utils/helpers';

const MATERIALS_KEY = '@gestor_obras:materials';

export const materialService = {
  /** Carrega todos os materiais */
  getMaterials: async () => {
    try {
      const data = await AsyncStorage.getItem(MATERIALS_KEY);
      return data ? JSON.parse(data) : [];
    } catch (error) {
      console.error('[MaterialService] Erro ao carregar materiais:', error);
      return [];
    }
  },

  /** Salva um novo material */
  saveMaterial: async (materialData) => {
    try {
      const materials = await materialService.getMaterials();
      const newMaterial = {
        id: generateId(),
        name:  materialData.name?.trim() || '',
        unit:  materialData.unit?.trim() || '',
        price: parseFloat(materialData.price) || 0,
        image: materialData.image ?? null,
        createdAt: new Date().toISOString(),
      };
      await AsyncStorage.setItem(MATERIALS_KEY, JSON.stringify([...materials, newMaterial]));
      return newMaterial;
    } catch (error) {
      console.error('[MaterialService] Erro ao salvar material:', error);
      throw error;
    }
  },

  /** Remove um material pelo id */
  deleteMaterial: async (id) => {
    try {
      const materials = await materialService.getMaterials();
      await AsyncStorage.setItem(
        MATERIALS_KEY,
        JSON.stringify(materials.filter((m) => m.id !== id))
      );
      return true;
    } catch (error) {
      console.error('[MaterialService] Erro ao apagar material:', error);
      throw error;
    }
  },
};
