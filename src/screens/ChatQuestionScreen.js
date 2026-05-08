import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../styles/globalStyles';
import { supabase } from '../services/supabase';

const CHAT_STORAGE_KEY = '@gestor_obras:chat_question_messages';

const initialMessages = [
  {
    id: 'welcome',
    role: 'assistant',
    content: 'Ola! Como posso ajudar?',
    createdAt: new Date().toISOString(),
  },
];

const createMessage = (role, content) => ({
  id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
  role,
  content,
  createdAt: new Date().toISOString(),
});

const toFunctionMessages = (messages) =>
  messages
    .filter((message) => message.id !== 'welcome')
    .map((message) => ({
      role: message.role === 'assistant' ? 'assistant' : 'user',
      content: message.content,
    }));

export default function ChatQuestionScreen() {
  const [messages, setMessages] = useState(initialMessages);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const listRef = useRef(null);

  useEffect(() => {
    async function loadChat() {
      try {
        const storedMessages = await AsyncStorage.getItem(CHAT_STORAGE_KEY);

        if (storedMessages) {
          const parsedMessages = JSON.parse(storedMessages);
          if (Array.isArray(parsedMessages) && parsedMessages.length > 0) {
            setMessages(parsedMessages);
          }
        }
      } catch {
        setMessages(initialMessages);
      }
    }

    loadChat();
  }, []);

  useEffect(() => {
    AsyncStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(messages)).catch(() => {});
  }, [messages]);

  useEffect(() => {
    if (messages.length > 0) {
      requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: true }));
    }
  }, [messages]);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, (event) => {
      setKeyboardHeight(event.endCoordinates?.height ?? 0);
      requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: true }));
    });
    const hideSub = Keyboard.addListener(hideEvent, () => setKeyboardHeight(0));

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const clearChat = () => {
    Alert.alert('Limpar conversa', 'Deseja apagar todas as mensagens deste chat?', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Limpar',
        style: 'destructive',
        onPress: () => setMessages(initialMessages),
      },
    ]);
  };

  const sendMessage = async () => {
    const text = input.trim();
    if (!text || sending) return;

    const userMessage = createMessage('user', text);
    const nextMessages = [...messages, userMessage];
    setMessages(nextMessages);
    setInput('');
    setSending(true);

    try {
      const { data, error } = await supabase.functions.invoke('chat-question', {
        body: {
          messages: toFunctionMessages(nextMessages),
        },
      });

      if (error) throw error;

      const answer = data?.text || 'Nao consegui gerar uma resposta agora.';
      setMessages((current) => [...current, createMessage('assistant', answer)]);
    } catch (error) {
      console.warn('[ChatQuestion] Erro Edge Function:', error?.message ?? error);
      setMessages((current) => [
        ...current,
        createMessage(
          'assistant',
          'Nao foi possivel enviar a mensagem. Verifique a conexao e a configuracao da Edge Function.'
        ),
      ]);
    } finally {
      setSending(false);
    }
  };

  const renderMessage = ({ item }) => {
    const isUser = item.role === 'user';

    return (
      <View style={[s.messageRow, isUser ? s.userRow : s.assistantRow]}>
        <View style={[s.bubble, isUser ? s.userBubble : s.assistantBubble]}>
          <Text style={[s.messageText, isUser ? s.userText : s.assistantText]}>
            {item.content}
          </Text>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={s.safe} edges={['bottom']}>
      <KeyboardAvoidingView
        style={s.container}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 88 : 0}
      >
        <View style={s.toolbar}>
          <View style={s.toolbarStatus}>
            <Ionicons name="shield-checkmark-outline" size={18} color={colors.primary} />
            <Text style={s.toolbarStatusText}>OpenAI via Supabase</Text>
          </View>

          <TouchableOpacity style={s.iconButton} onPress={clearChat} activeOpacity={0.75}>
            <Ionicons name="trash-outline" size={18} color={colors.textSecondary} />
          </TouchableOpacity>
        </View>

        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(item) => item.id}
          renderItem={renderMessage}
          contentContainerStyle={[
            s.list,
            Platform.OS === 'android' && keyboardHeight > 0
              ? { paddingBottom: keyboardHeight + 96 }
              : null,
          ]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
        />

        {sending && (
          <View style={s.typingRow}>
            <ActivityIndicator size="small" color={colors.primary} />
            <Text style={s.typingText}>Respondendo...</Text>
          </View>
        )}

        <View
          style={[
            s.composer,
            Platform.OS === 'android' && keyboardHeight > 0
              ? { transform: [{ translateY: -keyboardHeight }] }
              : null,
          ]}
        >
          <TextInput
            style={s.composerInput}
            value={input}
            onChangeText={setInput}
            placeholder="Digite sua mensagem..."
            multiline
            maxLength={2000}
            scrollEnabled
            blurOnSubmit={false}
          />
          <TouchableOpacity
            style={[s.sendButton, (!input.trim() || sending) && s.sendButtonDisabled]}
            onPress={sendMessage}
            disabled={!input.trim() || sending}
            activeOpacity={0.8}
          >
            {sending ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <Ionicons name="send" size={19} color="#fff" />
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  container: { flex: 1 },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  toolbarStatus: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  toolbarStatusText: { fontSize: 13, fontWeight: '700', color: colors.primary },
  iconButton: {
    width: 38,
    height: 38,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FAFBFC',
  },
  list: {
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 12,
    gap: 10,
  },
  messageRow: { flexDirection: 'row' },
  userRow: { justifyContent: 'flex-end' },
  assistantRow: { justifyContent: 'flex-start' },
  bubble: {
    maxWidth: '84%',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  userBubble: {
    backgroundColor: colors.primary,
    borderBottomRightRadius: 5,
  },
  assistantBubble: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderBottomLeftRadius: 5,
  },
  messageText: { fontSize: 15, lineHeight: 21 },
  userText: { color: '#fff' },
  assistantText: { color: colors.text },
  typingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  typingText: { fontSize: 12, color: colors.textSecondary },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  composerInput: {
    flex: 1,
    minHeight: 44,
    maxHeight: 120,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: colors.text,
    backgroundColor: '#FAFBFC',
    textAlignVertical: 'top',
  },
  sendButton: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendButtonDisabled: { opacity: 0.5 },
});
