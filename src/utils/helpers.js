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
    'Em andamento': '#2E86AB',
    'Concluída': '#4CAF50',
    'Pausada': '#FF9800',
  };
  return map[status] || '#6B7280';
};

/**
 * Retorna o emoji associado ao status da obra
 */
export const getStatusEmoji = (status) => {
  const map = {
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