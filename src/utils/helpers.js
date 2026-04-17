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
    'A iniciar':    '#607D8B',
    'Em andamento': '#2E86AB',
    'Concluída':    '#4CAF50',
    'Pausada':      '#FF9800',
  };
  return map[status] || '#6B7280';
};

/**
 * Retorna o nome do ícone Ionicons associado ao status da obra
 */
export const getStatusIconName = (status) => {
  const map = {
    'A iniciar':    'time-outline',
    'Em andamento': 'construct-outline',
    'Pausada':      'pause-outline',
    'Concluída':    'checkmark-circle-outline',
  };
  return map[status] || 'ellipse-outline';
};

/**
 * Resolve o status automático de uma obra com base na data de início.
 * Compara apenas a data (ignora horas).
 *   startDate == hoje  → "Em andamento"
 *   startDate > hoje   → "A iniciar"
 */
export const resolveStatus = (startDateString) => {
  if (!startDateString) return 'Em andamento';
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const start = new Date(startDateString + 'T00:00:00');
  start.setHours(0, 0, 0, 0);
  return start > today ? 'A iniciar' : 'Em andamento';
};

/**
 * Retorna o emoji associado ao status da obra (legado)
 */
export const getStatusEmoji = (status) => {
  const map = {
    'A iniciar':    '🕐',
    'Em andamento': '🔨',
    'Concluída':    '✅',
    'Pausada':      '⏸️',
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