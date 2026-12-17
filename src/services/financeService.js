// src/services/financeService.js
//
// CRUD dos lançamentos financeiros (financial_entries). Isolamento em
// três camadas, como o restante do app:
//   1. banco: RLS só para owner/admin da empresa (member não lê nem
//      escreve — regra de Wlisses) e trigger carimbando company_id;
//   2. app: consultas sempre com .eq('company_id', empresa confirmada)
//      e tela/menu invisíveis para member;
//   3. cache local isolado por usuário+empresa (cacheScope).
//
// Retornos { data, error }, nunca lança.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './supabase';
import { financesCacheKey } from './cacheScope';

export function canAccessFinances(user) {
  return ['owner', 'admin'].includes(user?.company_role);
}

function toRow(entry, companyId, userId) {
  return {
    company_id: companyId,
    obra_id: entry.obraId || null,
    type: entry.type,
    description: String(entry.description || '').trim(),
    category: entry.category || 'Outros',
    amount: Number(entry.amount),
    entry_date: entry.entryDate,
    payment_method: entry.paymentMethod || null,
    status: entry.status || 'pago',
    notes: entry.notes?.trim() ? entry.notes.trim() : null,
    created_by: userId || null,
  };
}

async function writeCache(entries) {
  const key = financesCacheKey();
  if (!key) return;
  try {
    await AsyncStorage.setItem(key, JSON.stringify(entries || []));
  } catch {
    // Cache é apoio offline; o banco é a fonte.
  }
}

async function readCache(companyId) {
  const key = financesCacheKey();
  if (!key) return [];
  try {
    const raw = await AsyncStorage.getItem(key);
    const list = raw ? JSON.parse(raw) : [];
    // Defesa dupla: lançamento de outra empresa nunca aparece.
    return Array.isArray(list)
      ? list.filter((e) => e.company_id === companyId)
      : [];
  } catch {
    return [];
  }
}

export async function listFinancialEntries(companyId) {
  if (!companyId) return { data: [], error: null };
  const { data, error } = await supabase
    .from('financial_entries')
    .select('*')
    .eq('company_id', companyId)
    .order('entry_date', { ascending: false })
    .order('created_at', { ascending: false });
  if (error) {
    // Offline/erro: mostra o cache da própria empresa, se houver.
    return { data: await readCache(companyId), error };
  }
  await writeCache(data || []);
  return { data: data || [], error: null };
}

export async function createFinancialEntry(entry, companyId, userId) {
  const { data, error } = await supabase
    .from('financial_entries')
    .insert(toRow(entry, companyId, userId))
    .select()
    .single();
  return { data: data || null, error: error || null };
}

export async function updateFinancialEntry(id, entry, companyId, userId) {
  const { created_by: _ignored, ...row } = toRow(entry, companyId, userId);
  const { data, error } = await supabase
    .from('financial_entries')
    .update(row)
    .eq('id', id)
    .eq('company_id', companyId)
    .select()
    .single();
  return { data: data || null, error: error || null };
}

export async function deleteFinancialEntry(id, companyId) {
  const { error } = await supabase
    .from('financial_entries')
    .delete()
    .eq('id', id)
    .eq('company_id', companyId);
  return { error: error || null };
}
