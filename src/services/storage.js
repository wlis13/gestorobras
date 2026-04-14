// src/services/storage.js
import AsyncStorage from '@react-native-async-storage/async-storage';

const OBRAS_KEY = '@gestor_obras:obras';

export const storageService = {
  /**
   * Carrega todas as obras do armazenamento local
   * Retorna array vazio se não houver dados
   */
  getObras: async () => {
    try {
      const data = await AsyncStorage.getItem(OBRAS_KEY);
      return data ? JSON.parse(data) : [];
    } catch (error) {
      console.error('[Storage] Erro ao carregar obras:', error);
      return [];
    }
  },

  /**
   * Salva o array completo de obras no armazenamento local
   */
  saveObras: async (obras) => {
    try {
      await AsyncStorage.setItem(OBRAS_KEY, JSON.stringify(obras));
      return true;
    } catch (error) {
      console.error('[Storage] Erro ao salvar obras:', error);
      return false;
    }
  },

  /**
   * Remove todos os dados (útil para testes / reset do app)
   */
  clearAll: async () => {
    try {
      await AsyncStorage.removeItem(OBRAS_KEY);
      return true;
    } catch (error) {
      console.error('[Storage] Erro ao limpar dados:', error);
      return false;
    }
  },
};