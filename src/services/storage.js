// src/services/storage.js
//
// Cache local de obras, isolado por usuario + empresa (ver cacheScope.js).
// Sem escopo completo (deslogado ou sem empresa), nao le nem grava nada:
// nunca devolve o cache de outra conta que usou o mesmo aparelho.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { obrasCacheKey } from './cacheScope';

export const storageService = {
  /**
   * Carrega as obras do cache do usuario+empresa atuais.
   * Retorna array vazio se nao houver dados ou nao houver escopo.
   */
  getObras: async () => {
    const key = obrasCacheKey();
    if (!key) return [];
    try {
      const data = await AsyncStorage.getItem(key);
      const parsed = data ? JSON.parse(data) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (error) {
      console.error('[Storage] Erro ao carregar obras:', error);
      return [];
    }
  },

  /**
   * Salva o array completo de obras no cache do usuario+empresa atuais.
   * Sem escopo, recusa a escrita (retorna false).
   */
  saveObras: async (obras) => {
    const key = obrasCacheKey();
    if (!key) return false;
    try {
      await AsyncStorage.setItem(key, JSON.stringify(obras));
      return true;
    } catch (error) {
      console.error('[Storage] Erro ao salvar obras:', error);
      return false;
    }
  },

  /**
   * Remove o cache de obras do escopo atual (e a chave legada sem
   * carimbo, se ainda existir).
   */
  clearAll: async () => {
    try {
      const key = obrasCacheKey();
      const keys = ['@gestor_obras:obras'];
      if (key) keys.push(key);
      await AsyncStorage.multiRemove(keys);
      return true;
    } catch (error) {
      console.error('[Storage] Erro ao limpar dados:', error);
      return false;
    }
  },
};
