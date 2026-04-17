// src/services/obraService.js
import { storageService } from './storage';
import { generateId } from '../utils/helpers';

export const obraService = {
  /** Cria uma nova obra e salva no storage */
  createObra: async (obraData) => {
    const obras = await storageService.getObras();
    const newObra = {
      id: generateId(),
      name: obraData.name?.trim() || '',
      client: obraData.client?.trim() || '',
      description: obraData.description?.trim() || '',
      address: obraData.address?.trim() || '',
      status: obraData.status || 'Em andamento',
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
    const obras = await storageService.getObras();
    const updatedObras = obras.map((obra) =>
      obra.id === id
        ? { ...obra, ...updates, updatedAt: new Date().toISOString() }
        : obra
    );
    await storageService.saveObras(updatedObras);
    return updatedObras.find((o) => o.id === id);
  },

  /** Remove uma obra pelo id */
  deleteObra: async (id) => {
    const obras = await storageService.getObras();
    await storageService.saveObras(obras.filter((o) => o.id !== id));
    return true;
  },

  /** Adiciona um documento a uma obra */
  addDocument: async (obraId, document) => {
    const obras = await storageService.getObras();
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
    const obras = await storageService.getObras();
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
    const obras = await storageService.getObras();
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
    const obras = await storageService.getObras();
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
    const obras = await storageService.getObras();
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
    const obras = await storageService.getObras();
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
    const obras = await storageService.getObras();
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
    const obras = await storageService.getObras();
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
    const obras = await storageService.getObras();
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
    const obras = await storageService.getObras();
    const updated = obras.map((obra) =>
      obra.id === obraId
        ? {
          ...obra,
          materials: [
            ...obra.materials,
            { ...material, id: generateId() },
          ],
          updatedAt: new Date().toISOString(),
        }
        : obra
    );
    await storageService.saveObras(updated);
  },

  /** Atualiza um material dentro de uma obra */
  updateMaterial: async (obraId, materialId, updates) => {
    const obras = await storageService.getObras();
    const updated = obras.map((obra) =>
      obra.id === obraId
        ? {
          ...obra,
          materials: obra.materials.map((m) =>
            m.id === materialId ? { ...m, ...updates } : m
          ),
          updatedAt: new Date().toISOString(),
        }
        : obra
    );
    await storageService.saveObras(updated);
  },

  /** Remove um material de uma obra */
  removeMaterial: async (obraId, materialId) => {
    const obras = await storageService.getObras();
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