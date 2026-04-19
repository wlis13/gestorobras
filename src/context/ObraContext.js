// src/context/ObraContext.js
import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { AppState } from 'react-native';
import { obraService } from '../services/obraService';

// 1. Cria o contexto
const ObraContext = createContext(null);

// 2. Provider — envolve toda a aplicação
export function ObraProvider({ children }) {
  const [obras, setObras] = useState([]);
  const [loading, setLoading] = useState(true);

  // Carrega obras do AsyncStorage ao iniciar
  const loadObras = useCallback(async () => {
    setLoading(true);
    try {
      const data = await obraService.getObras();
      setObras(data);
    } catch (error) {
      console.error('[Context] Erro ao carregar obras:', error);
    } finally {
      setLoading(false);
    }
  }, []);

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

  // Adiciona uma nova obra
  const addObra = async (obraData) => {
    const newObra = await obraService.createObra(obraData);
    await loadObras();
    return newObra;
  };

  // Atualiza uma obra existente
  const updateObra = async (id, updates) => {
    const updated = await obraService.updateObra(id, updates);
    await loadObras();
    return updated;
  };

  // Remove uma obra
  const removeObra = async (id) => {
    await obraService.deleteObra(id);
    await loadObras();
  };

  // Busca uma obra pelo id (memória local, sem async)
  const getObra = (id) => obras.find((o) => o.id === id) || null;

  // Adiciona documento e recarrega
  const addDocumentToObra = async (obraId, document) => {
    await obraService.addDocument(obraId, document);
    await loadObras();
  };

  // Atualiza um documento existente
  const updateDocumentInObra = async (obraId, documentId, updates) => {
    await obraService.updateDocument(obraId, documentId, updates);
    await loadObras();
  };

  // Remove um documento
  const removeDocumentFromObra = async (obraId, documentId) => {
    await obraService.removeDocument(obraId, documentId);
    await loadObras();
  };

  // Adiciona atividade e recarrega
  const addActivityToObra = async (obraId, activity) => {
    await obraService.addActivity(obraId, activity);
    await loadObras();
  };

  // Atualiza uma atividade existente
  const updateActivityInObra = async (obraId, activityId, updates) => {
    await obraService.updateActivity(obraId, activityId, updates);
    await loadObras();
  };

  // Remove uma atividade
  const removeActivityFromObra = async (obraId, activityId) => {
    await obraService.removeActivity(obraId, activityId);
    await loadObras();
  };

  // Adiciona foto e recarrega
  const addPhotoToObra = async (obraId, photo) => {
    await obraService.addPhoto(obraId, photo);
    await loadObras();
  };

  // Atualiza uma foto existente (ex: alterar categoria)
  const updatePhotoInObra = async (obraId, photoId, updates) => {
    await obraService.updatePhoto(obraId, photoId, updates);
    await loadObras();
  };

  // Remove uma foto
  const removePhotoFromObra = async (obraId, photoId) => {
    await obraService.removePhoto(obraId, photoId);
    await loadObras();
  };

  // Adiciona material e recarrega
  const addMaterialToObra = async (obraId, material) => {
    await obraService.addMaterial(obraId, material);
    await loadObras();
  };

  // Atualiza um material existente na obra
  const updateMaterialInObra = async (obraId, materialId, updates) => {
    await obraService.updateMaterial(obraId, materialId, updates);
    await loadObras();
  };

  // Remove um material da obra
  const removeMaterialFromObra = async (obraId, materialId) => {
    await obraService.removeMaterial(obraId, materialId);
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

// 3. Hook personalizado — facilita o uso em qualquer componente
export function useObras() {
  const context = useContext(ObraContext);
  if (!context) {
    throw new Error('useObras deve ser usado dentro de <ObraProvider>');
  }
  return context;
}
