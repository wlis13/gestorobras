// src/services/obraService.js
import { storageService } from './storage';
import { materialService } from './materialService';
import { generateId, resolveStatus } from '../utils/helpers';

const normalizeText = (value) => (value ?? '').toString().trim().toLowerCase();

const ensureArray = (value) => (Array.isArray(value) ? value : []);

const matchCatalogMaterial = (obraMaterial, catalogMaterials) => {
  if (obraMaterial?.materialId) {
    return catalogMaterials.find((item) => item.id === obraMaterial.materialId) || null;
  }

  const name = normalizeText(obraMaterial?.name);
  const unit = normalizeText(obraMaterial?.unit);

  if (!name || !unit) return null;

  return (
    catalogMaterials.find(
      (item) =>
        normalizeText(item.name) === name &&
        normalizeText(item.unit) === unit
    ) || null
  );
};

const syncObraMaterialWithCatalog = (obraMaterial, catalogMaterials) => {
  const catalogMaterial = matchCatalogMaterial(obraMaterial, catalogMaterials);
  if (!catalogMaterial) return null;

  return {
    ...obraMaterial,
    materialId: catalogMaterial.id,
    name: catalogMaterial.name,
    unit: catalogMaterial.unit,
    price: catalogMaterial.price,
    image: catalogMaterial.image ?? null,
  };
};

const hasMaterialSnapshotChanged = (currentMaterial, syncedMaterial) => (
  (currentMaterial.materialId ?? null) !== (syncedMaterial.materialId ?? null) ||
  (currentMaterial.name ?? '') !== (syncedMaterial.name ?? '') ||
  (currentMaterial.unit ?? '') !== (syncedMaterial.unit ?? '') ||
  (currentMaterial.price ?? 0) !== (syncedMaterial.price ?? 0) ||
  (currentMaterial.image ?? null) !== (syncedMaterial.image ?? null)
);

const normalizeObra = (obra, catalogMaterials) => {
  const documents = ensureArray(obra.documents);
  const activities = ensureArray(obra.activities);
  const photos = ensureArray(obra.photos);
  const originalMaterials = ensureArray(obra.materials);

  let materialsChanged = !Array.isArray(obra.materials);
  const materials = [];

  originalMaterials.forEach((material) => {
    const syncedMaterial = syncObraMaterialWithCatalog(material, catalogMaterials);

    if (!syncedMaterial) {
      materialsChanged = true;
      return;
    }

    if (hasMaterialSnapshotChanged(material, syncedMaterial)) {
      materialsChanged = true;
    }

    materials.push(syncedMaterial);
  });

  const status = resolveStatus(obra.startDate, obra.status);
  const changed = (
    documents !== obra.documents ||
    activities !== obra.activities ||
    photos !== obra.photos ||
    materialsChanged ||
    materials.length !== originalMaterials.length ||
    status !== obra.status
  );

  if (!changed) return obra;

  return {
    ...obra,
    status,
    documents,
    activities,
    photos,
    materials,
    updatedAt: new Date().toISOString(),
  };
};

const loadNormalizedData = async () => {
  const [storedObras, catalogMaterials] = await Promise.all([
    storageService.getObras(),
    materialService.getMaterials(),
  ]);

  let changed = false;
  const obras = storedObras.map((obra) => {
    const normalizedObra = normalizeObra(obra, catalogMaterials);
    if (normalizedObra !== obra) changed = true;
    return normalizedObra;
  });

  if (changed) {
    await storageService.saveObras(obras);
  }

  return { obras, catalogMaterials };
};

export const obraService = {
  /** Carrega obras normalizadas com status e materiais sincronizados */
  getObras: async () => {
    const { obras } = await loadNormalizedData();
    return obras;
  },

  /** Cria uma nova obra e salva no storage */
  createObra: async (obraData) => {
    const { obras } = await loadNormalizedData();
    const newObra = {
      id: generateId(),
      name: obraData.name?.trim() || '',
      client: obraData.client?.trim() || '',
      description: obraData.description?.trim() || '',
      address: obraData.address?.trim() || '',
      status: resolveStatus(obraData.startDate, obraData.status),
      startDate: obraData.startDate || new Date().toISOString(),
      endDate: obraData.endDate || null,
      documents: [],
      activities: [],
      photos: [],
      materials: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    await storageService.saveObras([...obras, newObra]);
    return newObra;
  },

  /** Atualiza campos de uma obra existente */
  updateObra: async (id, updates) => {
    const { obras, catalogMaterials } = await loadNormalizedData();
    let updatedObra = null;

    const updatedObras = obras.map((obra) => {
      if (obra.id !== id) return obra;

      updatedObra = normalizeObra(
        { ...obra, ...updates, updatedAt: new Date().toISOString() },
        catalogMaterials
      );

      return updatedObra;
    });

    await storageService.saveObras(updatedObras);
    return updatedObra;
  },

  /** Remove uma obra pelo id */
  deleteObra: async (id) => {
    const { obras } = await loadNormalizedData();
    await storageService.saveObras(obras.filter((o) => o.id !== id));
    return true;
  },

  /** Adiciona um documento a uma obra */
  addDocument: async (obraId, document) => {
    const { obras } = await loadNormalizedData();
    const updated = obras.map((obra) =>
      obra.id === obraId
        ? {
          ...obra,
          documents: [
            ...obra.documents,
            { ...document, id: generateId(), uploadedAt: new Date().toISOString() },
          ],
          updatedAt: new Date().toISOString(),
        }
        : obra
    );
    await storageService.saveObras(updated);
  },

  /** Adiciona uma atividade a uma obra */
  addActivity: async (obraId, activity) => {
    const { obras } = await loadNormalizedData();
    const updated = obras.map((obra) =>
      obra.id === obraId
        ? {
          ...obra,
          activities: [
            ...obra.activities,
            { ...activity, id: generateId(), date: new Date().toISOString() },
          ],
          updatedAt: new Date().toISOString(),
        }
        : obra
    );
    await storageService.saveObras(updated);
  },

  /** Adiciona uma foto a uma obra */
  addPhoto: async (obraId, photo) => {
    const { obras } = await loadNormalizedData();
    const updated = obras.map((obra) =>
      obra.id === obraId
        ? {
          ...obra,
          photos: [
            ...obra.photos,
            { ...photo, id: generateId(), date: new Date().toISOString() },
          ],
          updatedAt: new Date().toISOString(),
        }
        : obra
    );
    await storageService.saveObras(updated);
  },

  /** Atualiza uma atividade dentro de uma obra */
  updateActivity: async (obraId, activityId, updates) => {
    const { obras } = await loadNormalizedData();
    const updated = obras.map((obra) =>
      obra.id === obraId
        ? {
          ...obra,
          activities: obra.activities.map((a) =>
            a.id === activityId ? { ...a, ...updates } : a
          ),
          updatedAt: new Date().toISOString(),
        }
        : obra
    );
    await storageService.saveObras(updated);
  },

  /** Remove uma atividade de uma obra */
  removeActivity: async (obraId, activityId) => {
    const { obras } = await loadNormalizedData();
    const updated = obras.map((obra) =>
      obra.id === obraId
        ? {
          ...obra,
          activities: obra.activities.filter((a) => a.id !== activityId),
          updatedAt: new Date().toISOString(),
        }
        : obra
    );
    await storageService.saveObras(updated);
  },

  /** Atualiza uma foto dentro de uma obra */
  updatePhoto: async (obraId, photoId, updates) => {
    const { obras } = await loadNormalizedData();
    const updated = obras.map((obra) =>
      obra.id === obraId
        ? {
          ...obra,
          photos: obra.photos.map((p) =>
            p.id === photoId ? { ...p, ...updates } : p
          ),
          updatedAt: new Date().toISOString(),
        }
        : obra
    );
    await storageService.saveObras(updated);
  },

  /** Remove uma foto de uma obra */
  removePhoto: async (obraId, photoId) => {
    const { obras } = await loadNormalizedData();
    const updated = obras.map((obra) =>
      obra.id === obraId
        ? {
          ...obra,
          photos: obra.photos.filter((p) => p.id !== photoId),
          updatedAt: new Date().toISOString(),
        }
        : obra
    );
    await storageService.saveObras(updated);
  },

  /** Atualiza um documento dentro de uma obra */
  updateDocument: async (obraId, documentId, updates) => {
    const { obras } = await loadNormalizedData();
    const updated = obras.map((obra) =>
      obra.id === obraId
        ? {
          ...obra,
          documents: obra.documents.map((d) =>
            d.id === documentId ? { ...d, ...updates } : d
          ),
          updatedAt: new Date().toISOString(),
        }
        : obra
    );
    await storageService.saveObras(updated);
  },

  /** Remove um documento de uma obra */
  removeDocument: async (obraId, documentId) => {
    const { obras } = await loadNormalizedData();
    const updated = obras.map((obra) =>
      obra.id === obraId
        ? {
          ...obra,
          documents: obra.documents.filter((d) => d.id !== documentId),
          updatedAt: new Date().toISOString(),
        }
        : obra
    );
    await storageService.saveObras(updated);
  },

  /** Adiciona um material a uma obra */
  addMaterial: async (obraId, material) => {
    const { obras, catalogMaterials } = await loadNormalizedData();
    const materialId = generateId();
    const updated = obras.map((obra) =>
      obra.id === obraId
        ? {
          ...obra,
          materials: [
            ...obra.materials,
            syncObraMaterialWithCatalog(
              { ...material, id: materialId, image: material.image ?? null },
              catalogMaterials
            ) ?? { ...material, id: materialId, image: material.image ?? null },
          ],
          updatedAt: new Date().toISOString(),
        }
        : obra
    );
    await storageService.saveObras(updated);
  },

  /** Atualiza um material dentro de uma obra */
  updateMaterial: async (obraId, materialId, updates) => {
    const { obras, catalogMaterials } = await loadNormalizedData();
    const updated = obras.map((obra) =>
      obra.id === obraId
        ? {
          ...obra,
          materials: obra.materials.map((m) =>
            m.id === materialId
              ? (
                syncObraMaterialWithCatalog(
                  { ...m, ...updates, image: m.image ?? null },
                  catalogMaterials
                ) ?? { ...m, ...updates, image: m.image ?? null }
              )
              : m
          ),
          updatedAt: new Date().toISOString(),
        }
        : obra
    );
    await storageService.saveObras(updated);
  },

  /** Remove um material de uma obra */
  removeMaterial: async (obraId, materialId) => {
    const { obras } = await loadNormalizedData();
    const updated = obras.map((obra) =>
      obra.id === obraId
        ? {
          ...obra,
          materials: obra.materials.filter((m) => m.id !== materialId),
          updatedAt: new Date().toISOString(),
        }
        : obra
    );
    await storageService.saveObras(updated);
  },
};
