// src/context/ThemeContext.js
//
// Tema global a partir da paleta de cores da empresa
// (companies.color_palette, paletas definidas em
// src/services/companyService.js -> COLOR_PALETTES / getPalette).
//
// Como funciona:
//   - Na abertura do app, a última paleta aplicada é lida do
//     AsyncStorage e aplicada de imediato (sem esperar rede/login).
//   - Ao salvar em "Minha Empresa", a tela chama applyPalette(...) e o
//     tema muda na hora em header/menu/botões/telas que usam useTheme().
//   - AppNavigator (patch desta entrega) também busca a empresa do
//     usuário logado e chama applyPalette(company.color_palette), para
//     um aparelho novo já abrir com a paleta da empresa.
//   - useTheme() tem fallback para a paleta padrão quando ainda não há
//     ThemeProvider na árvore: nenhum componente quebra se a integração
//     no App.js atrasar, só não reage à troca de paleta.
//
// Integração (coordenador): envolver a árvore no App.js com
// <ThemeProvider> por fora de AuthProvider/AppNavigator. Ver App.js
// desta entrega e INTEGRACAO.md.

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { COLOR_PALETTES, getPalette } from '../services/companyService';
import { colors as baseColors } from '../styles/globalStyles';

export const THEME_PALETTE_STORAGE_KEY = '@gestor_obras:color_palette';

// Fundos suaves por paleta: mantêm a leitura atual (fundo claro, cards
// brancos) e só tingem o fundo com a identidade da empresa.
const PALETTE_SURFACES = {
  'azul-industrial': { background: '#F5F7FA', primarySoft: '#E8EFF7' },
  'verde-oficina': { background: '#F3F7F3', primarySoft: '#E3F0E6' },
  'grafite-laranja': { background: '#F6F5F4', primarySoft: '#ECEEF1' },
  'vermelho-automotivo': { background: '#FAF5F5', primarySoft: '#F6E8E8' },
};

export function buildThemeColors(paletteId) {
  const palette = getPalette(paletteId);
  const surfaces = PALETTE_SURFACES[palette.id] || PALETTE_SURFACES[COLOR_PALETTES[0].id];
  return {
    ...baseColors,
    primary: palette.primary,
    secondary: palette.secondary,
    accent: palette.accent,
    background: surfaces.background,
    primarySoft: surfaces.primarySoft,
    // Texto/ícone sobre primary/secondary (paletas são escuras o
    // suficiente para branco) e sobre accent (sempre escuro: os accents
    // são amarelo/laranja claros).
    onPrimary: '#FFFFFF',
    onSecondary: '#FFFFFF',
    onAccent: '#1A1A2E',
  };
}

const DEFAULT_PALETTE_ID = COLOR_PALETTES[0].id;

function normalizePaletteId(paletteId) {
  return COLOR_PALETTES.some((palette) => palette.id === paletteId)
    ? paletteId
    : DEFAULT_PALETTE_ID;
}

const ThemeContext = createContext(null);

export function ThemeProvider({ children }) {
  const [paletteId, setPaletteId] = useState(DEFAULT_PALETTE_ID);
  const [themeReady, setThemeReady] = useState(false);
  // Evita que a leitura inicial do AsyncStorage sobrescreva uma paleta
  // aplicada (ex.: salvar em Minha Empresa) enquanto ela ainda lia.
  const appliedRef = useRef(false);

  useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem(THEME_PALETTE_STORAGE_KEY)
      .then((stored) => {
        if (mounted && stored && !appliedRef.current) {
          setPaletteId(normalizePaletteId(stored));
        }
      })
      .catch(() => {
        // Sem leitura local, segue com a paleta padrão.
      })
      .finally(() => {
        if (mounted) setThemeReady(true);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const applyPalette = useCallback((nextPaletteId) => {
    if (!nextPaletteId) return;
    const normalized = normalizePaletteId(nextPaletteId);
    appliedRef.current = true;
    setPaletteId((current) => (current === normalized ? current : normalized));
    AsyncStorage.setItem(THEME_PALETTE_STORAGE_KEY, normalized).catch(() => {
      // Persistência é best-effort: o tema já vale nesta sessão e a
      // paleta continua salva na empresa (companies.color_palette).
    });
  }, []);

  // Aceita a empresa inteira ou só o id da paleta.
  const applyCompanyPalette = useCallback(
    (companyOrPaletteId) => {
      const id =
        typeof companyOrPaletteId === 'string'
          ? companyOrPaletteId
          : companyOrPaletteId?.color_palette;
      if (id) applyPalette(id);
    },
    [applyPalette]
  );

  const value = useMemo(
    () => ({
      paletteId,
      palette: getPalette(paletteId),
      colors: buildThemeColors(paletteId),
      themeReady,
      applyPalette,
      applyCompanyPalette,
    }),
    [paletteId, themeReady, applyPalette, applyCompanyPalette]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

const FALLBACK_THEME = {
  paletteId: DEFAULT_PALETTE_ID,
  palette: getPalette(DEFAULT_PALETTE_ID),
  colors: buildThemeColors(DEFAULT_PALETTE_ID),
  themeReady: true,
  applyPalette: () => {},
  applyCompanyPalette: () => {},
};

export function useTheme() {
  return useContext(ThemeContext) || FALLBACK_THEME;
}

export default ThemeContext;
