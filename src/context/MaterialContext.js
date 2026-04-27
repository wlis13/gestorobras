// src/context/MaterialContext.js
import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { materialService } from '../services/materialService';
import { useObras } from './ObraContext';
import { useAuth } from './AuthContext';

import { supabase } from '../services/supabase';
import { CONSUMPTION_UNITS, DIRECT_PURCHASE_TYPE } from '../utils/materials';

const MATERIALS_KEY = '@gestor_obras:materials';

const DEFAULT_UNIT = CONSUMPTION_UNITS[2]; // 'litros (L)'

async function uploadMaterialImageToStorage(localUri) {
  // URI já é uma URL pública — não precisa re-fazer upload
  if (!localUri || localUri.startsWith('http')) return localUri;

  const clean = localUri.split('?')[0];
  const ext = clean.split('.').pop()?.toLowerCase() || 'jpg';
  const safeExt = ['jpg', 'jpeg', 'png', 'webp', 'heic'].includes(ext) ? ext : 'jpg';
  const mimeType = safeExt === 'png' ? 'image/png' : 'image/jpeg';
  const fileName = `materials/${Date.now()}.${safeExt}`;

  const response = await fetch(localUri);
  const blob = await response.blob();

  const { data, error } = await supabase.storage
    .from('photos')
    .upload(fileName, blob, { contentType: mimeType, upsert: false });

  if (error) throw error;

  const { publicURL } = supabase.storage.from('photos').getPublicUrl(data.Key);
  if (!publicURL) throw new Error('Bucket "photos" não está configurado como público no Supabase.');
  return publicURL;
}

function mapSupabaseRow(row) {
  const unit = row.unit || DEFAULT_UNIT;
  return {
    id: row.id,
    name: row.name || '',
    densityKgPerLiter: row.density_kg_per_liter ?? 1,
    consumptionPerSquareMeter: row.consumption_per_m2 ?? 0,
    consumptionUnit: unit,
    purchaseType: DIRECT_PURCHASE_TYPE,
    purchaseUnitQuantity: 1,
    purchaseUnit: unit,
    purchasePrice: row.price ?? 0,
    image: row.image || null,
    technicalSheetFile: null,
    technicalSheetLink: row.technical_sheet || '',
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

  const loadMaterials = useCallback(async () => {
    setLoading(true);
    try {
      if (user?.id) {
        const { data, error } = await supabase
          .from('materials')
          .select('*');

        if (!error) {
          // Supabase respondeu sem erro — usar seus dados (mesmo que vazio)
          const mapped = (data ?? []).map(mapSupabaseRow);
          // Salva no AsyncStorage para que obraService encontre os materiais pelo ID do Supabase
          await AsyncStorage.setItem(MATERIALS_KEY, JSON.stringify(mapped));
          setMaterials(mapped);
          return;
        }

        console.warn('[MaterialContext] Supabase indisponível, usando AsyncStorage:', error.message);
      }

      // Fallback: sem user.id ou erro de rede
      const local = await materialService.getMaterials();
      setMaterials(local);
    } catch (err) {
      console.error('[MaterialContext] Erro ao carregar materiais:', err);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadMaterials();
  }, [loadMaterials]);

  const addMaterial = async (materialData) => {
    if (user?.role !== 'admin') {
      throw new Error('Acesso restrito');
    }

    if (user?.id) {
      let imageUrl = materialData.image || null;
      if (imageUrl) {
        imageUrl = await uploadMaterialImageToStorage(imageUrl);
      }

      const { data, error } = await supabase.from('materials').insert([{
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
      }]).select();

      if (error) {
        console.error('[MaterialContext] Erro ao salvar no Supabase:', error.message, error);
        throw error;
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
    if (user?.id) {
      let imageUrl = updates.image || null;
      if (imageUrl) {
        imageUrl = await uploadMaterialImageToStorage(imageUrl);
      }

      const { error } = await supabase
        .from('materials')
        .update({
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
        })
        .eq('id', id);

      if (error) {
        console.error('[MaterialContext] Erro ao atualizar no Supabase:', error.message);
        throw error;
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
