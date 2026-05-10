import React, { useEffect, useRef, useState } from 'react';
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
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';

import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { supabase } from '../services/supabase';

const CHAT_STORAGE_KEY = '@gestor_obras:chat_question_messages';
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

export default function ChatQuestionScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const [messages, setMessages] = useState(initialMessages);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [composerHeight, setComposerHeight] = useState(84);
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [personalizationVisible, setPersonalizationVisible] = useState(false);
  const [personalizationText, setPersonalizationText] = useState('');
  const [savingPersonalization, setSavingPersonalization] = useState(false);
  const [attachments, setAttachments] = useState([]);

  const listRef = useRef(null);

  useEffect(() => {
    navigation.setOptions({
      headerTitle: () => (
        <View style={s.nativeHeaderTitleWrap}>
          <Text style={s.nativeHeaderTitle}>ChatQuestion</Text>
          <Text style={s.nativeHeaderSubtitle}>IA online</Text>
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
    setSettingsVisible(false);
    Alert.alert('Limpar conversa', 'Deseja apagar todas as mensagens deste chat?', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Limpar',
        style: 'destructive',
        onPress: () => setMessages(initialMessages),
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

    try {
      const { data, error } = await invokeChatQuestion({
          messages: toFunctionMessages(nextMessages),
          attachments: attachmentsToSend.map(({ id: _id, ...attachment }) => attachment),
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
  const canSend = hasText || attachments.length > 0;

  return (
    <SafeAreaView style={s.safe} edges={['bottom']}>
      <KeyboardAvoidingView
        style={s.keyboardRoot}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 10 : 60}
      >
        <Modal
          visible={settingsVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setSettingsVisible(false)}
        >
          <Pressable style={s.menuBackdrop} onPress={() => setSettingsVisible(false)}>
            <View style={s.settingsMenu}>
              <Pressable style={s.settingsItem} onPress={openPersonalization}>
                <Ionicons name="person-circle-outline" size={20} color={theme.text} />
                <Text style={s.settingsItemText}>Personalizacao</Text>
              </Pressable>

              <Pressable style={s.settingsItem} onPress={clearChat}>
                <Ionicons name="trash-outline" size={20} color="#B42318" />
                <Text style={[s.settingsItemText, s.dangerText]}>Limpar conversa</Text>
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
            style={s.modalRoot}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          >
            <Pressable style={s.modalBackdrop} onPress={() => setPersonalizationVisible(false)}>
              <Pressable style={s.personalizationCard}>
                <View style={s.modalHeader}>
                  <View>
                    <Text style={s.modalTitle}>Personalizacao</Text>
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
              paddingBottom: composerHeight + 20,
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

        <View
          style={[
            s.composerDock,
            {
              paddingBottom: Math.max(insets.bottom, 10),
            },
          ]}
          onLayout={(event) => setComposerHeight(event.nativeEvent.layout.height)}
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
