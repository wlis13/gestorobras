// src/context/MaterialContext.js
import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { materialService } from '../services/materialService';
import { GLOBAL_NAVY_SOURCE, mergeGlobalNavyMaterials } from '../services/globalNavyMaterials';
import { useObras } from './ObraContext';
import { useAuth } from './AuthContext';

import { supabase } from '../services/supabase';
import { CONSUMPTION_UNITS, DIRECT_PURCHASE_TYPE } from '../utils/materials';
import { getMyCompany } from '../services/companyService';

const MATERIALS_KEY = '@gestor_obras:materials';

const DEFAULT_UNIT = CONSUMPTION_UNITS[2]; // 'litros (L)'

const isRemoteUri = (uri) => typeof uri === 'string' && /^https?:\/\//i.test(uri);

const getStoragePublicUrl = (bucket, path) => {
  const result = supabase.storage.from(bucket).getPublicUrl(path);
  return result?.publicURL || result?.data?.publicUrl || null;
};

const buildSupabaseError = (fallbackMessage, error) => {
  const details = [error?.message, error?.details, error?.hint, error?.code]
    .filter(Boolean)
    .join(' | ');
  return new Error(details ? `${fallbackMessage} (${details})` : fallbackMessage);
};

const createUploadFormData = (uri, fileName, mimeType) => {
  const formData = new FormData();
  formData.append('', {
    uri,
    name: fileName.split('/').pop() || 'file',
    type: mimeType,
  });
  return formData;
};

async function uploadMaterialImageToStorage(localUri) {
  // URI já é uma URL pública — não precisa re-fazer upload
  if (!localUri || isRemoteUri(localUri)) return localUri;

  const clean = localUri.split('?')[0];
  const ext = clean.split('.').pop()?.toLowerCase() || 'jpg';
  const safeExt = ['jpg', 'jpeg', 'png', 'webp', 'heic'].includes(ext) ? ext : 'jpg';
  const mimeType = safeExt === 'png' ? 'image/png' : 'image/jpeg';
  const fileName = `materials/${Date.now()}.${safeExt}`;

  const { error } = await supabase.storage
    .from('photos')
    .upload(
      fileName,
      createUploadFormData(localUri, fileName, mimeType),
      { contentType: mimeType, upsert: false }
    );

  if (error) {
    throw buildSupabaseError(
      'Nao foi possivel enviar a foto para o Supabase Storage. Verifique as policies do bucket photos',
      error
    );
  }

  const publicURL = getStoragePublicUrl('photos', fileName);
  if (!publicURL) throw new Error('Bucket "photos" não está configurado como público no Supabase.');
  return publicURL;
}

async function uploadMaterialPdfToStorage(localUri) {
  // URI já é uma URL pública — não precisa re-fazer upload
  if (!localUri || isRemoteUri(localUri)) return localUri;

  const fileName = `materials/sheets/${Date.now()}.pdf`;

  const { error } = await supabase.storage
    .from('photos')
    .upload(
      fileName,
      createUploadFormData(localUri, fileName, 'application/pdf'),
      { contentType: 'application/pdf', upsert: false }
    );

  if (error) {
    throw buildSupabaseError(
      'Nao foi possivel enviar o PDF da ficha tecnica para o Supabase Storage. Verifique as policies do bucket photos',
      error
    );
  }

  const publicURL = getStoragePublicUrl('photos', fileName);
  if (!publicURL) throw new Error('Bucket "photos" não está configurado como público no Supabase.');
  return publicURL;
}

async function resolveImageUrlForSave(nextUri, previousUri = null) {
  if (!nextUri) return null;
  if (isRemoteUri(nextUri)) return nextUri;

  if (nextUri === previousUri) {
    console.warn('[MaterialContext] Imagem local antiga ignorada; escolha a imagem novamente para envia-la ao Supabase.');
    return null;
  }

  return uploadMaterialImageToStorage(nextUri);
}

async function resolveTechnicalSheetUrlForSave(nextFile, previousFile = null) {
  const nextUri = nextFile?.uri || null;
  const previousUri = previousFile?.uri || null;

  if (!nextUri) return null;
  if (isRemoteUri(nextUri)) return nextUri;

  if (nextUri === previousUri) {
    console.warn('[MaterialContext] PDF local antigo ignorado; selecione a ficha tecnica novamente para envia-la ao Supabase.');
    return null;
  }

  return uploadMaterialPdfToStorage(nextUri);
}

function isMissingColumnError(error, column) {
  const message = `${error?.message ?? ''} ${error?.details ?? ''}`;
  return message.includes(column) && (
    message.includes('column') ||
    message.includes('schema cache') ||
    message.includes('Could not find') ||
    error?.code === '42703'
  );
}

function withoutColumns(row, columns) {
  const nextRow = { ...row };
  columns.forEach((column) => delete nextRow[column]);
  return nextRow;
}

function mapSupabaseRow(row) {
  const unit = row.unit || DEFAULT_UNIT;
  return {
    id: row.id,
    companyId: row.company_id || null,
    source: null,
    name: row.name || '',
    densityKgPerLiter: row.density_kg_per_liter ?? 1,
    consumptionPerSquareMeter: row.consumption_per_m2 ?? 0,
    consumptionUnit: unit,
    purchaseType: DIRECT_PURCHASE_TYPE,
    purchaseUnitQuantity: 1,
    purchaseUnit: unit,
    purchasePrice: row.price ?? 0,
    image: row.image || null,
    technicalSheetFile: row.technical_sheet_file
      ? { uri: row.technical_sheet_file, name: 'Ficha tecnica.pdf', mimeType: 'application/pdf' }
      : null,
    technicalSheetLink: row.technical_sheet || '',
    readOnly: false,
    createdAt: row.created_at || new Date().toISOString(),
    updatedAt: row.updated_at || row.created_at || new Date().toISOString(),
  };
}

const MaterialContext = createContext(null);

export function MaterialProvider({ children }) {
  const { loadObras } = useObras();
  const { user } = useAuth();
  const [materials, setMaterials] = useState([]);
  const [loading, setLoading] = useState(true);

  // Empresa do usuario (null = sem empresa/estrutura nao ativada: legado).
  const resolveCompany = useCallback(async () => {
    if (!user?.id) return null;
    const { data } = await getMyCompany(user.id);
    return data || null;
  }, [user]);

  // Quem pode escrever no catalogo: admin global (legado) ou owner/admin
  // da propria empresa (multi-empresa).
  const canManageMaterials = useCallback(async () => {
    if (user?.role === 'admin') return true;
    const company = await resolveCompany();
    return company?.company_role === 'owner' || company?.company_role === 'admin';
  }, [user, resolveCompany]);

  const loadMaterials = useCallback(async () => {
    setLoading(true);
    try {
      const company = await resolveCompany();

      if (user?.id) {
        const fetchMaterials = (filterByCompany) => {
          let query = supabase.from('materials').select('*');
          if (filterByCompany && company?.id) {
            query = query.eq('company_id', company.id);
          }
          return query;
        };

        let { data, error } = await fetchMaterials(true);

        // Coluna company_id ainda nao existe: busca no formato legado.
        if (error && isMissingColumnError(error, 'company_id')) {
          ({ data, error } = await fetchMaterials(false));
        }

        if (!error) {
          // Supabase respondeu sem erro — usar seus dados (mesmo que vazio)
          const mapped = mergeGlobalNavyMaterials((data ?? []).map(mapSupabaseRow));
          // Salva no AsyncStorage para que obraService encontre os materiais pelo ID do Supabase
          await AsyncStorage.setItem(MATERIALS_KEY, JSON.stringify(mapped));
          setMaterials(mapped);
          return;
        }

        console.warn('[MaterialContext] Supabase indisponível, usando AsyncStorage:', error.message);
      }

      // Fallback: sem user.id ou erro de rede. Com empresa conhecida, nao
      // mostra material carimbado de outra empresa (cache de outra conta);
      // material sem carimbo (legado/Globalnavy) continua visivel.
      const local = await materialService.getMaterials();
      setMaterials(
        company?.id
          ? local.filter((material) => !material.companyId || material.companyId === company.id)
          : local
      );
    } catch (err) {
      console.error('[MaterialContext] Erro ao carregar materiais:', err);
    } finally {
      setLoading(false);
    }
  }, [user, resolveCompany]);

  useEffect(() => {
    loadMaterials();
  }, [loadMaterials]);

  const addMaterial = async (materialData) => {
    if (!(await canManageMaterials())) {
      throw new Error('Acesso restrito');
    }

    if (user?.id) {
      const company = await resolveCompany();
      const imageUrl = await resolveImageUrlForSave(materialData.image || null);
      const pdfUrl = await resolveTechnicalSheetUrlForSave(materialData.technicalSheetFile || null);

      const baseRow = {
        name: materialData.name,
        unit: materialData.consumptionUnit,
        price: typeof materialData.purchasePrice === 'number' ? materialData.purchasePrice : null,
        image: imageUrl,
        user_id: user.id,
        consumption_per_m2: typeof materialData.consumptionPerSquareMeter === 'number'
          ? materialData.consumptionPerSquareMeter
          : null,
        density_kg_per_liter: typeof materialData.densityKgPerLiter === 'number'
          ? materialData.densityKgPerLiter
          : null,
        technical_sheet: materialData.technicalSheetLink || null,
      };

      if (company?.id) {
        baseRow.company_id = company.id;
      }

      let { data, error } = await supabase.from('materials')
        .insert([{ ...baseRow, technical_sheet_file: pdfUrl }]).select();

      if (error) {
        // Colunas de migracoes ainda nao aplicadas: repete sem elas.
        const missingColumns = ['technical_sheet_file', 'company_id']
          .filter((column) => isMissingColumnError(error, column));
        if (missingColumns.length > 0) {
          console.warn('[MaterialContext] Colunas ausentes no Supabase:', missingColumns.join(', '), '- aplique as migracoes em supabase/.');
          const fallbackRow = withoutColumns(
            { ...baseRow, technical_sheet_file: pdfUrl },
            missingColumns
          );
          ({ data, error } = await supabase.from('materials').insert([fallbackRow]).select());
        }
        if (error) {
          console.error('[MaterialContext] Erro ao salvar no Supabase:', error.message, error);
          throw buildSupabaseError(
            'Nao foi possivel salvar o material no Supabase. Verifique as policies da tabela materials',
            error
          );
        }
      }

      // Recarrega do Supabase para que AsyncStorage tenha o ID correto (gerado pelo Supabase)
      await loadMaterials();
      await loadObras();
      return data?.[0] ? mapSupabaseRow(data[0]) : null;
    }

    // Fallback offline
    const newMaterial = await materialService.saveMaterial(materialData);
    setMaterials((prev) => [...prev, newMaterial]);
    await loadObras();
    return newMaterial;
  };

  const updateMaterial = async (id, updates) => {
    if (materials.some((material) => material.id === id && material.source === GLOBAL_NAVY_SOURCE)) {
      throw new Error('Materiais importados do GlobalNavy nao podem ser editados diretamente.');
    }

    if (user?.id) {
      const currentMaterial = materials.find((material) => material.id === id) || null;
      const imageUrl = await resolveImageUrlForSave(
        updates.image || null,
        currentMaterial?.image || null
      );
      const pdfUrl = await resolveTechnicalSheetUrlForSave(
        updates.technicalSheetFile || null,
        currentMaterial?.technicalSheetFile || null
      );

      const company = await resolveCompany();
      const baseFields = {
        name: updates.name,
        unit: updates.consumptionUnit,
        image: imageUrl,
        consumption_per_m2: typeof updates.consumptionPerSquareMeter === 'number'
          ? updates.consumptionPerSquareMeter
          : null,
        density_kg_per_liter: typeof updates.densityKgPerLiter === 'number'
          ? updates.densityKgPerLiter
          : null,
        technical_sheet: updates.technicalSheetLink || null,
      };

      // Preenche a empresa se o material ainda estiver sem carimbo (o
      // trigger do banco impede trocar a empresa de registro existente).
      const effectiveCompanyId = currentMaterial?.companyId || company?.id;
      if (effectiveCompanyId) {
        baseFields.company_id = effectiveCompanyId;
      }

      // Tenta incluir technical_sheet_file; se alguma coluna de migracao
      // nao existir ainda, repete o update sem ela.
      let { error } = await supabase
        .from('materials')
        .update({ ...baseFields, technical_sheet_file: pdfUrl })
        .eq('id', id);

      if (error) {
        const missingColumns = ['technical_sheet_file', 'company_id']
          .filter((column) => isMissingColumnError(error, column));
        if (missingColumns.length > 0) {
          console.warn('[MaterialContext] Colunas ausentes no Supabase:', missingColumns.join(', '), '- aplique as migracoes em supabase/.');
          const fallbackFields = withoutColumns(
            { ...baseFields, technical_sheet_file: pdfUrl },
            missingColumns
          );
          ({ error } = await supabase
            .from('materials')
            .update(fallbackFields)
            .eq('id', id));
        }
        if (error) {
          console.error('[MaterialContext] Erro ao atualizar no Supabase:', error.message, error);
          throw buildSupabaseError(
            'Nao foi possivel atualizar o material no Supabase. Verifique as policies da tabela materials',
            error
          );
        }
      }

      await loadMaterials();
      await loadObras();
      return;
    }

    // Fallback offline
    const updatedMaterial = await materialService.updateMaterial(id, updates);
    if (updatedMaterial) {
      setMaterials((prev) => prev.map((m) => (m.id === id ? updatedMaterial : m)));
    }
    await loadObras();
    return updatedMaterial;
  };

  const deleteMaterial = async (id) => {
    if (materials.some((material) => material.id === id && material.source === GLOBAL_NAVY_SOURCE)) {
      throw new Error('Materiais importados do GlobalNavy nao podem ser apagados.');
    }

    if (user?.id) {
      const { error } = await supabase.from('materials').delete().eq('id', id);
      if (error) {
        console.error('[MaterialContext] Erro ao deletar no Supabase:', error.message);
        throw error;
      }
      await loadMaterials();
    } else {
      await materialService.deleteMaterial(id).catch(() => {});
      setMaterials((prev) => prev.filter((m) => m.id !== id));
    }
    await loadObras();
  };

  const getMaterial = useCallback(
    (id) => materials.find((material) => material.id === id) || null,
    [materials]
  );

  return (
    <MaterialContext.Provider
      value={{
        materials,
        loading,
        loadMaterials,
        addMaterial,
        updateMaterial,
        deleteMaterial,
        getMaterial,
      }}
    >
      {children}
    </MaterialContext.Provider>
  );
}

export function useMaterials() {
  const context = useContext(MaterialContext);
  if (!context) {
    throw new Error('useMaterials deve ser usado dentro de <MaterialProvider>');
  }
  return context;
}
