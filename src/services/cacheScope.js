// src/services/cacheScope.js
//
// Escopo do cache local (AsyncStorage) por usuario + empresa.
//
// Antes, obras e materiais eram gravados em chaves fixas
// ('@gestor_obras:obras' / '@gestor_obras:materials'), sem nenhum carimbo
// de quem era o dono. Ao trocar de conta no mesmo aparelho, o usuario novo
// lia o cache da conta anterior (ex.: dados da BSS) antes/independentemente
// de qualquer consulta ao servidor.
//
// Agora:
//   - A chave inclui userId e companyId:
//       @gestor_obras:obras:<userId>:<companyId>
//       @gestor_obras:materials:<userId>:<companyId>
//   - Sem escopo completo (deslogado ou logado sem empresa) NENHUMA chave
//     e gerada: leitura devolve vazio e escrita e recusada pelos services.
//   - Ao definir um escopo, caches de qualquer outro usuario/empresa e as
//     chaves legadas sem carimbo sao apagados do aparelho
//     (purgeForeignCompanyCaches), para nao restar dado da conta anterior.
//   - Quem define o escopo e o AuthContext, depois de confirmar no banco
//     qual e a empresa do usuario. Nenhuma tela define escopo por conta
//     propria.

import AsyncStorage from '@react-native-async-storage/async-storage';

export const OBRAS_CACHE_PREFIX = '@gestor_obras:obras';
export const MATERIALS_CACHE_PREFIX = '@gestor_obras:materials';
export const FINANCES_CACHE_PREFIX = '@gestor_obras:finances';

const CACHE_PREFIXES = [OBRAS_CACHE_PREFIX, MATERIALS_CACHE_PREFIX, FINANCES_CACHE_PREFIX];

let activeScope = { userId: null, companyId: null };

export function getCacheScope() {
  return { ...activeScope };
}

export function hasCompleteCacheScope() {
  return Boolean(activeScope.userId && activeScope.companyId);
}

/**
 * Define o escopo ativo. Chamado somente pelo AuthContext.
 * Retorna true se o escopo mudou.
 */
export function setCacheScope(userId, companyId) {
  const next = { userId: userId || null, companyId: companyId || null };
  const changed =
    next.userId !== activeScope.userId || next.companyId !== activeScope.companyId;
  activeScope = next;
  return changed;
}

export function clearCacheScope() {
  activeScope = { userId: null, companyId: null };
}

function scopedKey(prefix) {
  if (!hasCompleteCacheScope()) return null;
  return `${prefix}:${activeScope.userId}:${activeScope.companyId}`;
}

export function obrasCacheKey() {
  return scopedKey(OBRAS_CACHE_PREFIX);
}

export function materialsCacheKey() {
  return scopedKey(MATERIALS_CACHE_PREFIX);
}

export function financesCacheKey() {
  return scopedKey(FINANCES_CACHE_PREFIX);
}

function isCompanyCacheKey(key) {
  return CACHE_PREFIXES.some(
    (prefix) => key === prefix || key.startsWith(`${prefix}:`)
  );
}

/**
 * Apaga TODOS os caches de obras/materiais do aparelho, incluindo as
 * chaves legadas sem carimbo. Usado no logout e ao criar empresa /
 * aceitar convite, antes de carregar os dados da empresa certa.
 */
export async function clearAllCompanyCaches() {
  try {
    const keys = await AsyncStorage.getAllKeys();
    const cacheKeys = keys.filter(isCompanyCacheKey);
    if (cacheKeys.length > 0) {
      await AsyncStorage.multiRemove(cacheKeys);
    }
  } catch (error) {
    console.warn('[CacheScope] Erro ao limpar caches:', error?.message);
  }
}

/**
 * Apaga caches que nao pertencem ao escopo ativo (outro usuario, outra
 * empresa ou chave legada sem carimbo), preservando apenas o cache do
 * usuario+empresa atuais. Sem escopo completo, apaga tudo: usuario sem
 * empresa nao pode ver cache de ninguem.
 */
export async function purgeForeignCompanyCaches() {
  try {
    const keep = new Set(
      [obrasCacheKey(), materialsCacheKey(), financesCacheKey()].filter(Boolean)
    );
    const keys = await AsyncStorage.getAllKeys();
    const staleKeys = keys.filter(
      (key) => isCompanyCacheKey(key) && !keep.has(key)
    );
    if (staleKeys.length > 0) {
      await AsyncStorage.multiRemove(staleKeys);
    }
  } catch (error) {
    console.warn('[CacheScope] Erro ao invalidar caches antigos:', error?.message);
  }
}
