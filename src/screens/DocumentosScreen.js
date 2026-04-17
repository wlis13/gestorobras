// src/screens/DocumentosScreen.js
import React, { useState } from 'react';
import {
  View, Text, FlatList, StyleSheet, TouchableOpacity,
  Alert, Modal, ScrollView, Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';
import { useObras } from '../context/ObraContext';
import Input from '../components/Input';
import Button from '../components/Button';
import { colors } from '../styles/globalStyles';
import { formatDate, formatFileSize } from '../utils/helpers';

const CATS = ['orçamento', 'proposta', 'contrato', 'outros'];
const CAT_CFG = {
  'orçamento': { iconName: 'cash-outline',    color: '#4CAF50' },
  'proposta':  { iconName: 'pencil-outline',   color: '#2196F3' },
  'contrato':  { iconName: 'ribbon-outline',   color: '#9C27B0' },
  'outros':    { iconName: 'document-outline', color: '#607D8B' },
};

export default function DocumentosScreen({ route, navigation }) {
  const { obraId } = route.params;
  const { getObra, addDocumentToObra, removeDocumentFromObra } = useObras();

  const [modal, setModal]       = useState(false);
  const [selCat, setSelCat]     = useState('outros');
  const [filter, setFilter]     = useState('Todos');
  const [docName, setDocName]   = useState('');
  const [loading, setLoading]   = useState(false);
  const [menuDoc, setMenuDoc]   = useState(null); // documento com menu aberto

  const obra     = getObra(obraId);
  const docs     = obra?.documents ?? [];
  const filtered = filter === 'Todos' ? docs : docs.filter((d) => d.category === filter);

  // ─── Adicionar documento ──────────────────────────────────────────────────

  const pickDoc = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf', 'image/*'],
        copyToCacheDirectory: true,
      });
      if (result.canceled || !result.assets?.length) return;

      const asset = result.assets[0];
      setLoading(true);
      try {
        await addDocumentToObra(obraId, {
          name: docName.trim() || asset.name,
          uri: asset.uri,
          mimeType: asset.mimeType,
          size: asset.size,
          category: selCat,
          uploadedAt: new Date().toISOString(),
        });
        setDocName('');
        setModal(false);
      } catch {
        Alert.alert('Erro', 'Não foi possível salvar o documento.');
      } finally {
        setLoading(false);
      }
    } catch {
      Alert.alert('Erro', 'Não foi possível selecionar o arquivo.');
    }
  };

  // ─── Abrir documento ──────────────────────────────────────────────────────

  const openDoc = (doc) => {
    Linking.canOpenURL(doc.uri)
      .then((can) => {
        if (can) Linking.openURL(doc.uri);
        else Alert.alert('Aviso', 'Não foi possível abrir este arquivo no dispositivo.');
      })
      .catch(() => Alert.alert('Erro', 'Falha ao tentar abrir o arquivo.'));
  };

  // ─── Ações do menu ────────────────────────────────────────────────────────

  const handleEdit = (doc) => {
    setMenuDoc(null);
    navigation.navigate('EditDocument', { obraId, document: doc });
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
          text: 'Apagar',
          style: 'destructive',
          onPress: () => removeDocumentFromObra(obraId, doc.id),
        },
      ]
    );
  };

  // ─── Render ───────────────────────────────────────────────────────────────

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['bottom']}>

      {/* Filtros */}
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
              style={[
                styles.chip,
                active && { backgroundColor: cfg?.color ?? colors.primary, borderColor: 'transparent' },
              ]}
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
          return (
            <View style={styles.docCard}>
              {/* Área clicável → abre ficheiro */}
              <TouchableOpacity
                style={styles.docCardInner}
                onPress={() => openDoc(item)}
                activeOpacity={0.75}
              >
                <View style={[styles.docIcon, { backgroundColor: cfg.color + '20' }]}>
                  <Ionicons name={cfg.iconName} size={26} color={cfg.color} />
                </View>
                <View style={styles.docInfo}>
                  <Text style={styles.docName} numberOfLines={2}>{item.name}</Text>
                  <View style={styles.docMeta}>
                    <View style={[styles.catPill, { backgroundColor: cfg.color + '20' }]}>
                      <Text style={[styles.catPillTxt, { color: cfg.color }]}>
                        {item.category}
                      </Text>
                    </View>
                    {item.size ? <Text style={styles.docSize}>{formatFileSize(item.size)}</Text> : null}
                  </View>
                  <View style={styles.docDateRow}>
                    <Ionicons name="calendar-outline" size={11} color={colors.textSecondary} />
                    <Text style={styles.docDate}>{formatDate(item.uploadedAt)}</Text>
                  </View>
                </View>
              </TouchableOpacity>

              {/* Botão ⋮ */}
              <TouchableOpacity
                style={styles.menuBtn}
                onPress={() => setMenuDoc(item)}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Ionicons name="ellipsis-vertical" size={20} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
          );
        }}
      />

      {/* FAB */}
      <TouchableOpacity style={styles.fab} onPress={() => setModal(true)}>
        <Ionicons name="add" size={34} color={colors.text} />
      </TouchableOpacity>

      {/* ─── Modal: adicionar documento ───────────────────────────────────── */}
      <Modal visible={modal} animationType="slide" presentationStyle="pageSheet">
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
          <View style={styles.modalHead}>
            <Text style={styles.modalTitle}>Adicionar Documento</Text>
            <TouchableOpacity onPress={() => setModal(false)}>
              <Ionicons name="close" size={24} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>
          <ScrollView style={{ padding: 20 }} keyboardShouldPersistTaps="handled">
            <Input
              label="Nome do documento (opcional)"
              value={docName}
              onChangeText={setDocName}
              placeholder="Deixe vazio para usar o nome do arquivo"
            />
            <Text style={styles.catLabel}>Categoria:</Text>
            <View style={styles.catGrid}>
              {CATS.map((c) => {
                const cfg = CAT_CFG[c];
                const active = selCat === c;
                return (
                  <TouchableOpacity
                    key={c}
                    style={[
                      styles.catBtn,
                      active && { borderColor: cfg.color, backgroundColor: cfg.color + '15' },
                    ]}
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
              title="Selecionar Arquivo (PDF / Imagem)"
              onPress={pickDoc}
              loading={loading}
              icon={<Ionicons name="attach-outline" size={20} color="#fff" />}
            />
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* ─── Menu ⋮ — bottom sheet ────────────────────────────────────────── */}
      <Modal
        visible={!!menuDoc}
        transparent
        animationType="fade"
        onRequestClose={() => setMenuDoc(null)}
      >
        <TouchableOpacity
          style={styles.overlay}
          activeOpacity={1}
          onPress={() => setMenuDoc(null)}
        >
          <View style={styles.menuSheet}>
            {/* Cabeçalho: ícone + nome + categoria */}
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
                <Text style={styles.menuHeaderTxt} numberOfLines={2}>
                  {menuDoc?.name ?? ''}
                </Text>
                <Text style={styles.menuHeaderDate}>
                  {menuDoc?.category
                    ? menuDoc.category.charAt(0).toUpperCase() + menuDoc.category.slice(1)
                    : ''}
                  {menuDoc?.uploadedAt ? '  ·  ' + formatDate(menuDoc.uploadedAt) : ''}
                </Text>
              </View>
            </View>
            <View style={styles.menuDivider} />

            {/* Editar */}
            <TouchableOpacity style={styles.menuItem} onPress={() => handleEdit(menuDoc)}>
              <View style={[styles.menuIconWrap, { backgroundColor: colors.secondary + '18' }]}>
                <Ionicons name="pencil-outline" size={20} color={colors.secondary} />
              </View>
              <Text style={styles.menuItemTxt}>Editar</Text>
              <Ionicons name="chevron-forward" size={16} color={colors.border} />
            </TouchableOpacity>

            {/* Partilhar */}
            <TouchableOpacity style={styles.menuItem} onPress={() => handleShare(menuDoc)}>
              <View style={[styles.menuIconWrap, { backgroundColor: colors.primary + '18' }]}>
                <Ionicons name="share-outline" size={20} color={colors.primary} />
              </View>
              <Text style={styles.menuItemTxt}>Partilhar</Text>
              <Ionicons name="chevron-forward" size={16} color={colors.border} />
            </TouchableOpacity>

            {/* Apagar */}
            <TouchableOpacity style={styles.menuItem} onPress={() => handleDelete(menuDoc)}>
              <View style={[styles.menuIconWrap, { backgroundColor: colors.danger + '18' }]}>
                <Ionicons name="trash-outline" size={20} color={colors.danger} />
              </View>
              <Text style={[styles.menuItemTxt, { color: colors.danger }]}>Apagar</Text>
              <Ionicons name="chevron-forward" size={16} color={colors.border} />
            </TouchableOpacity>

            {/* Cancelar */}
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
  // ── Filtros ──
  filterBar: {
    backgroundColor: colors.surface,
    borderBottomWidth: 1, borderBottomColor: colors.border, maxHeight: 56,
  },
  filterContent: { paddingHorizontal: 12, paddingVertical: 10, gap: 8, alignItems: 'center' },
  chip: {
    paddingHorizontal: 14, paddingVertical: 6, borderRadius: 20,
    backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border,
  },
  chipInner: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  chipTxt: { fontSize: 13, color: colors.textSecondary, fontWeight: '500' },

  // ── Lista ──
  list: { padding: 16, paddingBottom: 100 },
  docCard: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.surface, borderRadius: 12,
    marginBottom: 10,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05, shadowRadius: 3, elevation: 2,
  },
  docCardInner: {
    flex: 1, flexDirection: 'row', alignItems: 'center', padding: 14,
  },
  docIcon: { width: 50, height: 50, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  docInfo: { flex: 1 },
  docName: { fontSize: 14, fontWeight: '600', color: colors.text, marginBottom: 6 },
  docMeta: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  catPill: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 },
  catPillTxt: { fontSize: 11, fontWeight: '600' },
  docSize: { fontSize: 11, color: colors.textSecondary },
  docDateRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  docDate: { fontSize: 11, color: colors.textSecondary },
  menuBtn: { paddingHorizontal: 14, paddingVertical: 14 },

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

  // ── Modal adicionar ──
  modalHead: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    padding: 20, backgroundColor: colors.surface,
    borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  modalTitle: { fontSize: 18, fontWeight: '700', color: colors.text },
  catLabel: { fontSize: 14, fontWeight: '600', color: colors.text, marginBottom: 10 },
  catGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 24 },
  catBtn: {
    width: '47%', padding: 14, borderRadius: 10,
    borderWidth: 1.5, borderColor: colors.border,
    alignItems: 'center', gap: 6, backgroundColor: colors.background,
  },
  catBtnTxt: { fontSize: 13, color: colors.textSecondary },

  // ── Menu bottom sheet ──
  overlay: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  menuSheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 20, borderTopRightRadius: 20,
    paddingBottom: 32, paddingTop: 12,
    paddingHorizontal: 16,
  },
  menuHeader: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingVertical: 8,
  },
  menuIconWrapLg: {
    width: 48, height: 48, borderRadius: 10,
    alignItems: 'center', justifyContent: 'center',
  },
  menuHeaderTxt: { fontSize: 14, fontWeight: '700', color: colors.text },
  menuHeaderDate: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  menuDivider: { height: 1, backgroundColor: colors.border, marginVertical: 8 },
  menuItem: {
    flexDirection: 'row', alignItems: 'center',
    paddingVertical: 14, gap: 14,
  },
  menuIconWrap: {
    width: 40, height: 40, borderRadius: 10,
    alignItems: 'center', justifyContent: 'center',
  },
  menuItemTxt: { flex: 1, fontSize: 16, fontWeight: '500', color: colors.text },
  menuCancel: {
    marginTop: 8, paddingVertical: 14,
    borderRadius: 12, backgroundColor: colors.background,
    alignItems: 'center',
  },
  menuCancelTxt: { fontSize: 16, fontWeight: '600', color: colors.textSecondary },
});
