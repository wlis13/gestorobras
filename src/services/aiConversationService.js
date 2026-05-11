import { supabase } from './supabase';

const CONVERSATION_LIMIT = 40;
const MESSAGE_LIMIT = 80;

const getCurrentUserId = () => {
  const session = supabase.auth.session?.();
  const userId = session?.user?.id;

  if (!userId) {
    throw new Error('Sessao expirada. Inicie sessao novamente para usar a IA.');
  }

  return userId;
};

const mapConversation = (row) => ({
  id: row.id,
  userId: row.user_id,
  title: row.title || 'Nova conversa',
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const mapMessage = (row) => ({
  id: row.id,
  conversationId: row.conversation_id,
  role: row.role === 'assistant' ? 'assistant' : 'user',
  content: (row.content || '').trim(),
  createdAt: row.created_at,
});

export const buildConversationTitle = (text) => {
  const cleaned = (text || '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return 'Nova conversa';
  if (cleaned.length <= 48) return cleaned;

  return `${cleaned.slice(0, 45).trim()}...`;
};

export const aiConversationService = {
  listConversations: async () => {
    const { data, error } = await supabase
      .from('ai_conversations')
      .select('*')
      .order('updated_at', { ascending: false })
      .limit(CONVERSATION_LIMIT);

    if (error) throw error;
    return (data ?? []).map(mapConversation);
  },

  createConversation: async ({ title }) => {
    const userId = getCurrentUserId();

    const { data, error } = await supabase
      .from('ai_conversations')
      .insert([{ title: title || 'Nova conversa', user_id: userId }])
      .select();

    if (error) throw error;
    return data?.[0] ? mapConversation(data[0]) : null;
  },

  updateConversationTitle: async (conversationId, title) => {
    const { data, error } = await supabase
      .from('ai_conversations')
      .update({ title })
      .eq('id', conversationId)
      .select();

    if (error) throw error;
    return data?.[0] ? mapConversation(data[0]) : null;
  },

  touchConversation: async (conversationId) => {
    const { error } = await supabase
      .from('ai_conversations')
      .update({ updated_at: new Date().toISOString() })
      .eq('id', conversationId);

    if (error) throw error;
  },

  deleteConversation: async (conversationId) => {
    const { error } = await supabase
      .from('ai_conversations')
      .delete()
      .eq('id', conversationId);

    if (error) throw error;
  },

  listMessages: async (conversationId, limit = MESSAGE_LIMIT) => {
    const { data, error } = await supabase
      .from('ai_messages')
      .select('*')
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) throw error;
    return (data ?? [])
      .reverse()
      .map(mapMessage)
      .filter((message) => message.content.length > 0);
  },

  addMessage: async ({ conversationId, role, content }) => {
    const userId = getCurrentUserId();
    const safeRole = role === 'assistant' ? 'assistant' : 'user';
    const safeContent = (content || '').trim();

    if (!safeContent) {
      throw new Error('Mensagem vazia nao pode ser salva.');
    }

    const { data, error } = await supabase
      .from('ai_messages')
      .insert([{
        conversation_id: conversationId,
        user_id: userId,
        role: safeRole,
        content: safeContent,
      }])
      .select();

    if (error) throw error;
    return data?.[0] ? mapMessage(data[0]) : null;
  },
};
