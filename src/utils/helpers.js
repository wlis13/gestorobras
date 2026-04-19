// src/utils/helpers.js

/**
 * Gera um ID único baseado em timestamp + random
 * Substitui o uso de uuid sem dependências adicionais
 */
export const generateId = () => {
  return Date.now().toString(36) + Math.random().toString(36).substring(2, 9);
};

/**
 * Formata uma data ISO para o padrão brasileiro DD/MM/AAAA
 */
export const formatDate = (dateString) => {
  if (!dateString) return 'Não definida';
  try {
    const date = new Date(dateString);
    return date.toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  } catch {
    return 'Data inválida';
  }
};

/**
 * Retorna a cor associada ao status da obra
 */
export const getStatusColor = (status) => {
  const map = {
    'A iniciar': '#607D8B',
    'Em andamento': '#2E86AB',
    'Concluída': '#4CAF50',
    'Pausada': '#FF9800',
  };
  return map[status] || '#6B7280';
};

/**
 * Retorna o nome do ícone Ionicons associado ao status da obra
 */
export const getStatusIconName = (status) => {
  const map = {
    'A iniciar': 'time-outline',
    'Em andamento': 'construct-outline',
    'Pausada': 'pause-outline',
    'Concluída': 'checkmark-circle-outline',
  };
  return map[status] || 'ellipse-outline';
};

export const STATUS_OPTIONS = [
  'A iniciar',
  'Em andamento',
  'Pausada',
  'Concluída',
];

export const normalizeStatus = (status) => (
  STATUS_OPTIONS.includes(status) ? status : null
);

const toDayDate = (dateString) => {
  if (!dateString) return null;

  if (typeof dateString === 'string' && dateString.includes('T')) {
    const date = new Date(dateString);
    if (Number.isNaN(date.getTime())) return null;
    date.setHours(0, 0, 0, 0);
    return date;
  }

  if (typeof dateString === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateString)) {
    const [year, month, day] = dateString.split('-').map(Number);
    return new Date(year, month - 1, day);
  }

  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return null;
  date.setHours(0, 0, 0, 0);
  return date;
};

export const resolveAutomaticStatus = (startDateString, endDateString = null) => {
  const end = toDayDate(endDateString);
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  if (end && end <= today) {
    return 'Concluída';
  }

  const start = toDayDate(startDateString);
  if (!start) return 'Em andamento';

  return start > today ? 'A iniciar' : 'Em andamento';
};

/**
 * Resolve o status final de uma obra.
 * Quando houver status manual, ele tem prioridade sobre o cálculo automático.
 */
export const resolveStatus = (startDateString, endDateString = null, manualStatus = null) => {
  const normalizedManualStatus = normalizeStatus(manualStatus);

  if (normalizedManualStatus) {
    return normalizedManualStatus;
  }

  return resolveAutomaticStatus(startDateString, endDateString);
};

/**
 * Migra estados legados para o novo campo manualStatus quando necessário.
 */
export const resolveLegacyManualStatus = (
  manualStatus,
  legacyStatus,
  startDateString,
  endDateString
) => {
  const normalizedManualStatus = normalizeStatus(manualStatus);
  if (normalizedManualStatus) return normalizedManualStatus;

  const normalizedLegacyStatus = normalizeStatus(legacyStatus);
  if (!normalizedLegacyStatus) return null;

  const automaticStatus = resolveAutomaticStatus(startDateString, endDateString);

  if (normalizedLegacyStatus === 'Pausada') {
    return normalizedLegacyStatus;
  }

  if (
    normalizedLegacyStatus === 'Concluída' &&
    automaticStatus !== 'Concluída'
  ) {
    return normalizedLegacyStatus;
  }

  return null;
};

/**
 * Retorna o emoji associado ao status da obra (legado)
 */
export const getStatusEmoji = (status) => {
  const map = {
    'A iniciar': '🕐',
    'Em andamento': '🔨',
    'Concluída': '✅',
    'Pausada': '⏸️',
  };
  return map[status] || '📋';
};

/**
 * Formata o tamanho de arquivo em bytes para legível
 */
export const formatFileSize = (bytes) => {
  if (!bytes || bytes === 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};
