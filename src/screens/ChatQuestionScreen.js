import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,

  Animated,

  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Platform,

  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { supabase } from '../services/supabase';

const CHAT_STORAGE_KEY = '@gestor_obras:chat_question_messages';


const theme = {
  bg: '#EEF1F5',
  panel: '#FFFFFF',
  panelSoft: '#E3E8EF',
  user: '#D9E6F7',
  text: '#141923',
  muted: '#6B7280',
  border: '#D7DDE5',
  accent: '#1F2937',
};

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

function TypingDots() {
  const dots = useRef([0, 1, 2].map(() => new Animated.Value(0.35))).current;

  useEffect(() => {
    const animations = dots.map((dot, index) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(index * 140),
          Animated.timing(dot, {
            toValue: 1,
            duration: 260,
            useNativeDriver: true,
          }),
          Animated.timing(dot, {
            toValue: 0.35,
            duration: 260,
            useNativeDriver: true,
          }),
        ])
      )
    );

    Animated.parallel(animations).start();
    return () => animations.forEach((animation) => animation.stop());
  }, [dots]);

  return (
    <View style={s.dotsRow}>
      {dots.map((opacity, index) => (
        <Animated.View key={index} style={[s.dot, { opacity }]} />
      ))}
    </View>
  );
}

function MessageItem({ item }) {
  const isUser = item.role === 'user';
  const appear = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(appear, {
      toValue: 1,
      duration: 220,
      useNativeDriver: true,
    }).start();
  }, [appear]);

  const translateY = appear.interpolate({
    inputRange: [0, 1],
    outputRange: [8, 0],
  });

  return (
    <Animated.View
      style={[
        s.messageWrap,
        isUser ? s.userWrap : s.assistantWrap,
        { opacity: appear, transform: [{ translateY }] },
      ]}
    >
      <View style={[s.messageBlock, isUser ? s.userBlock : s.assistantBlock]}>
        <Text style={[s.messageText, isUser ? s.userText : s.assistantText]}>
          {item.content}
        </Text>
      </View>
    </Animated.View>
  );
}

export default function ChatQuestionScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const [messages, setMessages] = useState(initialMessages);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [composerHeight, setComposerHeight] = useState(84);

  const listRef = useRef(null);

  useEffect(() => {
    async function loadChat() {
      try {
        const storedMessages = await AsyncStorage.getItem(CHAT_STORAGE_KEY);

        if (!storedMessages) return;

        const parsedMessages = JSON.parse(storedMessages);
        if (Array.isArray(parsedMessages) && parsedMessages.length > 0) {
          setMessages(parsedMessages);

        }
      } catch {
        setMessages(initialMessages);
      }
    }

    loadChat();
  }, []);

  useEffect(() => {
    AsyncStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(messages)).catch(() => { });
  }, [messages]);

  useEffect(() => {
    requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: true }));
  }, [messages, sending]);

  useEffect(() => {
    const showSub = Keyboard.addListener('keyboardDidShow', (event) => {
      Keyboard.scheduleLayoutAnimation?.(event);
      requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: true }));
    });

    const hideSub = Keyboard.addListener('keyboardDidHide', (event) => {
      Keyboard.scheduleLayoutAnimation?.(event);
      requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: true }));
    });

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

        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messages: toFunctionMessages(nextMessages),
        }),
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);


      const answer = data?.text || 'Nao consegui gerar uma resposta agora.';
      setMessages((current) => [...current, createMessage('assistant', answer)]);
    } catch (error) {
      console.warn('[ChatQuestion] Erro Edge Function:', error?.message ?? error);

      const errorMessage = error?.message
        ? `Nao foi possivel enviar a mensagem: ${error.message}`
        : 'Nao foi possivel enviar a mensagem. Verifique a conexao e a configuracao da Edge Function.';

      setMessages((current) => [...current, createMessage('assistant', errorMessage)]);

    } finally {
      setSending(false);
    }
  };


  const hasText = input.trim().length > 0;

  return (
    <SafeAreaView style={s.safe} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={s.keyboardRoot}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 10 : 60}
      >
        <View style={s.header}>
          <TouchableOpacity style={s.headerIcon} onPress={() => navigation.goBack()} activeOpacity={0.75}>
            <Ionicons name="chevron-back" size={24} color={theme.text} />
          </TouchableOpacity>

          <View style={s.headerTitleWrap}>
            <Text style={s.headerTitle}>ChatQuestion</Text>
            <Text style={s.headerSubtitle}>IA online</Text>
          </View>

          <TouchableOpacity style={s.headerIcon} onPress={clearChat} activeOpacity={0.75}>
            <Ionicons name="ellipsis-horizontal" size={22} color={theme.text} />

          </TouchableOpacity>
        </View>

        <FlatList
          ref={listRef}

          style={s.messages}
          data={messages}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <MessageItem item={item} />}
          contentContainerStyle={[
            s.list,
            {
              paddingBottom: composerHeight + 20,
            },
          ]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
          showsVerticalScrollIndicator={false}
          ListFooterComponent={sending ? (
            <View style={s.typingWrap}>
              <TypingDots />
            </View>
          ) : null}
        />

        <View
          style={[
            s.composerDock,
            {
              paddingBottom: Math.max(insets.bottom, 10),
            },
          ]}
          onLayout={(event) => setComposerHeight(event.nativeEvent.layout.height)}
        >
          <View style={s.composer}>
            <TextInput
              style={s.composerInput}
              value={input}
              onChangeText={setInput}
              placeholder="Mensagem"
              placeholderTextColor={theme.muted}
              multiline
              maxLength={2000}
              scrollEnabled
              blurOnSubmit={false}
            />

            <Pressable
              style={[s.sendButton, hasText && !sending && s.sendButtonActive]}
              onPress={sendMessage}
              disabled={!hasText || sending}
            >
              {sending ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Ionicons
                  name="arrow-up"
                  size={20}
                  color={hasText ? '#FFFFFF' : theme.muted}
                />
              )}
            </Pressable>
          </View>

        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({

  safe: {
    flex: 1,
    backgroundColor: theme.bg,
  },
  keyboardRoot: {
    flex: 1,
  },
  header: {
    height: 58,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    backgroundColor: theme.bg,
  },
  headerIcon: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitleWrap: {
    flex: 1,
    justifyContent: 'center',
  },
  headerTitle: {
    color: theme.text,
    fontSize: 16,
    fontWeight: '700',
  },
  headerSubtitle: {
    color: theme.muted,
    fontSize: 11,
    marginTop: 1,
  },
  messages: {
    flex: 1,
    backgroundColor: theme.bg,
  },
  list: {
    flexGrow: 1,
    paddingHorizontal: 16,
    paddingTop: 18,
    gap: 18,
  },
  messageWrap: {
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
  },
  userWrap: {
    alignItems: 'flex-end',
  },
  assistantWrap: {
    alignItems: 'flex-start',
  },
  messageBlock: {
    maxWidth: '86%',
  },
  userBlock: {
    backgroundColor: theme.user,
    borderRadius: 18,
    paddingHorizontal: 15,
    paddingVertical: 11,
  },
  assistantBlock: {
    paddingHorizontal: 2,
    paddingVertical: 2,
  },
  messageText: {
    fontSize: 16,
    lineHeight: 24,
  },
  userText: {
    color: theme.text,
  },
  assistantText: {
    color: theme.text,
  },
  typingWrap: {
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    alignItems: 'flex-start',
    marginTop: 2,
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 3,
    paddingVertical: 8,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: theme.muted,
  },
  composerDock: {
    paddingHorizontal: 12,
    paddingTop: 8,
    backgroundColor: theme.bg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: theme.border,
  },
  composer: {
    maxWidth: 720,
    width: '100%',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: theme.border,
    backgroundColor: theme.panel,
    paddingLeft: 16,
    paddingRight: 6,
    paddingVertical: 6,
  },
  composerInput: {
    flex: 1,
    minHeight: 38,
    maxHeight: 128,
    paddingTop: 9,
    paddingBottom: 8,
    paddingHorizontal: 0,
    color: theme.text,
    fontSize: 16,
    lineHeight: 22,
    textAlignVertical: 'top',
  },
  sendButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.panelSoft,
  },
  sendButtonActive: {
    backgroundColor: theme.accent,
  },
});
