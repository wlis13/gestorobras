// src/services/companyService.js
//
// Fundacao multi-empresa: dados da empresa do usuario, criacao/edicao,
// upload de logo e convites de funcionarios.
//
// Convencoes (supabase-js v1, como o restante do repo):
//   - Todas as funcoes assincronas retornam { data, error } e NUNCA lancam:
//     tela/contexto decide o que mostrar, sem try/catch espalhado.
//   - Se a estrutura de empresas ainda nao foi aplicada no banco
//     (supabase/companies_foundation.sql), o erro volta com
//     code === 'COMPANY_FOUNDATION_MISSING'. O app NAO libera dados nesse
//     estado: o AuthContext bloqueia o acesso ate a estrutura ser ativada
//     (nada de fallback legado mostrando dados de outra empresa).
//   - getMyCompany devolve a linha de companies acrescida de company_role
//     (papel do usuario dentro da empresa: 'owner' | 'admin' | 'member').

import * as ImageManipulator from 'expo-image-manipulator';
import { supabase } from './supabase';

// ─── Ramos de atividade ──────────────────────────────────────────────────────

export const COMPANY_BRANCHES = [
  { id: 'revestimento-epoxi', label: 'Revestimento Epóxi e Industrial' },
  { id: 'remodelacoes', label: 'Remodelações em Geral' },
  { id: 'vendas-eletrodomesticos', label: 'Vendas de Eletrodomésticos e Eletrônicos' },
  { id: 'mecanica-autos', label: 'Mecânica de Autos' },
  { id: 'mecanica-diesel', label: 'Mecânica Diesel' },
  { id: 'oficina-motos', label: 'Oficina de Motos' },
  { id: 'outro', label: 'Outro ramo' },
];

export function getBranchLabel(branchId) {
  return COMPANY_BRANCHES.find((branch) => branch.id === branchId)?.label || 'Outro ramo';
}

// Ramos de oficina/mecânica: a linguagem do app muda (obra -> serviço,
// materiais -> peças, sem ferramentas no orçamento).
export const WORKSHOP_BRANCH_IDS = ['mecanica-autos', 'mecanica-diesel', 'oficina-motos'];

export function isWorkshopBranch(branchOrCompany) {
  const branchId =
    typeof branchOrCompany === 'string'
      ? branchOrCompany
      : branchOrCompany?.branch;
  return WORKSHOP_BRANCH_IDS.includes(branchId);
}

// Catálogo padrão Globalnavy: somente para revestimento epóxi/industrial
// (decisão de Wlisses em 2026-12-18). O ramo é um só no cadastro:
// 'revestimento-epoxi', com rótulo "Revestimento Epóxi e Industrial".
// Outros ramos e empresa sem ramo definido veem só os materiais próprios.
// Isto restringe a LISTAGEM/seleção no catálogo; a resolução de itens
// Globalnavy já usados em obras/orçamentos antigos continua funcionando
// (ver getMaterial no MaterialContext).
export const GLOBALNAVY_BRANCH_IDS = ['revestimento-epoxi'];

export function canSeeGlobalNavyCatalog(branchOrCompany) {
  const branchId =
    typeof branchOrCompany === 'string'
      ? branchOrCompany
      : branchOrCompany?.branch;
  return GLOBALNAVY_BRANCH_IDS.includes(branchId);
}

// Termos de exibição por ramo. As chaves de dados (obras, materiais)
// não mudam; só os rótulos mostrados ao usuário.
export function getBranchTerms(branchOrCompany) {
  if (isWorkshopBranch(branchOrCompany)) {
    return {
      isWorkshop: true,
      work: 'Serviço',
      works: 'Serviços',
      workLower: 'serviço',
      worksLower: 'serviços',
      newWork: 'Novo Serviço',
      editWork: 'Editar Serviço',
      catalog: 'Catálogo de Peças',
      material: 'Peça',
      materials: 'Peças',
      materialLower: 'peça',
      materialsLower: 'peças',
    };
  }
  return {
    isWorkshop: false,
    work: 'Obra',
    works: 'Obras',
    workLower: 'obra',
    worksLower: 'obras',
    newWork: 'Nova Obra',
    editWork: 'Editar Obra',
    catalog: 'Catálogo de Materiais',
    material: 'Material',
    materials: 'Materiais',
    materialLower: 'material',
    materialsLower: 'materiais',
  };
}

// ─── Paletas de cores ────────────────────────────────────────────────────────
// 'azul-industrial' usa as cores atuais do app (src/styles/globalStyles.js),
// para a BSS manter a identidade visual de hoje.

export const COLOR_PALETTES = [
  {
    id: 'azul-industrial',
    name: 'Azul industrial',
    primary: '#1E3A5F',
    secondary: '#2E86AB',
    accent: '#F6AE2D',
  },
  {
    id: 'verde-oficina',
    name: 'Verde oficina',
    primary: '#14532D',
    secondary: '#16A34A',
    accent: '#F59E0B',
  },
  {
    id: 'grafite-laranja',
    name: 'Grafite e laranja',
    primary: '#1F2937',
    secondary: '#4B5563',
    accent: '#F97316',
  },
  {
    id: 'vermelho-automotivo',
    name: 'Vermelho automotivo',
    primary: '#7F1D1D',
    secondary: '#DC2626',
    accent: '#FACC15',
  },
];

export function getPalette(paletteId) {
  return COLOR_PALETTES.find((palette) => palette.id === paletteId) || COLOR_PALETTES[0];
}

// ─── Modulos de orcamento padrao por ramo ────────────────────────────────────
// Gravados em companies.budget_modules na criacao; a tela de orcamento podera
// mostrar/ocultar secoes conforme o ramo. Chaves estaveis (nao renomear).

export const BUDGET_MODULE_KEYS = [
  'area_m2',
  'materiais',
  'etapas',
  'mao_de_obra',
  'produtos',
  'garantia',
  'veiculo',
  'deslocamento',
];

const modules = (overrides) => ({
  area_m2: false,
  materiais: false,
  etapas: false,
  mao_de_obra: false,
  produtos: false,
  garantia: false,
  veiculo: false,
  deslocamento: false,
  ...overrides,
});

export const DEFAULT_BUDGET_MODULES = {
  'revestimento-epoxi': modules({
    area_m2: true, materiais: true, etapas: true, mao_de_obra: true,
    garantia: true, deslocamento: true,
  }),
  remodelacoes: modules({
    area_m2: true, materiais: true, etapas: true, mao_de_obra: true,
    garantia: true, deslocamento: true,
  }),
  'vendas-eletrodomesticos': modules({
    produtos: true, garantia: true, deslocamento: true,
  }),
  'mecanica-autos': modules({
    materiais: true, etapas: true, mao_de_obra: true, produtos: true,
    garantia: true, veiculo: true,
  }),
  'mecanica-diesel': modules({
    materiais: true, etapas: true, mao_de_obra: true, produtos: true,
    garantia: true, veiculo: true,
  }),
  'oficina-motos': modules({
    materiais: true, etapas: true, mao_de_obra: true, produtos: true,
    garantia: true, veiculo: true,
  }),
  outro: modules({
    materiais: true, etapas: true, mao_de_obra: true, produtos: true,
    garantia: true, deslocamento: true,
  }),
};

export function getDefaultBudgetModules(branchId) {
  return { ...(DEFAULT_BUDGET_MODULES[branchId] || DEFAULT_BUDGET_MODULES.outro) };
}

// ─── Erros amigaveis / deteccao de fundacao ausente ──────────────────────────

export const COMPANY_FOUNDATION_MISSING_MESSAGE =
  'A estrutura de empresas ainda não foi ativada no banco de dados. ' +
  'Por segurança, nenhum dado de empresa é exibido até ela ser ativada.';

export function isCompanyFoundationMissing(error) {
  if (!error) return false;
  if (error.code === 'COMPANY_FOUNDATION_MISSING') return true;
  const message = `${error.message ?? ''} ${error.details ?? ''} ${error.hint ?? ''}`.toLowerCase();
  const mentionsCompanyStructure =
    message.includes('companies') ||
    message.includes('company_id') ||
    message.includes('company_role') ||
    message.includes('company_invites') ||
    message.includes('create_my_company') ||
    message.includes('accept_company_invite') ||
    message.includes('preview_company_invite');
  const missingObject =
    message.includes('does not exist') ||
    message.includes('could not find') ||
    message.includes('schema cache') ||
    message.includes('relation') ||
    error.code === '42P01' || // undefined_table
    error.code === '42703' || // undefined_column
    error.code === '42883' || // undefined_function
    error.code === 'PGRST202' || // rpc nao encontrada (PostgREST)
    error.code === 'PGRST205'; // tabela nao encontrada (PostgREST)
  return mentionsCompanyStructure && missingObject;
}

function friendlyError(error, fallbackMessage) {
  if (isCompanyFoundationMissing(error)) {
    return {
      message: COMPANY_FOUNDATION_MISSING_MESSAGE,
      code: 'COMPANY_FOUNDATION_MISSING',
      originalError: error,
    };
  }
  return {
    message: error?.message || fallbackMessage,
    code: error?.code || null,
    originalError: error || null,
  };
}

/**
 * Traduz erros das RPCs de convite/criacao para mensagens claras, sem
 * expor o texto cru do banco. Retorna null se nao reconhecer o erro.
 */
function mapCompanyRpcError(error) {
  const message = `${error?.message ?? ''} ${error?.details ?? ''}`.toLowerCase();
  if (!message.trim()) return null;

  const alreadyHasCompany =
    message.includes('already') ||
    message.includes('ja pertence') ||
    message.includes('já pertence') ||
    message.includes('ja tem uma empresa') ||
    message.includes('já tem uma empresa') ||
    message.includes('ja possui') ||
    message.includes('já possui') ||
    message.includes('already_has_company') ||
    message.includes('already has a company');
  if (alreadyHasCompany) {
    return {
      message:
        'Sua conta já está vinculada a uma empresa. Para entrar em outra, ' +
        'use uma conta sem empresa ou peça ao dono para remover seu vínculo atual.',
      code: 'COMPANY_ALREADY_EXISTS',
      originalError: error,
    };
  }
  if (message.includes('expir')) {
    return {
      message: 'Este código de convite expirou. Peça um novo código ao dono da empresa.',
      code: 'INVITE_EXPIRED',
      originalError: error,
    };
  }
  if (
    message.includes('utilizado') ||
    message.includes('already used') ||
    message.includes('revog') ||
    message.includes('revoked')
  ) {
    return {
      message: 'Este código de convite já foi utilizado ou foi revogado. Peça um novo código ao dono da empresa.',
      code: 'INVITE_ALREADY_USED',
      originalError: error,
    };
  }
  if (
    (message.includes('email') || message.includes('e-mail')) &&
    (message.includes('diferente') || message.includes('mismatch') || message.includes('outro') || message.includes('not match'))
  ) {
    return {
      message: 'Este convite foi criado para outro e-mail. Entre com a conta do e-mail convidado.',
      code: 'INVITE_EMAIL_MISMATCH',
      originalError: error,
    };
  }
  if (
    message.includes('invalid') ||
    message.includes('invalido') ||
    message.includes('inválido') ||
    message.includes('not found') ||
    message.includes('nao encontrado') ||
    message.includes('não encontrado')
  ) {
    return {
      message: 'Código de convite inválido. Confira o código e tente novamente.',
      code: 'INVITE_INVALID',
      originalError: error,
    };
  }
  return null;
}

function rpcFriendlyError(error, fallbackMessage) {
  if (isCompanyFoundationMissing(error)) return friendlyError(error, fallbackMessage);
  return mapCompanyRpcError(error) || friendlyError(error, fallbackMessage);
}

// ─── Cache curto da empresa do usuario ───────────────────────────────────────
// ObraContext/MaterialContext consultam a empresa a cada carregamento; o
// cache evita uma ida ao banco por tela. Invalidado em toda mutacao daqui.

const CACHE_TTL_MS = 60 * 1000;
let companyCache = { userId: null, company: null, fetchedAt: 0 };

export function clearCompanyCache() {
  companyCache = { userId: null, company: null, fetchedAt: 0 };
}

function cacheCompany(userId, company) {
  companyCache = { userId, company, fetchedAt: Date.now() };
}

// ─── Sanitizacao do payload ──────────────────────────────────────────────────

const COMPANY_FIELDS = [
  'name', 'legal_name', 'tax_id', 'address', 'postal_code', 'city',
  'phone', 'email', 'website', 'logo_url', 'branch', 'color_palette',
  'budget_modules',
];

function sanitizeCompanyData(data = {}) {
  const payload = {};
  COMPANY_FIELDS.forEach((field) => {
    if (data[field] === undefined) return;
    const value = data[field];
    if (field === 'budget_modules') {
      payload[field] = value && typeof value === 'object' ? value : {};
    } else {
      const text = value === null ? '' : String(value).trim();
      payload[field] = text === '' ? null : text;
    }
  });
  if (payload.name) payload.name = payload.name.trim();
  return payload;
}

function withBranchDefaults(payload) {
  const branch = payload.branch || 'outro';
  return {
    ...payload,
    branch,
    color_palette: payload.color_palette || COLOR_PALETTES[0].id,
    budget_modules:
      payload.budget_modules && Object.keys(payload.budget_modules).length > 0
        ? payload.budget_modules
        : getDefaultBudgetModules(branch),
  };
}

// ─── Empresa do usuario ──────────────────────────────────────────────────────

/**
 * Empresa vinculada ao usuario, ou data=null se ele ainda nao tem empresa
 * (estado normal antes do cadastro/convite). Nunca lanca.
 */
export async function getMyCompany(userId, options = {}) {
  if (!userId) return { data: null, error: null };

  if (
    !options.forceRefresh &&
    companyCache.userId === userId &&
    Date.now() - companyCache.fetchedAt < CACHE_TTL_MS
  ) {
    return { data: companyCache.company, error: null };
  }

  try {
    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('company_id, company_role')
      .eq('id', userId)
      .single();

    if (profileError) {
      if (isCompanyFoundationMissing(profileError)) {
        return { data: null, error: friendlyError(profileError) };
      }
      // PGRST116: profile ainda nao criado (primeiro login). Sem vinculo
      // confirmado, o destino e o onboarding — nunca dados de outra
      // empresa. Nao cacheia: o profile pode ser criado logo em seguida.
      if (profileError.code === 'PGRST116') {
        return { data: null, error: null };
      }
      // Qualquer outro erro (rede, RLS) NAO significa "sem empresa":
      // devolve o erro para o AuthContext bloquear sem liberar dados,
      // em vez de fingir que o usuario nao tem empresa.
      return {
        data: null,
        error: friendlyError(profileError, 'Não foi possível confirmar sua empresa.'),
      };
    }

    if (profile?.company_id) {
      const { data: company, error: companyError } = await supabase
        .from('companies')
        .select('*')
        .eq('id', profile.company_id)
        .single();

      if (companyError) {
        return { data: null, error: friendlyError(companyError, 'Não foi possível carregar sua empresa.') };
      }

      const result = { ...company, company_role: profile.company_role || 'member' };
      cacheCompany(userId, result);
      return { data: result, error: null };
    }

    // Sem vinculo: pode existir uma empresa criada por este usuario numa
    // tentativa anterior que falhou ao vincular o profile. Recupera e tenta
    // revincular (se a RLS de profiles nao permitir, devolve a empresa
    // mesmo assim para a tela nao pedir cadastro duplicado).
    const { data: orphans, error: orphanError } = await supabase
      .from('companies')
      .select('*')
      .eq('created_by', userId)
      .order('created_at', { ascending: false })
      .limit(1);

    if (orphanError && isCompanyFoundationMissing(orphanError)) {
      return { data: null, error: friendlyError(orphanError) };
    }

    if (!orphanError && orphans?.length > 0) {
      const company = orphans[0];
      await supabase
        .from('profiles')
        .update({ company_id: company.id, company_role: 'owner' })
        .eq('id', userId);
      const result = { ...company, company_role: 'owner' };
      cacheCompany(userId, result);
      return { data: result, error: null };
    }

    cacheCompany(userId, null);
    return { data: null, error: null };
  } catch (error) {
    return { data: null, error: friendlyError(error, 'Não foi possível carregar sua empresa.') };
  }
}

/**
 * Cria a empresa e vincula o usuario como owner.
 * Caminho oficial: RPC create_my_company (transacao no banco). Se a RPC nao
 * existir (fundacao parcial/antiga), cai para insert + update do profile.
 */
export async function createCompany(userId, data) {
  if (!userId) {
    return { data: null, error: { message: 'Usuário não autenticado.', code: null } };
  }

  const payload = withBranchDefaults(sanitizeCompanyData(data));
  if (!payload.name) {
    return { data: null, error: { message: 'Informe o nome da empresa.', code: null } };
  }

  try {
    const { data: rpcCompany, error: rpcError } = await supabase.rpc('create_my_company', {
      p_name: payload.name,
      p_legal_name: payload.legal_name ?? null,
      p_tax_id: payload.tax_id ?? null,
      p_address: payload.address ?? null,
      p_postal_code: payload.postal_code ?? null,
      p_city: payload.city ?? null,
      p_phone: payload.phone ?? null,
      p_email: payload.email ?? null,
      p_website: payload.website ?? null,
      p_logo_url: payload.logo_url ?? null,
      p_branch: payload.branch,
      p_color_palette: payload.color_palette,
      p_budget_modules: payload.budget_modules,
    });

    if (!rpcError && rpcCompany) {
      const company = Array.isArray(rpcCompany) ? rpcCompany[0] : rpcCompany;
      const result = { ...company, company_role: 'owner' };
      cacheCompany(userId, result);
      return { data: result, error: null };
    }

    if (rpcError && !isCompanyFoundationMissing(rpcError)) {
      return { data: null, error: rpcFriendlyError(rpcError, 'Não foi possível criar a empresa.') };
    }

    // Fallback sem RPC: cria a empresa e vincula o profile em seguida.
    const { data: inserted, error: insertError } = await supabase
      .from('companies')
      .insert([{ ...payload, created_by: userId }])
      .select();

    if (insertError || !inserted?.length) {
      return {
        data: null,
        error: friendlyError(insertError, 'Não foi possível criar a empresa.'),
      };
    }

    const company = inserted[0];
    const { data: updatedProfile, error: linkError } = await supabase
      .from('profiles')
      .update({ company_id: company.id, company_role: 'owner' })
      .eq('id', userId)
      .select();

    const result = { ...company, company_role: 'owner' };
    cacheCompany(userId, result);

    if (linkError || !updatedProfile?.length) {
      return {
        data: result,
        error: {
          message:
            'A empresa foi criada, mas não foi possível vincular seu usuário a ela. ' +
            'Feche e abra esta tela para tentar novamente.',
          code: 'COMPANY_LINK_FAILED',
          originalError: linkError || null,
        },
      };
    }

    return { data: result, error: null };
  } catch (error) {
    return { data: null, error: friendlyError(error, 'Não foi possível criar a empresa.') };
  }
}

/** Atualiza dados da empresa (RLS: somente owner/admin da propria empresa). */
export async function updateCompany(companyId, data) {
  if (!companyId) {
    return { data: null, error: { message: 'Empresa não identificada.', code: null } };
  }

  const payload = sanitizeCompanyData(data);
  if (payload.name !== undefined && !payload.name) {
    return { data: null, error: { message: 'Informe o nome da empresa.', code: null } };
  }

  try {
    const { data: updated, error } = await supabase
      .from('companies')
      .update({ ...payload, updated_at: new Date().toISOString() })
      .eq('id', companyId)
      .select();

    if (error) {
      return { data: null, error: friendlyError(error, 'Não foi possível salvar a empresa.') };
    }
    if (!updated?.length) {
      return {
        data: null,
        error: {
          message: 'Sem permissão para editar esta empresa (somente dono ou administrador).',
          code: 'COMPANY_UPDATE_DENIED',
        },
      };
    }

    clearCompanyCache();
    return { data: updated[0], error: null };
  } catch (error) {
    return { data: null, error: friendlyError(error, 'Não foi possível salvar a empresa.') };
  }
}

// ─── Logo ────────────────────────────────────────────────────────────────────

const LOGO_BUCKET = 'company-logos';
const LOGO_MAX_SIZE = 512;

const createUploadFormData = (uri, fileName, mimeType) => {
  const formData = new FormData();
  formData.append('', {
    uri,
    name: fileName.split('/').pop() || 'logo.jpg',
    type: mimeType,
  });
  return formData;
};

async function prepareLogoUri(asset) {
  const uri = typeof asset === 'string' ? asset : asset?.uri;
  if (!uri) return null;
  if (/^https?:\/\//i.test(uri)) return uri;

  try {
    const width = typeof asset === 'object' ? asset?.width : null;
    const height = typeof asset === 'object' ? asset?.height : null;
    const actions = [];
    if (width && height && Math.max(width, height) > LOGO_MAX_SIZE) {
      actions.push(
        width >= height
          ? { resize: { width: LOGO_MAX_SIZE } }
          : { resize: { height: LOGO_MAX_SIZE } }
      );
    }
    const manipulated = await ImageManipulator.manipulateAsync(uri, actions, {
      compress: 0.85,
      format: ImageManipulator.SaveFormat.JPEG,
    });
    return manipulated?.uri || uri;
  } catch (error) {
    // Manipulador indisponivel/falhou: envia o arquivo original.
    console.warn('[CompanyService] Nao foi possivel redimensionar a logo:', error?.message);
    return uri;
  }
}

/**
 * Envia a logo para o bucket company-logos em <companyId>/logo-<ts>.jpg.
 * Retorna { data: { publicUrl, path }, error }. Nao grava logo_url na
 * empresa: quem chama decide (updateCompany) para poder tratar falha parcial.
 */
export async function uploadCompanyLogo(companyId, asset) {
  if (!companyId) {
    return { data: null, error: { message: 'Empresa não identificada.', code: null } };
  }

  const uri = await prepareLogoUri(asset);
  if (!uri) {
    return { data: null, error: { message: 'Nenhuma imagem selecionada.', code: null } };
  }
  if (/^https?:\/\//i.test(uri)) {
    return { data: { publicUrl: uri, path: null }, error: null };
  }

  const path = `${companyId}/logo-${Date.now()}.jpg`;

  try {
    const { error } = await supabase.storage
      .from(LOGO_BUCKET)
      .upload(path, createUploadFormData(uri, path, 'image/jpeg'), {
        contentType: 'image/jpeg',
        upsert: false,
      });

    if (error) {
      const message = `${error.message ?? ''}`.toLowerCase();
      if (message.includes('bucket not found') || message.includes('bucket') && message.includes('not found')) {
        return {
          data: null,
          error: {
            message:
              'O espaço de logos ainda não foi ativado no banco de dados. ' +
              'A empresa foi salva sem logo; tente enviar a imagem depois.',
            code: 'COMPANY_LOGO_BUCKET_MISSING',
            originalError: error,
          },
        };
      }
      return { data: null, error: friendlyError(error, 'Não foi possível enviar a logo.') };
    }

    const result = supabase.storage.from(LOGO_BUCKET).getPublicUrl(path);
    const publicUrl = result?.publicURL || result?.data?.publicUrl || null;
    if (!publicUrl) {
      return {
        data: null,
        error: { message: 'Logo enviada, mas não foi possível obter o endereço público.', code: null },
      };
    }

    return { data: { publicUrl, path }, error: null };
  } catch (error) {
    return { data: null, error: friendlyError(error, 'Não foi possível enviar a logo.') };
  }
}

// ─── Convites de funcionarios ────────────────────────────────────────────────

// Alfabeto sem caracteres ambiguos (sem I, L, O, 0, 1) para ditar/compartilhar.
const INVITE_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const INVITE_CODE_LENGTH = 8;

export function generateInviteCode() {
  let code = '';
  for (let i = 0; i < INVITE_CODE_LENGTH; i += 1) {
    code += INVITE_CODE_ALPHABET[Math.floor(Math.random() * INVITE_CODE_ALPHABET.length)];
  }
  return code;
}

export function formatInviteCode(code) {
  const clean = String(code || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  return clean.length === 8 ? `${clean.slice(0, 4)}-${clean.slice(4)}` : clean;
}

export function normalizeInviteCode(code) {
  return String(code || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
}

/**
 * Cria convite (owner/admin da empresa). role: 'admin' | 'member'.
 * email opcional: se preenchido, so a conta com esse e-mail aceita.
 */
export async function createInvite({ companyId, createdBy, email = null, role = 'member', expiresInDays = 7 } = {}) {
  if (!companyId || !createdBy) {
    return { data: null, error: { message: 'Empresa ou usuário não identificado.', code: null } };
  }
  const safeRole = role === 'admin' ? 'admin' : 'member';
  const expiresAt = new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000).toISOString();

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const code = generateInviteCode();
    try {
      const { data, error } = await supabase
        .from('company_invites')
        .insert([{
          company_id: companyId,
          email: email?.trim() ? email.trim().toLowerCase() : null,
          role: safeRole,
          code,
          expires_at: expiresAt,
          created_by: createdBy,
        }])
        .select();

      if (!error && data?.length) {
        return { data: { ...data[0], formattedCode: formatInviteCode(code) }, error: null };
      }
      // Codigo repetido (improvavel): gera outro e tenta de novo.
      if (error?.code === '23505') continue;
      return { data: null, error: friendlyError(error, 'Não foi possível criar o convite.') };
    } catch (error) {
      return { data: null, error: friendlyError(error, 'Não foi possível criar o convite.') };
    }
  }

  return { data: null, error: { message: 'Não foi possível gerar um código de convite. Tente novamente.', code: null } };
}

export async function listInvites(companyId) {
  if (!companyId) return { data: [], error: null };
  try {
    const { data, error } = await supabase
      .from('company_invites')
      .select('*')
      .eq('company_id', companyId)
      .order('created_at', { ascending: false });
    if (error) return { data: [], error: friendlyError(error, 'Não foi possível listar os convites.') };
    return { data: data ?? [], error: null };
  } catch (error) {
    return { data: [], error: friendlyError(error, 'Não foi possível listar os convites.') };
  }
}

export async function revokeInvite(inviteId) {
  if (!inviteId) return { data: null, error: { message: 'Convite não identificado.', code: null } };
  try {
    const { data, error } = await supabase
      .from('company_invites')
      .update({ status: 'revoked' })
      .eq('id', inviteId)
      .select();
    if (error) return { data: null, error: friendlyError(error, 'Não foi possível revogar o convite.') };
    return { data: data?.[0] ?? null, error: null };
  } catch (error) {
    return { data: null, error: friendlyError(error, 'Não foi possível revogar o convite.') };
  }
}

/** Previa do convite (nome da empresa/papel) para confirmar antes de aceitar. */
export async function previewInvite(code) {
  const normalized = normalizeInviteCode(code);
  if (normalized.length < 6) {
    return { data: null, error: { message: 'Digite o código do convite completo.', code: null } };
  }
  try {
    const { data, error } = await supabase.rpc('preview_company_invite', { p_code: normalized });
    if (error) return { data: null, error: rpcFriendlyError(error, 'Não foi possível verificar o convite.') };
    const row = Array.isArray(data) ? data[0] : data;
    if (!row) {
      return { data: null, error: { message: 'Convite inválido, expirado ou já utilizado.', code: 'INVITE_INVALID' } };
    }
    return { data: row, error: null };
  } catch (error) {
    return { data: null, error: friendlyError(error, 'Não foi possível verificar o convite.') };
  }
}

/**
 * Aceita o convite e entra na empresa. Aceita acceptInvite(code) ou
 * acceptInvite(userId, code). Retorna a empresa (com company_role).
 */
export async function acceptInvite(codeOrUserId, maybeCode) {
  const code = maybeCode !== undefined ? maybeCode : codeOrUserId;
  const normalized = normalizeInviteCode(code);
  if (normalized.length < 6) {
    return { data: null, error: { message: 'Digite o código do convite completo.', code: null } };
  }
  try {
    const { data, error } = await supabase.rpc('accept_company_invite', { p_code: normalized });
    if (error) return { data: null, error: rpcFriendlyError(error, 'Não foi possível aceitar o convite.') };
    const company = Array.isArray(data) ? data[0] : data;
    if (!company?.id) {
      // RPC sem empresa retornada nao e sucesso: nao vincula nada e nao
      // libera acesso. (Antes voltava data=null/error=null e a tela
      // tratava como se tivesse entrado.)
      return {
        data: null,
        error: {
          message: 'Convite inválido, expirado ou já utilizado. Confira o código ou peça um novo ao dono da empresa.',
          code: 'INVITE_INVALID',
        },
      };
    }
    clearCompanyCache();
    return { data: company, error: null };
  } catch (error) {
    return { data: null, error: friendlyError(error, 'Não foi possível aceitar o convite.') };
  }
}
