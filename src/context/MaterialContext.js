// src/context/MaterialContext.js
import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { materialService } from '../services/materialService';
import { useObras } from './ObraContext';

const MaterialContext = createContext(null);

export function MaterialProvider({ children }) {
  const { loadObras } = useObras();
  const [materials, setMaterials] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadMaterials = useCallback(async () => {
    setLoading(true);
    try {
      const data = await materialService.getMaterials();
      setMaterials(data);
    } catch (error) {
      console.error('[MaterialContext] Erro ao carregar materiais:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMaterials();
  }, [loadMaterials]);

  const addMaterial = async (materialData) => {
    const newMaterial = await materialService.saveMaterial(materialData);
    setMaterials((prev) => [...prev, newMaterial]);
    await loadObras();
    return newMaterial;
  };

  const deleteMaterial = async (id) => {
    await materialService.deleteMaterial(id);
    setMaterials((prev) => prev.filter((m) => m.id !== id));
    await loadObras();
  };

  return (
    <MaterialContext.Provider
      value={{ materials, loading, loadMaterials, addMaterial, deleteMaterial }}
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
