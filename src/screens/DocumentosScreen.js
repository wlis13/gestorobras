// src/screens/DocumentosScreen.js
import React, { useState } from 'react';
import {
  View, Text, FlatList, StyleSheet, TouchableOpacity,
  Alert, Modal, ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { useObras } from '../context/ObraContext';
import Input from '../components/Input';
import Button from '../components/Button';
import KeyboardAwareScrollView from '../components/KeyboardAwareScrollView';
import { colors } from '../styles/globalStyles';
import { formatDate, formatFileSize } from '../utils/helpers';
import { openDocumentExternally } from '../utils/openDocumentExternally';

const CATS = ['orçamento', 'proposta', 'contrato', 'outros'];
const CAT_CFG = {
  'orçamento': { iconName: 'cash-outline',     color: '#4CAF50' },
  'proposta':  { iconName: 'pencil-outline',    color: '#2196F3' },
  'contrato':  { iconName: 'ribbon-outline',    color: '#9C27B0' },
  'outros':    { iconName: 'document-outline',  color: '#607D8B' },
};

const DOCUMENTS_DIR = `${FileSystem.documentDirectory}obra-documents`;

const sanitizeFileName = (name) => (name || `document-${Date.now()}`)
  .replace(/[\\/:*?"<>|]+/g, '-')
  .replace(/\s+/g, ' ')
  .trim();

const persistPickedDocument = async (asset, obraId) => {
  if (!asset?.uri || /^https?:\/\//i.test(asset.uri)) return asset.uri;

  const obraDir = `${DOCUMENTS_DIR}/${obraId}`;
  await FileSystem.makeDirectoryAsync(obraDir, { intermediates: true });

  const safeName = sanitizeFileName(asset.name);
  const destination = `${obraDir}/${Date.now()}-${safeName}`;
  await FileSystem.copyAsync({ from: asset.uri, to: destination });
  return destination;
};

export default function DocumentosScreen({ route, navigation }) {
  const { obraId } = route.params;
  const { getObra, addDocumentToObra, removeDocumentFromObra } = useObras();

  // ── Estado geral ────────────────────────────────────────────────────────────
  const [filter,   setFilter]   = useState('Todos');
  const [menuDoc,  setMenuDoc]  = useState(null);
  const [loading,  setLoading]  = useState(false);

  // ── Fluxo de adição: ficheiro(s) primeiro, depois nome/categoria ────────────
  const [pendingFiles, setPendingFiles] = useState([]); // assets do DocumentPicker
  const [docName,      setDocName]      = useState('');
  const [selCat,       setSelCat]       = useState('outros');

  // ── Seleção múltipla ────────────────────────────────────────────────────────
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds,   setSelectedIds]   = useState(new Set());

  const obra     = getObra(obraId);
  const docs     = obra?.documents ?? [];
  const filtered = filter === 'Todos' ? docs : docs.filter((d) => d.category === filter);

  // ── Seleção ─────────────────────────────────────────────────────────────────

  const enterSelection = (doc) => {
    setSelectionMode(true);
    setSelectedIds(new Set([doc.id]));
    setMenuDoc(null);
  };

  const toggleSelect = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const exitSelection = () => {
    setSelectionMode(false);
    setSelectedIds(new Set());
  };

  // ── Adicionar: abre picker de ficheiros directamente ────────────────────────

  const isSingle = pendingFiles.length === 1;

  const pickDocFirst = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: '*/*',
        copyToCacheDirectory: true,
        multiple: true,
      });
      if (result.canceled || !result.assets?.length) return;
      setDocName('');
      setSelCat('outros');
      setPendingFiles(result.assets);
    } catch {
      Alert.alert('Erro', 'Não foi possível selecionar o arquivo.');
    }
  };

  const confirmSave = async () => {
    if (!pendingFiles.length) return;
    setLoading(true);
    try {
      for (const asset of pendingFiles) {
        const persistedUri = await persistPickedDocument(asset, obraId);
        await addDocumentToObra(obraId, {
          name:       isSingle ? (docName.trim() || asset.name) : asset.name,
          uri:        persistedUri,
          mimeType:   asset.mimeType,
          size:       asset.size,
          category:   selCat,
          uploadedAt: new Date().toISOString(),
        });
      }
      setPendingFiles([]);
    } catch {
      Alert.alert('Erro', 'Não foi possível salvar o(s) documento(s).');
    } finally {
      setLoading(false);
    }
  };

  // ── Abrir ────────────────────────────────────────────────────────────────────

  const openDoc = async (doc) => {
    try {
      await openDocumentExternally(doc.uri, doc.mimeType);
    } catch (error) {
      console.warn('[DocumentosScreen] Erro ao abrir documento:', error?.message || error);
      Alert.alert(
        'Erro',
        'Nao foi possivel abrir este documento. Verifique se existe uma app no dispositivo capaz de ler este tipo de arquivo.'
      );
    }
  };

  // ── Ações individuais ───────────────────────────────────────────────────────

  const handleEdit = (doc) => {
    setMenuDoc(null);
    navigation.push('EditDocument', { obraId, document: doc });
  };

  const handleShare = async (doc) => {
    setMenuDoc(null);
    try {
      const available = await Sharing.isAvailableAsync();
      if (!available) {
        Alert.alert('Indisponível', 'Partilha não disponível neste dispositivo.');
        return;
      }
      await Sharing.shareAsync(doc.uri);
    } catch {
      Alert.alert('Erro', 'Não foi possível partilhar o documento.');
    }
  };

  const handleDelete = (doc) => {
    setMenuDoc(null);
    Alert.alert(
      'Apagar Documento',
      'Tem certeza que deseja apagar este documento?\nEsta ação não pode ser desfeita.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Apagar', style: 'destructive',
          onPress: () => removeDocumentFromObra(obraId, doc.id),
        },
      ]
    );
  };

  // ── Ações em lote ────────────────────────────────────────────────────────────

  const handleBatchDelete = () => {
    const count = selectedIds.size;
    Alert.alert(
      'Apagar Documentos',
      `Apagar ${count} documento${count > 1 ? 's' : ''}? Esta ação não pode ser desfeita.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Apagar', style: 'destructive',
          onPress: async () => {
            for (const id of selectedIds) {
              await removeDocumentFromObra(obraId, id);
            }
            exitSelection();
          },
        },
      ]
    );
  };

  const handleBatchShare = async () => {
    const selected = docs.filter((d) => selectedIds.has(d.id));
    const available = await Sharing.isAvailableAsync();
    if (!available) {
      Alert.alert('Indisponível', 'Partilha não disponível neste dispositivo.');
      return;
    }
    for (const doc of selected) {
      try { await Sharing.shareAsync(doc.uri); } catch { /* continua */ }
    }
    exitSelection();
  };

  // ── Render ───────────────────────────────────────────────────────────────────

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['bottom']}>

      {/* Barra de seleção */}
      {selectionMode ? (
        <View style={styles.selBar}>
          <TouchableOpacity onPress={exitSelection} style={styles.selBarBtn}>
            <Ionicons name="close" size={22} color={colors.text} />
          </TouchableOpacity>
          <Text style={styles.selBarTxt}>{selectedIds.size} selecionado{selectedIds.size !== 1 ? 's' : ''}</Text>
          <TouchableOpacity
            onPress={() => setSelectedIds(new Set(filtered.map((d) => d.id)))}
            style={styles.selBarBtn}
          >
            <Text style={styles.selBarAll}>Todos</Text>
          </TouchableOpacity>
        </View>
      ) : (
        /* Filtros */
        <ScrollView
          horizontal showsHorizontalScrollIndicator={false}
          style={styles.filterBar} contentContainerStyle={styles.filterContent}
        >
          {['Todos', ...CATS].map((c) => {
            const cfg = CAT_CFG[c];
            const active = filter === c;
            return (
              <TouchableOpacity
                key={c}
                style={[styles.chip, active && { backgroundColor: cfg?.color ?? colors.primary, borderColor: 'transparent' }]}
                onPress={() => setFilter(c)}
              >
                <View style={styles.chipInner}>
                  {cfg
                    ? <Ionicons name={cfg.iconName} size={13} color={active ? '#fff' : colors.textSecondary} />
                    : <Ionicons name="apps-outline" size={13} color={active ? '#fff' : colors.textSecondary} />
                  }
                  <Text style={[styles.chipTxt, active && { color: '#fff', fontWeight: '700' }]}>
                    {c.charAt(0).toUpperCase() + c.slice(1)}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      )}

      {/* Lista */}
      <FlatList
        data={filtered}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[styles.list, filtered.length === 0 && { flex: 1 }]}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Ionicons name="folder-open-outline" size={52} color={colors.border} />
            <Text style={styles.emptyTxt}>Nenhum documento encontrado</Text>
          </View>
        }
        renderItem={({ item }) => {
          const cfg = CAT_CFG[item.category] ?? CAT_CFG['outros'];
          const isSelected = selectedIds.has(item.id);
          return (
            <TouchableOpacity
              style={[styles.docCard, isSelected && styles.docCardSelected]}
              onPress={() => selectionMode ? toggleSelect(item.id) : openDoc(item)}
              onLongPress={() => enterSelection(item)}
              activeOpacity={0.75}
            >
              {/* Checkbox de seleção */}
              {selectionMode && (
                <View style={[styles.checkbox, isSelected && styles.checkboxChecked]}>
                  {isSelected && <Ionicons name="checkmark" size={14} color="#fff" />}
                </View>
              )}

              <View style={[styles.docIcon, { backgroundColor: cfg.color + '20' }]}>
                <Ionicons name={cfg.iconName} size={26} color={cfg.color} />
              </View>

              <View style={styles.docInfo}>
                <Text style={styles.docName} numberOfLines={2}>{item.name}</Text>
                <View style={styles.docMeta}>
                  <View style={[styles.catPill, { backgroundColor: cfg.color + '20' }]}>
                    <Text style={[styles.catPillTxt, { color: cfg.color }]}>{item.category}</Text>
                  </View>
                  {item.size ? <Text style={styles.docSize}>{formatFileSize(item.size)}</Text> : null}
                </View>
                <View style={styles.docDateRow}>
                  <Ionicons name="calendar-outline" size={11} color={colors.textSecondary} />
                  <Text style={styles.docDate}>{formatDate(item.uploadedAt)}</Text>
                </View>
              </View>

              {/* Botão ⋮ — oculto no modo seleção */}
              {!selectionMode && (
                <TouchableOpacity
                  style={styles.menuBtn}
                  onPress={() => setMenuDoc(item)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Ionicons name="ellipsis-vertical" size={20} color={colors.textSecondary} />
                </TouchableOpacity>
              )}
            </TouchableOpacity>
          );
        }}
      />

      {/* Barra inferior de seleção múltipla */}
      {selectionMode && selectedIds.size > 0 && (
        <View style={styles.batchBar}>
          <TouchableOpacity style={styles.batchBtn} onPress={handleBatchShare}>
            <Ionicons name="share-outline" size={22} color={colors.primary} />
            <Text style={styles.batchBtnTxt}>Partilhar</Text>
          </TouchableOpacity>
          <View style={styles.batchDivider} />
          <TouchableOpacity style={styles.batchBtn} onPress={handleBatchDelete}>
            <Ionicons name="trash-outline" size={22} color={colors.danger} />
            <Text style={[styles.batchBtnTxt, { color: colors.danger }]}>Apagar</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* FAB */}
      {!selectionMode && (
        <TouchableOpacity style={styles.fab} onPress={pickDocFirst}>
          <Ionicons name="add" size={34} color={colors.text} />
        </TouchableOpacity>
      )}

      {/* ─── Modal: nome + categoria após selecionar ficheiro(s) ───────────────── */}
      <Modal visible={pendingFiles.length > 0} animationType="slide" presentationStyle="pageSheet">
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
          <View style={styles.modalHead}>
            <TouchableOpacity onPress={() => setPendingFiles([])}>
              <Ionicons name="close" size={24} color={colors.textSecondary} />
            </TouchableOpacity>
            <Text style={styles.modalTitle}>
              {isSingle ? 'Salvar Documento' : `Salvar ${pendingFiles.length} Documentos`}
            </Text>
            <View style={{ width: 24 }} />
          </View>

          <KeyboardAwareScrollView contentContainerStyle={{ padding: 20 }} extraBottomPadding={180}>
            {/* Ficheiro único: nome editável */}
            {isSingle ? (
              <>
                <View style={styles.filePreview}>
                  <Ionicons name="document-attach-outline" size={28} color={colors.secondary} />
                  <Text style={styles.filePreviewName} numberOfLines={2}>{pendingFiles[0]?.name}</Text>
                  {pendingFiles[0]?.size ? (
                    <Text style={styles.filePreviewSize}>{formatFileSize(pendingFiles[0].size)}</Text>
                  ) : null}
                </View>
                <Input
                  label="Nome do documento (opcional)"
                  value={docName}
                  onChangeText={setDocName}
                  placeholder="Deixe vazio para usar o nome do arquivo"
                />
              </>
            ) : (
              /* Múltiplos ficheiros: lista compacta */
              <View style={styles.multiFileList}>
                <View style={styles.multiFileHeader}>
                  <Ionicons name="documents-outline" size={22} color={colors.secondary} />
                  <Text style={styles.multiFileHeaderTxt}>
                    {pendingFiles.length} ficheiros selecionados
                  </Text>
                </View>
                {pendingFiles.map((f, i) => (
                  <View key={i} style={styles.multiFileRow}>
                    <Ionicons name="document-outline" size={16} color={colors.textSecondary} />
                    <Text style={styles.multiFileRowTxt} numberOfLines={1}>{f.name}</Text>
                    {f.size ? <Text style={styles.multiFileRowSize}>{formatFileSize(f.size)}</Text> : null}
                  </View>
                ))}
              </View>
            )}

            <Text style={styles.catLabel}>
              {isSingle ? 'Categoria:' : 'Categoria (aplicada a todos):'}
            </Text>
            <View style={styles.catGrid}>
              {CATS.map((c) => {
                const cfg = CAT_CFG[c];
                const active = selCat === c;
                return (
                  <TouchableOpacity
                    key={c}
                    style={[styles.catBtn, active && { borderColor: cfg.color, backgroundColor: cfg.color + '15' }]}
                    onPress={() => setSelCat(c)}
                  >
                    <Ionicons name={cfg.iconName} size={28} color={active ? cfg.color : colors.textSecondary} />
                    <Text style={[styles.catBtnTxt, active && { color: cfg.color, fontWeight: '700' }]}>
                      {c.charAt(0).toUpperCase() + c.slice(1)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Button
              title={isSingle ? 'Salvar Documento' : `Salvar ${pendingFiles.length} Documentos`}
              onPress={confirmSave}
              loading={loading}
              icon={<Ionicons name="checkmark-circle-outline" size={20} color="#fff" />}
            />
          </KeyboardAwareScrollView>
        </SafeAreaView>
      </Modal>

      {/* ─── Menu ⋮ bottom sheet ──────────────────────────────────────────────── */}
      <Modal visible={!!menuDoc} transparent animationType="fade" onRequestClose={() => setMenuDoc(null)}>
        <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={() => setMenuDoc(null)}>
          <View style={styles.menuSheet}>
            <View style={styles.menuHeader}>
              {menuDoc && (
                <View style={[styles.menuIconWrapLg, { backgroundColor: (CAT_CFG[menuDoc.category] ?? CAT_CFG['outros']).color + '20' }]}>
                  <Ionicons
                    name={(CAT_CFG[menuDoc.category] ?? CAT_CFG['outros']).iconName}
                    size={24}
                    color={(CAT_CFG[menuDoc.category] ?? CAT_CFG['outros']).color}
                  />
                </View>
              )}
              <View style={{ flex: 1 }}>
                <Text style={styles.menuHeaderTxt} numberOfLines={2}>{menuDoc?.name ?? ''}</Text>
                <Text style={styles.menuHeaderDate}>
                  {menuDoc?.category ? menuDoc.category.charAt(0).toUpperCase() + menuDoc.category.slice(1) : ''}
                  {menuDoc?.uploadedAt ? '  ·  ' + formatDate(menuDoc.uploadedAt) : ''}
                </Text>
              </View>
            </View>
            <View style={styles.menuDivider} />

            <TouchableOpacity style={styles.menuItem} onPress={() => enterSelection(menuDoc)}>
              <View style={[styles.menuIconWrap, { backgroundColor: '#FF9800' + '18' }]}>
                <Ionicons name="checkbox-outline" size={20} color="#FF9800" />
              </View>
              <Text style={styles.menuItemTxt}>Selecionar</Text>
              <Ionicons name="chevron-forward" size={16} color={colors.border} />
            </TouchableOpacity>

            <TouchableOpacity style={styles.menuItem} onPress={() => handleEdit(menuDoc)}>
              <View style={[styles.menuIconWrap, { backgroundColor: colors.secondary + '18' }]}>
                <Ionicons name="pencil-outline" size={20} color={colors.secondary} />
              </View>
              <Text style={styles.menuItemTxt}>Editar</Text>
              <Ionicons name="chevron-forward" size={16} color={colors.border} />
            </TouchableOpacity>

            <TouchableOpacity style={styles.menuItem} onPress={() => handleShare(menuDoc)}>
              <View style={[styles.menuIconWrap, { backgroundColor: colors.primary + '18' }]}>
                <Ionicons name="share-outline" size={20} color={colors.primary} />
              </View>
              <Text style={styles.menuItemTxt}>Partilhar</Text>
              <Ionicons name="chevron-forward" size={16} color={colors.border} />
            </TouchableOpacity>

            <TouchableOpacity style={styles.menuItem} onPress={() => handleDelete(menuDoc)}>
              <View style={[styles.menuIconWrap, { backgroundColor: colors.danger + '18' }]}>
                <Ionicons name="trash-outline" size={20} color={colors.danger} />
              </View>
              <Text style={[styles.menuItemTxt, { color: colors.danger }]}>Apagar</Text>
              <Ionicons name="chevron-forward" size={16} color={colors.border} />
            </TouchableOpacity>

            <TouchableOpacity style={styles.menuCancel} onPress={() => setMenuDoc(null)}>
              <Text style={styles.menuCancelTxt}>Cancelar</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  // ── Seleção ──
  selBar: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border,
    paddingHorizontal: 16, paddingVertical: 12,
  },
  selBarBtn: { padding: 4 },
  selBarTxt: { fontSize: 15, fontWeight: '700', color: colors.text },
  selBarAll: { fontSize: 14, fontWeight: '600', color: colors.primary },

  // ── Filtros ──
  filterBar: { backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border, maxHeight: 56 },
  filterContent: { paddingHorizontal: 12, paddingVertical: 10, gap: 8, alignItems: 'center' },
  chip: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 20, backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border },
  chipInner: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  chipTxt: { fontSize: 13, color: colors.textSecondary, fontWeight: '500' },

  // ── Lista ──
  list: { padding: 16, paddingBottom: 100 },
  docCard: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.surface, borderRadius: 12, marginBottom: 10,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05, shadowRadius: 3, elevation: 2,
    paddingLeft: 14,
  },
  docCardSelected: { borderWidth: 2, borderColor: colors.primary },
  checkbox: {
    width: 22, height: 22, borderRadius: 11,
    borderWidth: 2, borderColor: colors.border,
    alignItems: 'center', justifyContent: 'center',
    marginRight: 10, backgroundColor: '#fff',
  },
  checkboxChecked: { backgroundColor: colors.primary, borderColor: colors.primary },
  docIcon: { width: 50, height: 50, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  docInfo: { flex: 1, paddingVertical: 14 },
  docName: { fontSize: 14, fontWeight: '600', color: colors.text, marginBottom: 6 },
  docMeta: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  catPill: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 },
  catPillTxt: { fontSize: 11, fontWeight: '600' },
  docSize: { fontSize: 11, color: colors.textSecondary },
  docDateRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  docDate: { fontSize: 11, color: colors.textSecondary },
  menuBtn: { paddingHorizontal: 14, paddingVertical: 14 },

  // ── Barra de lote ──
  batchBar: {
    flexDirection: 'row', backgroundColor: colors.surface,
    borderTopWidth: 1, borderTopColor: colors.border,
    paddingBottom: 20,
  },
  batchBtn: { flex: 1, alignItems: 'center', paddingVertical: 14, gap: 4 },
  batchBtnTxt: { fontSize: 13, fontWeight: '600', color: colors.primary },
  batchDivider: { width: 1, backgroundColor: colors.border, marginVertical: 10 },

  // ── Vazio ──
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 },
  emptyTxt: { fontSize: 16, fontWeight: '600', color: colors.text },

  // ── FAB ──
  fab: {
    position: 'absolute', bottom: 24, right: 24,
    width: 60, height: 60, borderRadius: 30, backgroundColor: colors.accent,
    alignItems: 'center', justifyContent: 'center',
    shadowColor: '#000', shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3, shadowRadius: 8, elevation: 8,
  },

  // ── Modal salvar ──
  modalHead: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    padding: 20, backgroundColor: colors.surface,
    borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  modalTitle: { fontSize: 18, fontWeight: '700', color: colors.text },
  filePreview: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: colors.secondary + '12',
    borderRadius: 10, padding: 12, marginBottom: 16,
  },
  filePreviewName: { flex: 1, fontSize: 13, fontWeight: '600', color: colors.text },
  filePreviewSize: { fontSize: 12, color: colors.textSecondary },
  multiFileList: {
    backgroundColor: colors.secondary + '10',
    borderRadius: 10, padding: 12, marginBottom: 16, gap: 8,
  },
  multiFileHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  multiFileHeaderTxt: { fontSize: 14, fontWeight: '700', color: colors.text },
  multiFileRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  multiFileRowTxt: { flex: 1, fontSize: 13, color: colors.text },
  multiFileRowSize: { fontSize: 11, color: colors.textSecondary },
  catLabel: { fontSize: 14, fontWeight: '600', color: colors.text, marginBottom: 10 },
  catGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 24 },
  catBtn: {
    width: '47%', padding: 14, borderRadius: 10,
    borderWidth: 1.5, borderColor: colors.border,
    alignItems: 'center', gap: 6, backgroundColor: colors.background,
  },
  catBtnTxt: { fontSize: 13, color: colors.textSecondary },

  // ── Menu bottom sheet ──
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  menuSheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 20, borderTopRightRadius: 20,
    paddingBottom: 32, paddingTop: 12, paddingHorizontal: 16,
  },
  menuHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  menuIconWrapLg: { width: 48, height: 48, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  menuHeaderTxt: { fontSize: 14, fontWeight: '700', color: colors.text },
  menuHeaderDate: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  menuDivider: { height: 1, backgroundColor: colors.border, marginVertical: 8 },
  menuItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, gap: 14 },
  menuIconWrap: { width: 40, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  menuItemTxt: { flex: 1, fontSize: 16, fontWeight: '500', color: colors.text },
  menuCancel: {
    marginTop: 8, paddingVertical: 14, borderRadius: 12,
    backgroundColor: colors.background, alignItems: 'center',
  },
  menuCancelTxt: { fontSize: 16, fontWeight: '600', color: colors.textSecondary },
});
