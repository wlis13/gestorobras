// src/context/MaterialContext.js
import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { materialService } from '../services/materialService';
import {
  GLOBAL_NAVY_SOURCE,
  getGlobalNavyMaterials,
  mergeGlobalNavyMaterials,
} from '../services/globalNavyMaterials';
import { useObras } from './ObraContext';
import { useAuth } from './AuthContext';

import { supabase } from '../services/supabase';
import { CONSUMPTION_UNITS, DIRECT_PURCHASE_TYPE } from '../utils/materials';
import { materialsCacheKey } from '../services/cacheScope';
import { canSeeGlobalNavyCatalog } from '../services/companyService';
import { normalizeConsumptionProfile } from '../utils/materialConsumption';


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
    purchaseType: row.consumption_profile?.config?.purchaseContentQuantity > 0
      ? 'package_unit'
      : DIRECT_PURCHASE_TYPE,
    purchaseUnitQuantity: row.consumption_profile?.config?.purchaseContentQuantity || 1,
    purchaseUnit: row.consumption_profile?.config?.purchaseUnit || unit,
    purchasePrice: row.price ?? 0,
    consumptionProfile: row.consumption_profile
      ? normalizeConsumptionProfile({ consumptionProfile: row.consumption_profile })
      : null,
    consumptionType: row.consumption_profile
      ? normalizeConsumptionProfile({ consumptionProfile: row.consumption_profile }).type
      : null,
    consumptionConfig: row.consumption_profile
      ? normalizeConsumptionProfile({ consumptionProfile: row.consumption_profile }).config
      : null,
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
  const { user, company, companyStatus } = useAuth();
  const [materials, setMaterials] = useState([]);
  const [loading, setLoading] = useState(true);
  const loadGenerationRef = useRef(0);

  // Empresa confirmada pelo AuthContext (fonte unica). Sem empresa
  // confirmada nao existe leitura nem escrita de materiais: nada de
  // fallback legado mostrando o catalogo de outra empresa.
  const scopedCompany = companyStatus === 'ready' ? company : null;
  const companyId = scopedCompany?.id || null;
  // Catálogo padrão Globalnavy: somente revestimento epóxi/industrial
  // (decisão de Wlisses em 2026-12-18). Remodelações, vendas, oficinas
  // e outro ramo veem só os materiais próprios da empresa.
  const showGlobalNavy = canSeeGlobalNavyCatalog(scopedCompany);

  const requireCompany = useCallback(() => {
    if (!user?.id || !scopedCompany?.id) {
      throw new Error(
        'Cadastre sua empresa ou entre com um código de convite antes de acessar os materiais.'
      );
    }
    return scopedCompany;
  }, [user?.id, scopedCompany]);

  // Troca de conta/empresa: limpa a lista na hora, antes de recarregar.
  useEffect(() => {
    setMaterials([]);
  }, [user?.id, companyId]);

  // Quem pode escrever no catalogo: somente owner/admin DA EMPRESA
  // atual. O papel global 'admin' nao libera escrita em empresa alheia.
  const canManageMaterials = useCallback(async () => {
    return (
      scopedCompany?.company_role === 'owner' ||
      scopedCompany?.company_role === 'admin'
    );
  }, [scopedCompany]);

  // Carrega materiais SOMENTE da empresa confirmada (+ catalogo
  // compartilhado GlobalNavy). Sem empresa: lista vazia, sem consultar
  // servidor nem cache. Nunca busca sem filtro de empresa.
  const loadMaterials = useCallback(async () => {
    const generation = loadGenerationRef.current + 1;
    loadGenerationRef.current = generation;
    const isCurrent = () => loadGenerationRef.current === generation;

    if (!user?.id || !companyId) {
      setMaterials([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('materials')
        .select('*')
        .eq('company_id', companyId);

      if (!isCurrent()) return;

      if (!error) {
        const ownMaterials = (data ?? [])
          .map(mapSupabaseRow)
          .filter((material) => material.companyId === companyId);
        const mapped = showGlobalNavy
          ? mergeGlobalNavyMaterials(ownMaterials)
          : ownMaterials;
        // Cache isolado por usuario+empresa (cacheScope).
        const key = materialsCacheKey();
        if (key) {
          await AsyncStorage.setItem(key, JSON.stringify(mapped));
        }
        if (isCurrent()) setMaterials(mapped);
        return;
      }

      // Inclui coluna company_id ausente: sem filtro nao ha busca.
      // Cai para o cache isolado desta empresa (offline).
      console.warn('[MaterialContext] Supabase indisponível, usando cache da empresa:', error.message);
      const local = await materialService.getMaterials({
        includeGlobalNavy: showGlobalNavy,
      });
      if (!isCurrent()) return;
      // Filtra também o cache antigo: empresa de outro ramo pode ter
      // os 110 Globalnavy gravados de antes da restrição por ramo.
      const filtered = local.filter(
        (material) =>
          material.companyId === companyId ||
          (showGlobalNavy && material.source === GLOBAL_NAVY_SOURCE)
      );
      // Regrava o cache já filtrado para o Globalnavy não voltar offline.
      const key = materialsCacheKey();
      if (key && filtered.length !== local.length) {
        await AsyncStorage.setItem(key, JSON.stringify(filtered));
      }
      if (isCurrent()) setMaterials(filtered);
    } catch (err) {
      console.error('[MaterialContext] Erro ao carregar materiais:', err);
      if (isCurrent()) setMaterials([]);
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [user?.id, companyId, showGlobalNavy]);

  useEffect(() => {
    loadMaterials();
  }, [loadMaterials]);

  const addMaterial = async (materialData) => {
    const company = requireCompany();
    if (!(await canManageMaterials())) {
      throw new Error('Acesso restrito: somente o dono ou um administrador da empresa pode alterar o catálogo.');
    }

    if (user?.id) {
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
        consumption_profile: materialData.consumptionProfile || null,
      };

      baseRow.company_id = company.id;

      let { data, error } = await supabase.from('materials')
        .insert([{ ...baseRow, technical_sheet_file: pdfUrl }]).select();

      if (error) {
        // Somente technical_sheet_file pode faltar; company_id nunca
        // e removido (gravar sem empresa recriaria o vazamento).
        const missingColumns = ['technical_sheet_file', 'consumption_profile']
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

    throw new Error('Usuário não autenticado.');
  };

  const updateMaterial = async (id, updates) => {
    const company = requireCompany();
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

      const baseFields = {
        name: updates.name,
        unit: updates.consumptionUnit,
        price: typeof updates.purchasePrice === 'number' ? updates.purchasePrice : null,
        image: imageUrl,
        consumption_per_m2: typeof updates.consumptionPerSquareMeter === 'number'
          ? updates.consumptionPerSquareMeter
          : null,
        density_kg_per_liter: typeof updates.densityKgPerLiter === 'number'
          ? updates.densityKgPerLiter
          : null,
        technical_sheet: updates.technicalSheetLink || null,
        consumption_profile: updates.consumptionProfile || null,
      };

      // Material de outra empresa nunca e editado a partir daqui.
      if (currentMaterial?.companyId && currentMaterial.companyId !== company.id) {
        throw new Error('Este material pertence a outra empresa.');
      }
      baseFields.company_id = company.id;

      // Tenta incluir technical_sheet_file; se essa coluna de
      // migracao nao existir ainda, repete o update sem ela.
      // company_id nunca e removido.
      let { error } = await supabase
        .from('materials')
        .update({ ...baseFields, technical_sheet_file: pdfUrl })
        .eq('id', id)
        .eq('company_id', company.id);

      if (error) {
        const missingColumns = ['technical_sheet_file', 'consumption_profile']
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
            .eq('id', id)
            .eq('company_id', company.id));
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

    throw new Error('Usuário não autenticado.');
  };

  const deleteMaterial = async (id) => {
    const company = requireCompany();
    const target = materials.find((material) => material.id === id);
    if (target?.companyId && target.companyId !== company.id) {
      throw new Error('Este material pertence a outra empresa.');
    }
    if (materials.some((material) => material.id === id && material.source === GLOBAL_NAVY_SOURCE)) {
      throw new Error('Materiais importados do GlobalNavy nao podem ser apagados.');
    }

    const { error } = await supabase
      .from('materials')
      .delete()
      .eq('id', id)
      .eq('company_id', company.id);
    if (error) {
      console.error('[MaterialContext] Erro ao deletar no Supabase:', error.message);
      throw error;
    }
    await loadMaterials();
    await loadObras();
  };

  const getMaterial = useCallback(
    (id) => {
      if (!companyId) return null;
      const found = materials.find(
        (material) =>
          material.id === id &&
          (material.companyId === companyId ||
            material.source === GLOBAL_NAVY_SOURCE)
      );
      if (found) return found;
      // Obras/orçamentos antigos podem referenciar itens Globalnavy
      // mesmo em empresa de outro ramo: a resolução continua
      // funcionando, só a listagem do catálogo é restrita por ramo.
      if (typeof id === 'string' && id.startsWith(`${GLOBAL_NAVY_SOURCE}-`)) {
        return getGlobalNavyMaterials().find((material) => material.id === id) || null;
      }
      return null;
    },
    [materials, companyId]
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
