// src/context/ObraContext.js
import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { AppState } from 'react-native';
import { obraService } from '../services/obraService';
import { storageService } from '../services/storage';
import { useAuth } from './AuthContext';
import { supabase } from '../services/supabase';
import { preparePhotoForSave } from '../utils/photoProcessing';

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
    tools: obra.tools ?? [],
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

  // Multi-empresa: a empresa dona e sempre a empresa confirmada do
  // usuario atual. Um companyId divergente vindo da obra (cache de outra
  // conta) nunca e gravado. Sem empresa confirmada nao ha sincronizacao:
  // quem chama bloqueia antes (requireCompany).
  if (companyId) {
    row.company_id = companyId;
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

// Remove do payload apenas a coluna services, se a migracao dela ainda
// nao foi aplicada. company_id NUNCA e removido: gravar obra sem empresa
// recriaria o vazamento entre contas; se a coluna faltar, a operacao
// falha e o gate de onboarding/bloqueio trata o estado.
function isMissingToolsColumnError(error) {
  const message = `${error?.message ?? ''} ${error?.details ?? ''}`;
  return message.includes('tools') && (
    message.includes('column') ||
    message.includes('schema cache') ||
    message.includes('Could not find')
  );
}

// Remove do payload apenas a coluna tools, se a migracao dela ainda nao
// foi aplicada (supabase/obra_tools.sql). As ferramentas ficam no cache
// local ate a coluna existir; company_id nunca e removido.
function stripMissingColumns(row, error) {
  let nextRow = row;
  if (isMissingServicesColumnError(error)) nextRow = withoutServicesColumn(nextRow);
  if (isMissingToolsColumnError(error)) {
    const { tools: _tools, ...rest } = nextRow;
    nextRow = rest;
  }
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
    tools: row.tools ?? [],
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

function mergeRemoteWithNewerLocal(remoteObras, localObras, companyId) {
  // O cache local ja e isolado por usuario+empresa (cacheScope), mas a
  // defesa e dupla: obra carimbada de outra empresa nunca entra, nem no
  // estado nem de volta no cache.
  const scopedLocal = localObras
    .filter((obra) => !obra.companyId || obra.companyId === companyId)
    .map((obra) => (obra.companyId ? obra : { ...obra, companyId }));
  const localById = new Map(scopedLocal.map((obra) => [obra.id, obra]));
  const remoteIds = new Set(remoteObras.map((obra) => obra.id));

  const merged = remoteObras.map((remoteObra) => {
    const localObra = localById.get(remoteObra.id);
    if (localObra && isNewerThan(localObra.updatedAt, remoteObra.updatedAt)) {
      return { ...localObra, companyId };
    }
    return remoteObra;
  });

  scopedLocal.forEach((localObra) => {
    if (!remoteIds.has(localObra.id)) {
      merged.push(localObra);
    }
  });

  return merged;
}

// ─── Provider ─────────────────────────────────────────────────────────────────

export function ObraProvider({ children }) {
  const { user, company, companyStatus } = useAuth();
  const [obras, setObras] = useState([]);
  const [loading, setLoading] = useState(true);
  const loadGenerationRef = useRef(0);

  // Empresa confirmada pelo AuthContext (fonte unica). Sem empresa
  // confirmada nao existe leitura nem escrita de obras: nada de fallback
  // legado buscando/mostrando dados de outra empresa.
  const companyId = companyStatus === 'ready' ? company?.id || null : null;

  const requireCompanyId = useCallback(() => {
    if (!user?.id || !companyId) {
      throw new Error(
        'Cadastre sua empresa ou entre com um código de convite antes de acessar as obras.'
      );
    }
    return companyId;
  }, [user?.id, companyId]);

  // Troca de conta/empresa: limpa a lista na hora, antes de recarregar,
  // para a tela nunca mostrar obras da conta anterior.
  useEffect(() => {
    setObras([]);
  }, [user?.id, companyId]);

  // Envia uma obra normalizada ao Supabase (upsert)
  const syncNewObraToSupabase = useCallback(async (obra) => {
    if (!user?.id || !companyId) return;
    if (obra?.companyId && obra.companyId !== companyId) return;
    const row = toSupabaseRow(obra, user.id, companyId);
    const { error } = await supabase
      .from('obras')
      .upsert(row);
    if (error && isMissingServicesColumnError(error)) {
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
  }, [user, companyId]);

  const syncExistingObraToSupabase = useCallback(async (obra) => {
    if (!user?.id || !obra?.id || !companyId) return;
    if (obra.companyId && obra.companyId !== companyId) return;

    const row = toSupabaseUpdateRow(obra, companyId);
    let { data, error } = await supabase
      .from('obras')
      .update(row, { returning: 'representation' })
      .eq('id', obra.id);

    if (error && isMissingServicesColumnError(error)) {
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
  }, [user, companyId]);

  // Remove uma obra do Supabase
  const syncDeleteToSupabase = useCallback(async (obraId) => {
    if (!user?.id || !companyId) return;
    const { error } = await supabase.from('obras').delete().eq('id', obraId);
    if (error) {
      console.error('[ObraContext] Erro ao deletar no Supabase:', error.message);
    }
  }, [user, companyId]);

  // Após operações em sub-entidades (activity/photo/document/material):
  // lê a obra atualizada do AsyncStorage (já normalizada) e sincroniza com Supabase
  const syncObraAfterSubChange = useCallback(async (obraId) => {
    if (!user?.id || !companyId) return;
    try {
      const all = await obraService.getObras();
      const obra = all.find((o) => o.id === obraId);
      if (obra) await syncExistingObraToSupabase(obra);
    } catch (err) {
      console.error('[ObraContext] Erro ao sincronizar pós-operação:', err);
    }
  }, [user, companyId, syncExistingObraToSupabase]);

  // Carrega obras SOMENTE da empresa confirmada do usuario.
  // Sem empresa (onboarding/bloqueio/deslogado): lista vazia, sem
  // consultar servidor nem cache. Nunca busca sem filtro de empresa.
  const loadObras = useCallback(async () => {
    const generation = loadGenerationRef.current + 1;
    loadGenerationRef.current = generation;
    const isCurrent = () => loadGenerationRef.current === generation;

    if (!user?.id || !companyId) {
      setObras([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('obras')
        .select('*')
        .eq('company_id', companyId)
        .order('created_at', { ascending: false });

      if (!isCurrent()) return;

      if (!error && data) {
        // Salva no cache isolado usuario+empresa para a normalizacao do
        // obraService. Merge so dentro do escopo (ver funcao acima).
        const remoteObras = data
          .map(fromSupabaseRow)
          .filter((obra) => obra.companyId === companyId);
        const localObras = await storageService.getObras();
        if (!isCurrent()) return;
        await storageService.saveObras(
          mergeRemoteWithNewerLocal(remoteObras, localObras, companyId)
        );
      } else if (error) {
        // Inclui coluna company_id ausente: sem filtro nao ha busca.
        // Cai para o cache isolado desta empresa (offline), nunca para
        // uma listagem geral/legada.
        console.warn('[ObraContext] Supabase indisponível, usando cache da empresa:', error.message);
      }

      const normalized = await obraService.getObras();
      if (!isCurrent()) return;
      setObras(normalized.filter((obra) => obra.companyId === companyId));
    } catch (error) {
      console.error('[ObraContext] Erro ao carregar obras:', error);
      if (isCurrent()) setObras([]);
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [user?.id, companyId]);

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
    const scopedCompanyId = requireCompanyId();
    const newObra = await obraService.createObra({
      ...obraData,
      companyId: scopedCompanyId,
    });
    await syncNewObraToSupabase(newObra);
    await loadObras();
    return newObra;
  };

  const updateObra = async (id, updates) => {
    const scopedCompanyId = requireCompanyId();
    const updated = await obraService.updateObra(id, {
      ...updates,
      companyId: scopedCompanyId,
    });
    if (updated) {
      setObras((current) => current.map((obra) => (obra.id === id ? updated : obra)));
      await syncExistingObraToSupabase(updated);
    }
    return updated;
  };

  const removeObra = async (id) => {
    requireCompanyId();
    await obraService.deleteObra(id);
    await syncDeleteToSupabase(id);
    await loadObras();
  };

  const getObra = (id) =>
    companyId ? obras.find((o) => o.id === id && o.companyId === companyId) || null : null;

  // ─── Documentos ──────────────────────────────────────────────────────────

  const addDocumentToObra = async (obraId, document) => {
    requireCompanyId();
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
    requireCompanyId();
    await obraService.updateDocument(obraId, documentId, updates);
    await syncObraAfterSubChange(obraId);
    await loadObras();
  };

  const removeDocumentFromObra = async (obraId, documentId) => {
    requireCompanyId();
    await obraService.removeDocument(obraId, documentId);
    await syncObraAfterSubChange(obraId);
    await loadObras();
  };

  // ─── Atividades ──────────────────────────────────────────────────────────

  const addActivityToObra = async (obraId, activity) => {
    requireCompanyId();
    await obraService.addActivity(obraId, activity);
    await syncObraAfterSubChange(obraId);
    await loadObras();
  };

  const updateActivityInObra = async (obraId, activityId, updates) => {
    requireCompanyId();
    await obraService.updateActivity(obraId, activityId, updates);
    await syncObraAfterSubChange(obraId);
    await loadObras();
  };

  const removeActivityFromObra = async (obraId, activityId) => {
    requireCompanyId();
    await obraService.removeActivity(obraId, activityId);
    await syncObraAfterSubChange(obraId);
    await loadObras();
  };

  // ─── Fotos ───────────────────────────────────────────────────────────────

  const addPhotoToObra = async (obraId, photo) => {
    requireCompanyId();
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
    requireCompanyId();
    await obraService.updatePhoto(obraId, photoId, updates);
    await syncObraAfterSubChange(obraId);
    await loadObras();
  };

  const removePhotoFromObra = async (obraId, photoId) => {
    requireCompanyId();
    await obraService.removePhoto(obraId, photoId);
    await syncObraAfterSubChange(obraId);
    await loadObras();
  };

  // ─── Materiais da obra ───────────────────────────────────────────────────

  const addMaterialToObra = async (obraId, material) => {
    requireCompanyId();
    await obraService.addMaterial(obraId, material);
    await syncObraAfterSubChange(obraId);
    await loadObras();
  };

  const updateMaterialInObra = async (obraId, materialId, updates) => {
    requireCompanyId();
    await obraService.updateMaterial(obraId, materialId, updates);
    await syncObraAfterSubChange(obraId);
    await loadObras();
  };

  const removeMaterialFromObra = async (obraId, materialId) => {
    requireCompanyId();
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
