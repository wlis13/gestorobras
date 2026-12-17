import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,

  Animated,

  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,

  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';

import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { supabase } from '../services/supabase';
import { useAuth } from '../context/AuthContext';
import {
  aiConversationService,
  buildConversationTitle,
} from '../services/aiConversationService';

const MAX_ATTACHMENT_SIZE = 4 * 1024 * 1024;
const MAX_TEXT_ATTACHMENT_SIZE = 900 * 1024;
const FILE_ENCODING = FileSystem.EncodingType || {
  Base64: 'base64',
  UTF8: 'utf8',
};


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
    .filter((message) => ['user', 'assistant'].includes(message.role))
    .map((message) => ({
      ...message,
      content: (message.content || '').trim(),
    }))
    .filter((message) => message.content.length > 0)
    .map((message) => ({
      role: message.role === 'assistant' ? 'assistant' : 'user',
      content: message.content,
    }));

const getChatFunctionHeaders = async () => {
  const session = supabase.auth.session?.();
  const token = session?.access_token;

  if (!token) {
    throw new Error('Sessao expirada. Inicie sessao novamente para usar a IA.');
  }

  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
};

const invokeChatQuestion = async (body) => {
  const headers = await getChatFunctionHeaders();

  return supabase.functions.invoke('chat-question', {
    headers,
    body: JSON.stringify(body),
  });
};

const inferMimeType = (asset) => {
  const mime = asset.mimeType || '';
  const name = asset.name || '';

  if (mime && mime !== 'application/octet-stream') return mime;
  if (/\.jpe?g$/i.test(name)) return 'image/jpeg';
  if (/\.png$/i.test(name)) return 'image/png';
  if (/\.webp$/i.test(name)) return 'image/webp';
  if (/\.pdf$/i.test(name)) return 'application/pdf';
  if (/\.md$/i.test(name)) return 'text/markdown';
  if (/\.txt$/i.test(name)) return 'text/plain';
  if (/\.json$/i.test(name)) return 'application/json';
  if (/\.csv$/i.test(name)) return 'text/csv';

  return mime || 'application/octet-stream';
};

const validateBase64ForUpload = ({ base64, name, size }) => {
  const payload = (base64 || '').trim().replace(/\s/g, '');

  if (!payload) {
    throw new Error(`O arquivo ${name} foi lido sem conteudo Base64.`);
  }

  if (payload.length % 4 === 1) {
    throw new Error(`O arquivo ${name} gerou Base64 com tamanho invalido.`);
  }

  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(payload) || /=/.test(payload.slice(0, -2))) {
    throw new Error(`O arquivo ${name} gerou Base64 invalido.`);
  }

  const estimatedBytes = Math.floor((payload.length * 3) / 4) - (payload.endsWith('==') ? 2 : payload.endsWith('=') ? 1 : 0);

  if (size > 1024 && estimatedBytes < size * 0.65) {
    throw new Error(`O arquivo ${name} parece ter sido lido incompleto. Tente selecionar novamente.`);
  }

  return payload;
};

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

// Quanto do teclado ainda cobre a tela depois do ajuste do sistema.
// No Android com "resize" a janela já encolhe (resizedBy = altura do
// teclado) e a compensação é zero; em aparelhos/modos em que a janela
// não encolhe (ex.: edge-to-edge), compensamos só a parte que falta,
// sem encolher a área útil duas vezes.
const computeKeyboardOverlap = (keyboardHeight, fullRootHeight, currentRootHeight) => {
  if (!keyboardHeight || !fullRootHeight || !currentRootHeight) return 0;
  const resizedBy = Math.max(0, fullRootHeight - currentRootHeight);
  return Math.max(0, keyboardHeight - resizedBy);
};

export default function ChatQuestionScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const [messages, setMessages] = useState(initialMessages);
  const [conversations, setConversations] = useState([]);
  const [activeConversationId, setActiveConversationId] = useState(null);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [loadingConversations, setLoadingConversations] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [conversationsVisible, setConversationsVisible] = useState(false);
  const [personalizationVisible, setPersonalizationVisible] = useState(false);
  const [personalizationText, setPersonalizationText] = useState('');
  const [savingPersonalization, setSavingPersonalization] = useState(false);
  const [attachments, setAttachments] = useState([]);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [keyboardOverlap, setKeyboardOverlap] = useState(0);

  const listRef = useRef(null);
  const keyboardHeightRef = useRef(0);
  const fullRootHeightRef = useRef(0);
  const currentRootHeightRef = useRef(0);

  const updateKeyboardOverlap = useCallback(() => {
    setKeyboardOverlap(computeKeyboardOverlap(
      keyboardHeightRef.current,
      fullRootHeightRef.current,
      currentRootHeightRef.current,
    ));
  }, []);

  const handleRootLayout = useCallback((event) => {
    const { height } = event.nativeEvent.layout;
    currentRootHeightRef.current = height;
    if (!keyboardHeightRef.current) {
      fullRootHeightRef.current = height;
    }
    updateKeyboardOverlap();
  }, [updateKeyboardOverlap]);

  useEffect(() => {
    navigation.setOptions({
      headerTitle: () => (
        <View style={s.nativeHeaderTitleWrap}>
          <Text style={s.nativeHeaderTitle}>ChatQuestion</Text>
          <Text style={s.nativeHeaderSubtitle}>IA online</Text>
        </View>
      ),
      headerLeft: () => (
        <View style={s.nativeHeaderLeftGroup}>
          <TouchableOpacity
            style={s.nativeHeaderIcon}
            onPress={() => navigation.goBack()}
            activeOpacity={0.75}
          >
            <Ionicons name="chevron-back" size={24} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
      ),
      headerRight: () => (
        <TouchableOpacity
          style={s.nativeHeaderIcon}
          onPress={() => setSettingsVisible(true)}
          activeOpacity={0.75}
        >
          <Ionicons name="ellipsis-horizontal" size={22} color="#FFFFFF" />
        </TouchableOpacity>
      ),
    });
  }, [navigation]);

  const loadConversations = useCallback(async () => {
    if (!user?.id) return;

    setLoadingConversations(true);
    try {
      const rows = await aiConversationService.listConversations();
      setConversations(rows);
    } catch (error) {
      console.warn('[ChatQuestion] Erro ao carregar conversas:', error?.message ?? error);
      Alert.alert('Conversas indisponíveis', 'Não foi possível carregar o histórico. Verifique se a tabela ai_conversations foi criada no Supabase.');
    } finally {
      setLoadingConversations(false);
    }
  }, [user?.id]);

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: true }));
  }, [messages, sending]);

  useEffect(() => {
    const scrollToLatest = () => {
      requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: true }));
      // Depois que a janela terminar de encolher/compensar, garante
      // a última mensagem visível acima da barra de digitar.
      setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 350);
    };

    const showSub = Keyboard.addListener('keyboardDidShow', (event) => {
      Keyboard.scheduleLayoutAnimation?.(event);
      const height = event?.endCoordinates?.height || 0;
      keyboardHeightRef.current = height;
      setKeyboardHeight(height);
      updateKeyboardOverlap();
      scrollToLatest();
    });

    const hideSub = Keyboard.addListener('keyboardDidHide', (event) => {
      Keyboard.scheduleLayoutAnimation?.(event);
      keyboardHeightRef.current = 0;
      setKeyboardHeight(0);
      setKeyboardOverlap(0);
      scrollToLatest();
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [updateKeyboardOverlap]);

  const openConversation = async (conversationId) => {
    setConversationsVisible(false);
    setLoadingMessages(true);

    try {
      const rows = await aiConversationService.listMessages(conversationId);
      setActiveConversationId(conversationId);
      setMessages(rows.length > 0 ? [initialMessages[0], ...rows] : initialMessages);
      setAttachments([]);
      setInput('');
    } catch (error) {
      console.warn('[ChatQuestion] Erro ao abrir conversa:', error?.message ?? error);
      Alert.alert('Erro', 'Não foi possível abrir esta conversa.');
    } finally {
      setLoadingMessages(false);
    }
  };

  const startNewConversation = () => {
    setConversationsVisible(false);
    setSettingsVisible(false);
    setActiveConversationId(null);
    setMessages(initialMessages);
    setInput('');
    setAttachments([]);
  };

  const deleteConversation = (conversation) => {
    Alert.alert('Excluir conversa', `Deseja excluir "${conversation.title}"?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Excluir',
        style: 'destructive',
        onPress: async () => {
          try {
            await aiConversationService.deleteConversation(conversation.id);
            setConversations((current) => current.filter((item) => item.id !== conversation.id));
            if (activeConversationId === conversation.id) startNewConversation();
          } catch (error) {
            console.warn('[ChatQuestion] Erro ao excluir conversa:', error?.message ?? error);
            Alert.alert('Erro', 'Não foi possível excluir a conversa.');
          }
        },
      },
    ]);
  };

  const ensureConversation = async (firstMessageText) => {
    if (activeConversationId) return activeConversationId;

    if (!user?.id) {
      throw new Error('Sessão expirada. Inicie sessão novamente para usar a IA.');
    }

    const conversation = await aiConversationService.createConversation({
      title: buildConversationTitle(firstMessageText),
    });

    if (!conversation?.id) {
      throw new Error('Não foi possível criar a conversa.');
    }

    setActiveConversationId(conversation.id);
    setConversations((current) => [conversation, ...current]);
    return conversation.id;
  };

  const refreshConversationList = async (conversationId) => {
    try {
      const rows = await aiConversationService.listConversations();
      setConversations(rows);
      if (conversationId && !rows.some((conversation) => conversation.id === conversationId)) {
        setActiveConversationId(null);
      }
    } catch {
      // A mensagem ja foi salva; a lista pode ser recarregada na proxima abertura.
    }
  };

  const clearChat = () => {
    setSettingsVisible(false);
    Alert.alert('Nova conversa', 'Deseja iniciar uma conversa limpa?', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Iniciar',
        onPress: startNewConversation,
      },
    ]);
  };

  const openPersonalization = () => {
    setSettingsVisible(false);
    setPersonalizationVisible(true);
  };

  const savePersonalization = async () => {
    const text = personalizationText.trim();
    if (!text || savingPersonalization) return;

    setSavingPersonalization(true);

    try {
      const { data, error } = await invokeChatQuestion({
          messages: [
            {
              role: 'user',
              content: `salvar memoria: ${text}`,
            },
          ],
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      setPersonalizationText('');
      setPersonalizationVisible(false);
      Alert.alert('Memoria salva', data?.text || 'Informacao salva para personalizar suas proximas conversas.');
    } catch (error) {
      console.warn('[ChatQuestion] Erro ao salvar personalizacao:', error?.message ?? error);
      Alert.alert(
        'Nao foi possivel salvar',
        error?.message || 'Verifique a conexao e tente novamente.'
      );
    } finally {
      setSavingPersonalization(false);
    }
  };

  const isTextAttachment = (asset) => {
    const mime = asset.mimeType || '';
    const name = asset.name || '';
    return (
      mime.startsWith('text/') ||
      mime.includes('json') ||
      mime.includes('csv') ||
      /\.(txt|md|json|csv)$/i.test(name)
    );
  };

  const pickAttachment = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['image/*', 'application/pdf', 'text/*', 'application/json', 'text/csv'],
        copyToCacheDirectory: true,
        multiple: false,
      });

      if (result.canceled) return;

      const asset = result.assets?.[0];
      if (!asset?.uri) return;

      if ((asset.size || 0) > MAX_ATTACHMENT_SIZE) {
        Alert.alert('Arquivo muito grande', 'Envie arquivos com ate 4 MB.');
        return;
      }

      const attachment = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        name: asset.name || 'arquivo',
        mimeType: inferMimeType(asset),
        size: asset.size || 0,
      };

      const isImage = attachment.mimeType.startsWith('image/');
      const isPdf = attachment.mimeType.includes('pdf') || /\.pdf$/i.test(attachment.name);

      if (isImage || isPdf) {
        console.log('[ChatQuestion] Lendo anexo binario como Base64', {
          name: attachment.name,
          mimeType: attachment.mimeType,
          size: attachment.size,
          kind: isImage ? 'image' : 'pdf',
          uriScheme: asset.uri?.split(':')[0],
        });

        const base64 = await FileSystem.readAsStringAsync(asset.uri, {
          encoding: FILE_ENCODING.Base64,
        });
        attachment.base64 = validateBase64ForUpload({
          base64,
          name: attachment.name,
          size: attachment.size,
        });
      } else if (isTextAttachment(asset)) {
        if ((asset.size || 0) > MAX_TEXT_ATTACHMENT_SIZE) {
          Alert.alert('Texto muito grande', 'Arquivos de texto precisam ter ate 900 KB.');
          return;
        }

        attachment.text = await FileSystem.readAsStringAsync(asset.uri, {
          encoding: FILE_ENCODING.UTF8,
        });
      }

      console.log('[ChatQuestion] Anexo preparado para IA', {
        name: attachment.name,
        mimeType: attachment.mimeType,
        size: attachment.size,
        hasBase64: Boolean(attachment.base64),
        hasText: Boolean(attachment.text),
      });

      setAttachments((current) => [...current.slice(-2), attachment]);
    } catch (error) {
      console.warn('[ChatQuestion] Erro ao anexar arquivo:', error?.message ?? error);
      Alert.alert('Nao foi possivel anexar', error?.message || 'Tente selecionar outro arquivo.');
    }
  };

  const removeAttachment = (id) => {
    setAttachments((current) => current.filter((attachment) => attachment.id !== id));
  };

  const sendMessage = async () => {
    const text = input.trim();
    if ((!text && attachments.length === 0) || sending) return;

    const userMessage = createMessage('user', text || 'Resuma e interprete o arquivo anexado.');
    const nextMessages = [...messages, userMessage];
    const attachmentsToSend = attachments;
    setMessages(nextMessages);
    setInput('');
    setAttachments([]);
    setSending(true);

    let persistedConversationId = activeConversationId;

    try {
      const conversationId = await ensureConversation(userMessage.content);
      persistedConversationId = conversationId;
      const savedUserMessage = await aiConversationService.addMessage({
        conversationId,
        role: 'user',
        content: userMessage.content,
      });

      if (savedUserMessage) {
        setMessages((current) => current.map((message) => (
          message.id === userMessage.id ? savedUserMessage : message
        )));
      }

      const { data, error } = await invokeChatQuestion({
          conversationId,
          messages: toFunctionMessages(nextMessages),
          attachments: attachmentsToSend.map(({ id: _id, ...attachment }) => attachment),
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);


      const answer = data?.text || 'Nao consegui gerar uma resposta agora.';
      const localAssistantMessage = createMessage('assistant', answer);
      setMessages((current) => [...current, localAssistantMessage]);

      try {
        const assistantMessage = await aiConversationService.addMessage({
          conversationId,
          role: 'assistant',
          content: answer,
        });

        if (assistantMessage) {
          setMessages((current) => current.map((message) => (
            message.id === localAssistantMessage.id ? assistantMessage : message
          )));
        }
      } catch (saveError) {
        console.warn('[ChatQuestion] Resposta exibida, mas nao salva:', saveError?.message ?? saveError);
        Alert.alert('Histórico não sincronizado', 'A resposta apareceu na tela, mas não foi salva no Supabase.');
      }

      refreshConversationList(conversationId);
    } catch (error) {
      console.warn('[ChatQuestion] Erro Edge Function:', error?.message ?? error);

      const errorMessage = error?.message
        ? `Nao foi possivel enviar a mensagem: ${error.message}`
        : 'Nao foi possivel enviar a mensagem. Verifique a conexao e a configuracao da Edge Function.';

      const localErrorMessage = createMessage('assistant', errorMessage);
      setMessages((current) => [...current, localErrorMessage]);

      if (persistedConversationId && user?.id) {
        aiConversationService.addMessage({
          conversationId: persistedConversationId,
          role: 'assistant',
          content: errorMessage,
        }).catch(() => {});
      }

    } finally {
      setSending(false);
    }
  };


  const hasText = input.trim().length > 0;
  const canSend = hasText || attachments.length > 0;

  return (
    <SafeAreaView style={s.safe} edges={['bottom']}>
      <KeyboardAvoidingView
        style={[
          s.keyboardRoot,
          // Android: compensa só o que o "resize" não encolheu, para a
          // barra de digitar ficar sempre acima do teclado. iOS já usa
          // behavior="padding", sem compensação extra.
          Platform.OS === 'android' ? { paddingBottom: keyboardOverlap } : null,
        ]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 10 : 0}
        onLayout={handleRootLayout}
      >
        <Modal
          visible={conversationsVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setConversationsVisible(false)}
        >
          <Pressable style={s.conversationsBackdrop} onPress={() => setConversationsVisible(false)}>
            <Pressable style={s.conversationsPanel}>
              <View style={s.conversationsHeader}>
                <View>
                  <Text style={s.conversationsTitle}>Conversas</Text>
                  <Text style={s.conversationsSubtitle}>Histórico da sua IA</Text>
                </View>

                <TouchableOpacity
                  style={s.newConversationButton}
                  onPress={startNewConversation}
                  activeOpacity={0.75}
                >
                  <Ionicons name="add" size={20} color="#FFFFFF" />
                </TouchableOpacity>
              </View>

              {loadingConversations ? (
                <View style={s.conversationsLoading}>
                  <ActivityIndicator size="small" color={theme.accent} />
                  <Text style={s.conversationsLoadingText}>Carregando conversas...</Text>
                </View>
              ) : (
                <FlatList
                  data={conversations}
                  keyExtractor={(item) => item.id}
                  showsVerticalScrollIndicator={false}
                  contentContainerStyle={s.conversationsList}
                  ListEmptyComponent={(
                    <View style={s.emptyConversations}>
                      <Ionicons name="chatbubbles-outline" size={28} color={theme.muted} />
                      <Text style={s.emptyConversationsText}>Nenhuma conversa ainda.</Text>
                    </View>
                  )}
                  renderItem={({ item }) => {
                    const active = item.id === activeConversationId;
                    return (
                      <Pressable
                        style={[s.conversationItem, active && s.conversationItemActive]}
                        onPress={() => openConversation(item.id)}
                      >
                        <View style={s.conversationIcon}>
                          <Ionicons
                            name={active ? 'chatbubble' : 'chatbubble-outline'}
                            size={18}
                            color={active ? '#FFFFFF' : theme.accent}
                          />
                        </View>
                        <View style={s.conversationTextWrap}>
                          <Text
                            style={[s.conversationTitle, active && s.conversationTitleActive]}
                            numberOfLines={1}
                          >
                            {item.title}
                          </Text>
                          <Text
                            style={[s.conversationDate, active && s.conversationDateActive]}
                            numberOfLines={1}
                          >
                            {new Date(item.updatedAt).toLocaleDateString('pt-PT')}
                          </Text>
                        </View>
                        <TouchableOpacity
                          style={s.deleteConversationButton}
                          onPress={() => deleteConversation(item)}
                          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        >
                          <Ionicons
                            name="trash-outline"
                            size={18}
                            color={active ? '#FFFFFF' : '#B42318'}
                          />
                        </TouchableOpacity>
                      </Pressable>
                    );
                  }}
                />
              )}
            </Pressable>
          </Pressable>
        </Modal>

        <Modal
          visible={settingsVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setSettingsVisible(false)}
        >
          <Pressable style={s.menuBackdrop} onPress={() => setSettingsVisible(false)}>
            <View style={s.settingsMenu}>
              <Pressable
                style={s.settingsItem}
                onPress={() => {
                  setSettingsVisible(false);
                  setConversationsVisible(true);
                }}
              >
                <Ionicons name="chatbubbles-outline" size={20} color={theme.text} />
                <Text style={s.settingsItemText}>Conversas</Text>
              </Pressable>

              <Pressable style={s.settingsItem} onPress={openPersonalization}>
                <Ionicons name="person-circle-outline" size={20} color={theme.text} />
                <Text style={s.settingsItemText}>Personalização</Text>
              </Pressable>

              <Pressable style={s.settingsItem} onPress={clearChat}>
                <Ionicons name="add-circle-outline" size={20} color={theme.text} />
                <Text style={s.settingsItemText}>Nova conversa</Text>
              </Pressable>
            </View>
          </Pressable>
        </Modal>

        <Modal
          visible={personalizationVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setPersonalizationVisible(false)}
        >
          <KeyboardAvoidingView
            style={[
              s.modalRoot,
              Platform.OS === 'android' ? { paddingBottom: keyboardOverlap } : null,
            ]}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          >
            <Pressable style={s.modalBackdrop} onPress={() => setPersonalizationVisible(false)}>
              <Pressable style={s.personalizationCard}>
                <View style={s.modalHeader}>
                  <View>
                  <Text style={s.modalTitle}>Personalização</Text>
                    <Text style={s.modalSubtitle}>Adicione algo que a IA deve lembrar.</Text>
                  </View>

                  <TouchableOpacity
                    style={s.modalClose}
                    onPress={() => setPersonalizationVisible(false)}
                    activeOpacity={0.75}
                  >
                    <Ionicons name="close" size={20} color={theme.text} />
                  </TouchableOpacity>
                </View>

                <TextInput
                  style={s.personalizationInput}
                  value={personalizationText}
                  onChangeText={setPersonalizationText}
                  placeholder="Ex: eu prefiro respostas objetivas e tecnicas"
                  placeholderTextColor={theme.muted}
                  multiline
                  maxLength={500}
                  textAlignVertical="top"
                />

                <View style={s.modalActions}>
                  <TouchableOpacity
                    style={s.secondaryButton}
                    onPress={() => setPersonalizationVisible(false)}
                    activeOpacity={0.75}
                  >
                    <Text style={s.secondaryButtonText}>Cancelar</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      s.primaryButton,
                      (!personalizationText.trim() || savingPersonalization) && s.primaryButtonDisabled,
                    ]}
                    onPress={savePersonalization}
                    disabled={!personalizationText.trim() || savingPersonalization}
                    activeOpacity={0.8}
                  >
                    {savingPersonalization ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <Text style={s.primaryButtonText}>Salvar</Text>
                    )}
                  </TouchableOpacity>
                </View>
              </Pressable>
            </Pressable>
          </KeyboardAvoidingView>
        </Modal>

        <FlatList
          ref={listRef}

          style={s.messages}
          data={messages}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <MessageItem item={item} />}
          contentContainerStyle={[
            s.list,
            {
              // A barra de digitar fica no fluxo, logo abaixo da lista;
              // basta um respiro para a última mensagem não colar nela.
              paddingBottom: 20,
            },
          ]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="none"
          showsVerticalScrollIndicator={false}
          ListFooterComponent={sending ? (
            <View style={s.typingWrap}>
              <TypingDots />
            </View>
          ) : null}
        />

        {loadingMessages ? (
          <View style={s.loadingMessagesOverlay}>
            <ActivityIndicator size="small" color="#FFFFFF" />
            <Text style={s.loadingMessagesText}>Abrindo conversa...</Text>
          </View>
        ) : null}

        <View
          style={[
            s.composerDock,
            {
              // Com o teclado aberto, a barra encosta nele com respiro
              // curto; fechado, respeita a área segura inferior.
              paddingBottom: keyboardHeight > 0 ? 8 : Math.max(insets.bottom, 10),
            },
          ]}
        >
          {attachments.length > 0 ? (
            <View style={s.attachmentsRow}>
              {attachments.map((attachment) => (
                <View key={attachment.id} style={s.attachmentChip}>
                  <Ionicons
                    name={attachment.mimeType.startsWith('image/') ? 'image-outline' : 'document-outline'}
                    size={16}
                    color={theme.text}
                  />
                  <Text style={s.attachmentName} numberOfLines={1}>
                    {attachment.name}
                  </Text>
                  <TouchableOpacity
                    style={s.attachmentRemove}
                    onPress={() => removeAttachment(attachment.id)}
                    activeOpacity={0.75}
                  >
                    <Ionicons name="close" size={14} color={theme.muted} />
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          ) : null}

          <View style={s.composer}>
            <Pressable
              style={s.attachButton}
              onPress={pickAttachment}
              disabled={sending}
            >
              <Ionicons name="attach" size={22} color={theme.muted} />
            </Pressable>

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
              style={[s.sendButton, canSend && !sending && s.sendButtonActive]}
              onPress={sendMessage}
              disabled={!canSend || sending}
            >
              {sending ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Ionicons
                  name="arrow-up"
                  size={20}
                  color={canSend ? '#FFFFFF' : theme.muted}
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
  nativeHeaderTitleWrap: {
    minHeight: 42,
    justifyContent: 'center',
  },
  nativeHeaderTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
    lineHeight: 20,
  },
  nativeHeaderSubtitle: {
    color: 'rgba(255,255,255,0.78)',
    fontSize: 11,
    fontWeight: '600',
    lineHeight: 14,
    marginTop: 1,
  },
  nativeHeaderIcon: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nativeHeaderLeftGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: -8,
  },
  conversationsBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.28)',
    justifyContent: 'flex-start',
    alignItems: 'flex-start',
    paddingTop: Platform.OS === 'android' ? 12 : 46,
  },
  conversationsPanel: {
    width: 306,
    maxHeight: '88%',
    marginLeft: 10,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: theme.border,
    backgroundColor: theme.panel,
    padding: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.18,
    shadowRadius: 20,
    elevation: 10,
  },
  conversationsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 4,
    paddingBottom: 10,
  },
  conversationsTitle: {
    color: theme.text,
    fontSize: 18,
    fontWeight: '800',
  },
  conversationsSubtitle: {
    color: theme.muted,
    fontSize: 12,
    fontWeight: '600',
    marginTop: 2,
  },
  newConversationButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.accent,
  },
  conversationsList: {
    gap: 8,
    paddingBottom: 4,
  },
  conversationsLoading: {
    minHeight: 160,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  conversationsLoadingText: {
    color: theme.muted,
    fontSize: 13,
    fontWeight: '600',
  },
  emptyConversations: {
    minHeight: 150,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  emptyConversationsText: {
    color: theme.muted,
    fontSize: 13,
    fontWeight: '600',
  },
  conversationItem: {
    minHeight: 62,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: theme.border,
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
  conversationItemActive: {
    borderColor: theme.accent,
    backgroundColor: theme.accent,
  },
  conversationIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.72)',
  },
  conversationTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  conversationTitle: {
    color: theme.text,
    fontSize: 14,
    fontWeight: '800',
  },
  conversationTitleActive: {
    color: '#FFFFFF',
  },
  conversationDate: {
    color: theme.muted,
    fontSize: 11,
    fontWeight: '600',
    marginTop: 3,
  },
  conversationDateActive: {
    color: 'rgba(255,255,255,0.78)',
  },
  deleteConversationButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.18)',
    alignItems: 'flex-end',
    paddingTop: 6,
    paddingRight: 10,
  },
  settingsMenu: {
    width: 230,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: theme.border,
    backgroundColor: theme.panel,
    paddingVertical: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.14,
    shadowRadius: 16,
    elevation: 8,
  },
  settingsItem: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
  },
  settingsItemText: {
    color: theme.text,
    fontSize: 15,
    fontWeight: '600',
  },
  dangerText: {
    color: '#B42318',
  },
  modalRoot: {
    flex: 1,
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 18,
    backgroundColor: 'rgba(15, 23, 42, 0.32)',
  },
  personalizationCard: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: theme.border,
    backgroundColor: theme.panel,
    padding: 16,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 14,
  },
  modalTitle: {
    color: theme.text,
    fontSize: 18,
    fontWeight: '800',
  },
  modalSubtitle: {
    color: theme.muted,
    fontSize: 13,
    marginTop: 3,
  },
  modalClose: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.panelSoft,
  },
  personalizationInput: {
    minHeight: 112,
    maxHeight: 180,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: theme.border,
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: theme.text,
    fontSize: 15,
    lineHeight: 21,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 14,
  },
  secondaryButton: {
    minWidth: 92,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.panelSoft,
    paddingHorizontal: 16,
  },
  secondaryButtonText: {
    color: theme.text,
    fontSize: 14,
    fontWeight: '700',
  },
  primaryButton: {
    minWidth: 92,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.accent,
    paddingHorizontal: 16,
  },
  primaryButtonDisabled: {
    opacity: 0.45,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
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
  loadingMessagesOverlay: {
    position: 'absolute',
    top: 14,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 18,
    backgroundColor: 'rgba(31, 41, 55, 0.9)',
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  loadingMessagesText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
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
  attachmentsRow: {
    maxWidth: 720,
    width: '100%',
    alignSelf: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 8,
  },
  attachmentChip: {
    maxWidth: '100%',
    minHeight: 34,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: theme.border,
    backgroundColor: theme.panel,
    paddingLeft: 10,
    paddingRight: 5,
  },
  attachmentName: {
    maxWidth: 220,
    color: theme.text,
    fontSize: 13,
    fontWeight: '600',
  },
  attachmentRemove: {
    width: 26,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  attachButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.panelSoft,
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
