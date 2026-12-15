// src/context/ObraContext.js
import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { AppState } from 'react-native';
import { obraService } from '../services/obraService';
import { storageService } from '../services/storage';
import { useAuth } from './AuthContext';
import { supabase } from '../services/supabase';
import { preparePhotoForSave } from '../utils/photoProcessing';
import { getMyCompany } from '../services/companyService';

const getStoragePublicUrl = (bucket, path) => {
  const result = supabase.storage.from(bucket).getPublicUrl(path);
  return result?.publicURL || result?.data?.publicUrl || null;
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

const sanitizeStorageFileName = (name, fallback = 'file') => (name || fallback)
  .replace(/[\\/:*?"<>|]+/g, '-')
  .replace(/\s+/g, ' ')
  .trim();

const PHOTO_MIME_TYPES = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  heic: 'image/heic',
};

async function uploadPhotoToStorage(localUri, obraId, options = {}) {
  if (!localUri || /^https?:\/\//i.test(localUri)) return localUri;

  const clean = localUri.split('?')[0];
  const ext = clean.split('.').pop()?.toLowerCase() || 'jpg';
  const safeExt = ['jpg', 'jpeg', 'png', 'webp', 'heic'].includes(ext) ? ext : 'jpg';
  const mimeType = PHOTO_MIME_TYPES[safeExt] || 'image/jpeg';
  const folder = options.thumbnail ? `${obraId}/thumbnails` : obraId;
  const suffix = options.thumbnail ? 'thumb' : 'photo';
  const fileName = `${folder}/${Date.now()}-${suffix}.${safeExt}`;

  const { error } = await supabase.storage
    .from('photos')
    .upload(
      fileName,
      createUploadFormData(localUri, fileName, mimeType),
      { contentType: mimeType, upsert: false }
    );

  if (error) throw error;

  const publicURL = getStoragePublicUrl('photos', fileName);
  if (!publicURL) throw new Error('Bucket de fotos não está configurado como público no Supabase.');
  return publicURL;
}

async function uploadDocumentToStorage(document, obraId) {
  const localUri = document?.uri;
  if (!localUri || /^https?:\/\//i.test(localUri)) return localUri;

  const originalName = sanitizeStorageFileName(document.name, `document-${Date.now()}`);
  const mimeType = document.mimeType || 'application/octet-stream';
  const fileName = `${obraId}/documents/${Date.now()}-${originalName}`;

  const { error } = await supabase.storage
    .from('photos')
    .upload(
      fileName,
      createUploadFormData(localUri, fileName, mimeType),
      { contentType: mimeType, upsert: false }
    );

  if (error) throw error;

  const publicURL = getStoragePublicUrl('photos', fileName);
  if (!publicURL) throw new Error('Bucket "photos" não está configurado como público no Supabase.');
  return publicURL;
}

const ObraContext = createContext(null);

// ─── Conversores entre formato do app (camelCase) e Supabase (snake_case) ────

function toSupabaseRow(obra, userId, companyId = null) {
  const row = {
    id: obra.id,
    name: obra.name,
    client: obra.client,
    description: obra.description || null,
    address: obra.address || null,
    total_area_m2: obra.totalAreaM2,
    status: obra.status,
    manual_status: obra.manualStatus || null,
    start_date: obra.startDate,
    end_date: obra.endDate || null,
    services: obra.services ?? [],
    activities: obra.activities ?? [],
    photos: obra.photos ?? [],
    documents: obra.documents ?? [],
    materials: obra.materials ?? [],
    created_at: obra.createdAt,
    updated_at: obra.updatedAt,
  };

  if (userId) {
    row.user_id = userId;
  }

  // Multi-empresa: grava a empresa dona quando conhecida (da obra ou do
  // usuario atual). Sem empresa, a linha vai como antes (legado) e o
  // trigger do banco preenche company_id se o profile tiver empresa.
  const effectiveCompanyId = obra.companyId || companyId;
  if (effectiveCompanyId) {
    row.company_id = effectiveCompanyId;
  }

  return row;
}

function toSupabaseUpdateRow(obra, companyId = null) {
  const { id, user_id: _userId, created_at: _createdAt, ...row } = toSupabaseRow(obra, null, companyId);
  return row;
}

function withoutServicesColumn(row) {
  const { services: _services, ...rest } = row;
  return rest;
}

function isMissingServicesColumnError(error) {
  const message = `${error?.message ?? ''} ${error?.details ?? ''}`;
  return message.includes('services') && (
    message.includes('column') ||
    message.includes('schema cache') ||
    message.includes('Could not find')
  );
}

function withoutCompanyColumn(row) {
  const { company_id: _companyId, ...rest } = row;
  return rest;
}

function isMissingCompanyColumnError(error) {
  const message = `${error?.message ?? ''} ${error?.details ?? ''}`;
  return message.includes('company_id') && (
    message.includes('column') ||
    message.includes('schema cache') ||
    message.includes('Could not find')
  );
}

// Remove do payload as colunas que o banco ainda nao tem (migracao nao
// aplicada) para repetir a operacao no formato legado, sem quebrar o sync.
function stripMissingColumns(row, error) {
  let nextRow = row;
  if (isMissingServicesColumnError(error)) nextRow = withoutServicesColumn(nextRow);
  if (isMissingCompanyColumnError(error)) nextRow = withoutCompanyColumn(nextRow);
  return nextRow;
}

function fromSupabaseRow(row) {
  return {
    id: row.id,
    companyId: row.company_id || null,
    name: row.name || '',
    client: row.client || '',
    description: row.description || '',
    address: row.address || '',
    totalAreaM2: row.total_area_m2 ?? 0,
    status: row.status || 'A iniciar',
    manualStatus: row.manual_status || null,
    startDate: row.start_date,
    endDate: row.end_date || null,
    services: row.services ?? [],
    activities: row.activities ?? [],
    photos: row.photos ?? [],
    documents: row.documents ?? [],
    materials: row.materials ?? [],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function isNewerThan(dateA, dateB) {
  const timeA = Date.parse(dateA);
  const timeB = Date.parse(dateB);

  if (Number.isNaN(timeA)) return false;
  if (Number.isNaN(timeB)) return true;

  return timeA > timeB;
}

function mergeRemoteWithNewerLocal(remoteObras, localObras) {
  const localById = new Map(localObras.map((obra) => [obra.id, obra]));
  const remoteIds = new Set(remoteObras.map((obra) => obra.id));

  const merged = remoteObras.map((remoteObra) => {
    const localObra = localById.get(remoteObra.id);

    if (localObra && isNewerThan(localObra.updatedAt, remoteObra.updatedAt)) {
      // Carimba a empresa vinda do servidor no cache local (migracao do
      // cache antigo sem companyId), para o filtro por empresa funcionar
      // ao trocar de conta no mesmo aparelho.
      return localObra.companyId
        ? localObra
        : { ...localObra, companyId: remoteObra.companyId || null };
    }

    return remoteObra;
  });

  localObras.forEach((localObra) => {
    if (!remoteIds.has(localObra.id)) {
      merged.push(localObra);
    }
  });

  return merged;
}

// ─── Provider ─────────────────────────────────────────────────────────────────

export function ObraProvider({ children }) {
  const { user } = useAuth();
  const [obras, setObras] = useState([]);
  const [loading, setLoading] = useState(true);

  // Empresa do usuario (null = sem empresa ou estrutura ainda nao ativada:
  // comportamento identico ao legado). companyService tem cache curto.
  const resolveCompanyId = useCallback(async () => {
    if (!user?.id) return null;
    const { data } = await getMyCompany(user.id);
    return data?.id || null;
  }, [user]);

  // Envia uma obra normalizada ao Supabase (upsert)
  const syncNewObraToSupabase = useCallback(async (obra) => {
    if (!user?.id) return;
    const companyId = await resolveCompanyId();
    const row = toSupabaseRow(obra, user.id, companyId);
    const { error } = await supabase
      .from('obras')
      .upsert(row);
    if (error && (isMissingServicesColumnError(error) || isMissingCompanyColumnError(error))) {
      console.warn('[ObraContext] Coluna ausente no Supabase (services/company_id). Aplique as migracoes em supabase/ para sincronizar todos os campos.');
      const { error: fallbackError } = await supabase.from('obras').upsert(stripMissingColumns(row, error));
      if (fallbackError) {
        console.error('[ObraContext] Erro ao sincronizar com Supabase:', fallbackError.message, fallbackError);
      }
      return;
    }
    if (error) {
      console.error('[ObraContext] Erro ao sincronizar com Supabase:', error.message, error);
    }
  }, [user, resolveCompanyId]);

  const syncExistingObraToSupabase = useCallback(async (obra) => {
    if (!user?.id || !obra?.id) return;

    const companyId = await resolveCompanyId();
    const row = toSupabaseUpdateRow(obra, companyId);
    let { data, error } = await supabase
      .from('obras')
      .update(row, { returning: 'representation' })
      .eq('id', obra.id);

    if (error && (isMissingServicesColumnError(error) || isMissingCompanyColumnError(error))) {
      console.warn('[ObraContext] Coluna ausente no Supabase (services/company_id). Aplique as migracoes em supabase/ para sincronizar todos os campos.');
      ({ data, error } = await supabase
        .from('obras')
        .update(stripMissingColumns(row, error), { returning: 'representation' })
        .eq('id', obra.id));
    }

    if (error) {
      console.warn('[ObraContext] Erro ao sincronizar com Supabase:', error.message, error);
      throw error;
    }

    if (Array.isArray(data) && data.length === 0) {
      console.warn(
        '[ObraContext] Supabase nao atualizou a obra. Verifique se o usuario pertence a empresa dona da obra e se as policies RLS foram aplicadas.',
        { obraId: obra.id, userId: user.id, userRole: user.role }
      );
    }
  }, [user, resolveCompanyId]);

  // Remove uma obra do Supabase
  const syncDeleteToSupabase = useCallback(async (obraId) => {
    if (!user?.id) return;
    const { error } = await supabase.from('obras').delete().eq('id', obraId);
    if (error) {
      console.error('[ObraContext] Erro ao deletar no Supabase:', error.message);
    }
  }, [user]);

  // Após operações em sub-entidades (activity/photo/document/material):
  // lê a obra atualizada do AsyncStorage (já normalizada) e sincroniza com Supabase
  const syncObraAfterSubChange = useCallback(async (obraId) => {
    if (!user?.id) return;
    try {
      const all = await obraService.getObras();
      const obra = all.find((o) => o.id === obraId);
      if (obra) await syncExistingObraToSupabase(obra);
    } catch (err) {
      console.error('[ObraContext] Erro ao sincronizar pós-operação:', err);
    }
  }, [user, syncExistingObraToSupabase]);

  // Carrega obras: Supabase → AsyncStorage → normalization → estado
  const loadObras = useCallback(async () => {
    setLoading(true);
    try {
      const companyId = await resolveCompanyId();

      if (user?.id) {
        const fetchObras = (filterByCompany) => {
          let query = supabase.from('obras').select('*');
          if (filterByCompany && companyId) {
            query = query.eq('company_id', companyId);
          }
          return query.order('created_at', { ascending: false });
        };

        let { data, error } = await fetchObras(true);

        // Coluna company_id ainda nao existe: busca no formato legado.
        if (error && isMissingCompanyColumnError(error)) {
          ({ data, error } = await fetchObras(false));
        }

        if (!error && data) {
          // Salva no AsyncStorage para que a normalização do obraService funcione.
          // O merge preserva no aparelho obras locais de outra empresa
          // (troca de conta); o filtro por empresa e aplicado no estado.
          const remoteObras = data.map(fromSupabaseRow);
          const localObras = await storageService.getObras();
          await storageService.saveObras(mergeRemoteWithNewerLocal(remoteObras, localObras));
        } else if (error) {
          console.warn('[ObraContext] Supabase indisponível, usando AsyncStorage:', error.message);
        }
      }

      // Sempre normaliza via obraService (sincroniza materiais com catálogo, resolve status etc.)
      const normalized = await obraService.getObras();
      // Com empresa conhecida, nao mostra obra carimbada de outra empresa
      // (cache de outra conta no mesmo aparelho). Obra local sem carimbo
      // (legado/offline) continua visivel, como antes.
      setObras(
        companyId
          ? normalized.filter((obra) => !obra.companyId || obra.companyId === companyId)
          : normalized
      );
    } catch (error) {
      console.error('[ObraContext] Erro ao carregar obras:', error);
    } finally {
      setLoading(false);
    }
  }, [user, resolveCompanyId]);

  useEffect(() => {
    loadObras();
  }, [loadObras]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        loadObras();
      }
    });
    return () => subscription.remove();
  }, [loadObras]);

  // ─── Obras ────────────────────────────────────────────────────────────────

  const addObra = async (obraData) => {
    const companyId = await resolveCompanyId();
    const newObra = await obraService.createObra({
      ...obraData,
      companyId: obraData.companyId || companyId,
    });
    await syncNewObraToSupabase(newObra);
    await loadObras();
    return newObra;
  };

  const updateObra = async (id, updates) => {
    const updated = await obraService.updateObra(id, updates);
    if (updated) {
      setObras((current) => current.map((obra) => (obra.id === id ? updated : obra)));
      await syncExistingObraToSupabase(updated);
    }
    return updated;
  };

  const removeObra = async (id) => {
    await obraService.deleteObra(id);
    await syncDeleteToSupabase(id);
    await loadObras();
  };

  const getObra = (id) => obras.find((o) => o.id === id) || null;

  // ─── Documentos ──────────────────────────────────────────────────────────

  const addDocumentToObra = async (obraId, document) => {
    let documentUri = document.uri;

    if (user?.id && document.uri) {
      try {
        documentUri = await uploadDocumentToStorage(document, obraId);
      } catch (uploadErr) {
        console.warn('[ObraContext] Erro ao fazer upload do documento:', uploadErr.message);
        throw new Error('Não foi possível fazer upload do documento. Verifique a conexão e se o bucket "photos" está criado e público no Supabase.');
      }
    }

    await obraService.addDocument(obraId, { ...document, uri: documentUri });
    await syncObraAfterSubChange(obraId);
    await loadObras();
  };

  const updateDocumentInObra = async (obraId, documentId, updates) => {
    await obraService.updateDocument(obraId, documentId, updates);
    await syncObraAfterSubChange(obraId);
    await loadObras();
  };

  const removeDocumentFromObra = async (obraId, documentId) => {
    await obraService.removeDocument(obraId, documentId);
    await syncObraAfterSubChange(obraId);
    await loadObras();
  };

  // ─── Atividades ──────────────────────────────────────────────────────────

  const addActivityToObra = async (obraId, activity) => {
    await obraService.addActivity(obraId, activity);
    await syncObraAfterSubChange(obraId);
    await loadObras();
  };

  const updateActivityInObra = async (obraId, activityId, updates) => {
    await obraService.updateActivity(obraId, activityId, updates);
    await syncObraAfterSubChange(obraId);
    await loadObras();
  };

  const removeActivityFromObra = async (obraId, activityId) => {
    await obraService.removeActivity(obraId, activityId);
    await syncObraAfterSubChange(obraId);
    await loadObras();
  };

  // ─── Fotos ───────────────────────────────────────────────────────────────

  const addPhotoToObra = async (obraId, photo) => {
    let preparedPhoto = {
      uri: photo.uri,
      thumbnailUri: photo.thumbnailUri ?? null,
    };

    if (photo.uri) {
      preparedPhoto = await preparePhotoForSave(photo.uri);
    }

    let photoUri = preparedPhoto.uri || photo.uri;
    let thumbnailUri = preparedPhoto.thumbnailUri || photo.thumbnailUri || null;

    if (user?.id && photo.uri) {
      try {
        photoUri = await uploadPhotoToStorage(photoUri, obraId);
        if (thumbnailUri) {
          thumbnailUri = await uploadPhotoToStorage(thumbnailUri, obraId, { thumbnail: true });
        }
      } catch (uploadErr) {
        console.warn('[ObraContext] Erro ao fazer upload da foto:', uploadErr.message);
        throw new Error('Não foi possível fazer upload da foto. Verifique a conexão e se o bucket "photos" está criado e público no Supabase.');
      }
    }

    await obraService.addPhoto(obraId, { ...photo, uri: photoUri, thumbnailUri });
    await syncObraAfterSubChange(obraId);
    await loadObras();
  };

  const updatePhotoInObra = async (obraId, photoId, updates) => {
    await obraService.updatePhoto(obraId, photoId, updates);
    await syncObraAfterSubChange(obraId);
    await loadObras();
  };

  const removePhotoFromObra = async (obraId, photoId) => {
    await obraService.removePhoto(obraId, photoId);
    await syncObraAfterSubChange(obraId);
    await loadObras();
  };

  // ─── Materiais da obra ───────────────────────────────────────────────────

  const addMaterialToObra = async (obraId, material) => {
    await obraService.addMaterial(obraId, material);
    await syncObraAfterSubChange(obraId);
    await loadObras();
  };

  const updateMaterialInObra = async (obraId, materialId, updates) => {
    await obraService.updateMaterial(obraId, materialId, updates);
    await syncObraAfterSubChange(obraId);
    await loadObras();
  };

  const removeMaterialFromObra = async (obraId, materialId) => {
    await obraService.removeMaterial(obraId, materialId);
    await syncObraAfterSubChange(obraId);
    await loadObras();
  };

  return (
    <ObraContext.Provider
      value={{
        obras,
        loading,
        loadObras,
        addObra,
        updateObra,
        removeObra,
        getObra,
        addDocumentToObra,
        updateDocumentInObra,
        removeDocumentFromObra,
        addActivityToObra,
        updateActivityInObra,
        removeActivityFromObra,
        addPhotoToObra,
        updatePhotoInObra,
        removePhotoFromObra,
        addMaterialToObra,
        updateMaterialInObra,
        removeMaterialFromObra,
      }}
    >
      {children}
    </ObraContext.Provider>
  );
}

export function useObras() {
  const context = useContext(ObraContext);
  if (!context) {
    throw new Error('useObras deve ser usado dentro de <ObraProvider>');
  }
  return context;
}
