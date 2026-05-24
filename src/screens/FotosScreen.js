// src/screens/FotosScreen.js
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, FlatList, StyleSheet, TouchableOpacity,
  Alert, Modal, NativeModules, Platform, ScrollView, useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as Sharing from 'expo-sharing';
import { useObras } from '../context/ObraContext';
import Button from '../components/Button';
import CachedPhotoImage from '../components/CachedPhotoImage';
import { colors } from '../styles/globalStyles';
import { formatDate } from '../utils/helpers';
import { getCachedPhotoUri, precachePhotoUris } from '../utils/photoCache';

const CATS = ['Antes', 'Durante', 'Depois'];
const CAT_COLOR = { Antes: '#E91E63', Durante: '#2196F3', Depois: '#4CAF50' };
const CAT_ORDER = { Antes: 0, Durante: 1, Depois: 2 };

const sortPhotosByCategory = (photos = []) => (
  photos
    .map((photo, index) => ({ photo, index }))
    .sort((a, b) => {
      const categoryDiff =
        (CAT_ORDER[a.photo.category] ?? Number.MAX_SAFE_INTEGER) -
        (CAT_ORDER[b.photo.category] ?? Number.MAX_SAFE_INTEGER);

      if (categoryDiff !== 0) return categoryDiff;
      return a.index - b.index;
    })
    .map(({ photo }) => photo)
);

const getPhotoPreviewUri = (photo) => photo?.thumbnailUri || photo?.uri;

const PhotoGridItem = React.memo(function PhotoGridItem({
  item,
  isSelected,
  selectionMode,
  onPress,
  onLongPress,
  onMenuPress,
}) {
  return (
    <View style={styles.thumb}>
      <TouchableOpacity
        style={StyleSheet.absoluteFill}
        onPress={onPress}
        onLongPress={onLongPress}
        delayLongPress={350}
        activeOpacity={0.85}
      >
        <CachedPhotoImage
          uri={getPhotoPreviewUri(item)}
          style={[styles.thumbImg, isSelected && styles.thumbSelected]}
        />
      </TouchableOpacity>

      {!selectionMode && (
        <View style={[styles.thumbBadge, { backgroundColor: CAT_COLOR[item.category] ?? '#666' }]}>
          <Text style={styles.thumbBadgeTxt}>{item.category}</Text>
        </View>
      )}

      {selectionMode && (
        <View style={[styles.checkCircle, isSelected && styles.checkCircleActive]}>
          {isSelected && <Ionicons name="checkmark" size={14} color="#fff" />}
        </View>
      )}

      {!selectionMode && (
        <TouchableOpacity
          style={styles.menuBtn}
          onPress={onMenuPress}
          hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
        >
          <Ionicons name="ellipsis-vertical" size={16} color="#fff" />
        </TouchableOpacity>
      )}
    </View>
  );
});

export default function FotosScreen({ route, navigation }) {
  const { width } = useWindowDimensions();
  const { obraId } = route.params;
  const { getObra, addPhotoToObra, removePhotoFromObra } = useObras();

  const [addModal, setAddModal]       = useState(false);
  const [menuPhoto, setMenuPhoto]     = useState(null);
  const [selCat, setSelCat]           = useState('Durante');
  const [filter, setFilter]           = useState('Todas');
  const [loading, setLoading]         = useState(false);
  const [isSharing, setIsSharing]     = useState(false);
  const isSharingRef                  = useRef(false);

  // ── Seleção múltipla ──────────────────────────────────────────────────────
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds]     = useState(new Set());

  const obra = getObra(obraId);
  const photos = useMemo(() => sortPhotosByCategory(obra?.photos ?? []), [obra?.photos]);
  const filtered = useMemo(
    () => (filter === 'Todas' ? photos : photos.filter((p) => p.category === filter)),
    [filter, photos]
  );
  const thumbSize = width / 3;

  // ─── Seleção ──────────────────────────────────────────────────────────────

  const enterSelection = useCallback((photo) => {
    setSelectionMode(true);
    setSelectedIds(new Set([photo.id]));
  }, []);

  const toggleSelect = useCallback((id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }, []);

  const cancelSelection = useCallback(() => {
    setSelectionMode(false);
    setSelectedIds(new Set());
  }, []);

  const handleThumbPress = useCallback((item) => {
    if (selectionMode) {
      toggleSelect(item.id);
    } else {
      const initialIndex = photos.findIndex((photo) => photo.id === item.id);
      navigation.push('PhotoViewer', {
        photos,
        initialIndex: initialIndex >= 0 ? initialIndex : 0,
      });
    }
  }, [navigation, photos, selectionMode, toggleSelect]);

  useEffect(() => {
    const previewUris = photos.slice(0, 24).map(getPhotoPreviewUri);
    precachePhotoUris(previewUris, 3).catch(() => {});
  }, [photos]);

  const keyExtractor = useCallback((item) => item.id, []);

  const getItemLayout = useCallback(
    (_, index) => ({
      length: thumbSize,
      offset: thumbSize * Math.floor(index / 3),
      index,
    }),
    [thumbSize]
  );

  const renderPhotoItem = useCallback(
    ({ item }) => (
      <PhotoGridItem
        item={item}
        isSelected={selectedIds.has(item.id)}
        selectionMode={selectionMode}
        onPress={() => handleThumbPress(item)}
        onLongPress={() => !selectionMode && enterSelection(item)}
        onMenuPress={() => setMenuPhoto(item)}
      />
    ),
    [enterSelection, handleThumbPress, selectedIds, selectionMode]
  );

  // ─── Partilha ─────────────────────────────────────────────────────────────

  const beginSharing = () => {
    if (isSharingRef.current) return false;
    isSharingRef.current = true;
    setIsSharing(true);
    return true;
  };

  const finishSharing = () => {
    isSharingRef.current = false;
    setIsSharing(false);
  };

  const shareImage = async (uri) => {
    if (!beginSharing()) return;

    try {
      const available = await Sharing.isAvailableAsync();
      if (!available) {
        Alert.alert('Indisponível', 'Partilha não disponível neste dispositivo.');
        return;
      }
      await Sharing.shareAsync(await getCachedPhotoUri(uri));
    } catch {
      Alert.alert('Erro', 'Não foi possível partilhar a foto.');
    } finally {
      finishSharing();
    }
  };

  const shareMultipleImages = async () => {
    if (!beginSharing()) return;

    const toShare = photos.filter((p) => selectedIds.has(p.id));
    if (toShare.length === 0) {
      finishSharing();
      return;
    }

    try {
      const available = await Sharing.isAvailableAsync();
      if (!available) {
        Alert.alert('Indisponível', 'Partilha não disponível neste dispositivo.');
        return;
      }
      if (toShare.length === 1) {
        await Sharing.shareAsync(await getCachedPhotoUri(toShare[0].uri));
      } else if (Platform.OS !== 'android') {
        Alert.alert('Indisponível', 'Partilha múltipla não disponível neste dispositivo.');
        return;
      } else if (!NativeModules.MultipleImageShare) {
        Alert.alert(
          'Atualização necessária',
          'Reinstale o app Android para ativar a partilha múltipla de fotos.'
        );
        return;
      } else {
        const shareUris = await Promise.all(toShare.map((photo) => getCachedPhotoUri(photo.uri)));
        await NativeModules.MultipleImageShare.shareImages(shareUris);
      }
      cancelSelection();
    } catch {
      Alert.alert('Erro', 'Não foi possível partilhar as fotos.');
    } finally {
      finishSharing();
    }
  };

  const deleteSelectedPhotos = () => {
    const idsToDelete = Array.from(selectedIds);
    if (idsToDelete.length === 0) return;

    Alert.alert(
      'Apagar Fotos',
      `Tem certeza que deseja apagar ${idsToDelete.length} ${idsToDelete.length === 1 ? 'foto selecionada' : 'fotos selecionadas'}?\nEsta ação não pode ser desfeita.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Apagar',
          style: 'destructive',
          onPress: async () => {
            try {
              for (const photoId of idsToDelete) {
                await removePhotoFromObra(obraId, photoId);
              }
              cancelSelection();
            } catch {
              Alert.alert('Erro', 'Não foi possível apagar as fotos selecionadas.');
            }
          },
        },
      ]
    );
  };

  // ─── Picker ───────────────────────────────────────────────────────────────

  const requestAndPick = async (useCamera) => {
    const perm = useCamera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (perm.status !== 'granted') {
      Alert.alert('Permissão negada', useCamera ? 'Acesso à câmera negado.' : 'Acesso à galeria negado.');
      return;
    }

    const result = useCamera
      ? await ImagePicker.launchCameraAsync({ quality: 0.7 })
      : await ImagePicker.launchImageLibraryAsync({ quality: 0.7, allowsMultipleSelection: true });

    if (result.canceled) return;

    setLoading(true);
    try {
      for (const a of result.assets ?? []) {
        await addPhotoToObra(obraId, { uri: a.uri, category: selCat });
      }
      setAddModal(false);
    } catch {
      Alert.alert('Erro', 'Não foi possível salvar a(s) foto(s).');
    } finally {
      setLoading(false);
    }
  };

  // ─── Ações do menu ────────────────────────────────────────────────────────

  const handleEdit = (photo) => {
    setMenuPhoto(null);
    navigation.push('EditPhoto', { obraId, photo });
  };

  const handleShare = (photo) => {
    setMenuPhoto(null);
    shareImage(photo.uri);
  };

  const handleDelete = (photo) => {
    setMenuPhoto(null);
    Alert.alert(
      'Apagar Foto',
      'Tem certeza que deseja apagar esta foto?\nEsta ação não pode ser desfeita.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Apagar',
          style: 'destructive',
          onPress: () => removePhotoFromObra(obraId, photo.id),
        },
      ]
    );
  };

  // ─── Render ───────────────────────────────────────────────────────────────

  const selectedCount = selectedIds.size;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['bottom']}>

      {/* Barra de seleção múltipla */}
      {selectionMode ? (
        <View style={styles.selectionBar}>
          <TouchableOpacity onPress={cancelSelection} style={styles.selCancelBtn}>
            <Ionicons name="close" size={22} color={colors.text} />
          </TouchableOpacity>
          <Text style={styles.selCountTxt}>
            {selectedCount} {selectedCount === 1 ? 'selecionada' : 'selecionadas'}
          </Text>
          <TouchableOpacity
            style={[styles.selActionBtn, styles.selDeleteBtn, selectedCount === 0 && { opacity: 0.4 }]}
            onPress={deleteSelectedPhotos}
            disabled={selectedCount === 0}
          >
            <Ionicons name="trash-outline" size={18} color="#fff" />
            <Text style={styles.selActionTxt}>Apagar</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.selActionBtn, styles.selShareBtn, (selectedCount === 0 || isSharing) && { opacity: 0.4 }]}
            onPress={shareMultipleImages}
            disabled={selectedCount === 0 || isSharing}
          >
            <Ionicons name="share-outline" size={18} color="#fff" />
            <Text style={styles.selActionTxt}>{isSharing ? 'A preparar...' : 'Partilhar'}</Text>
          </TouchableOpacity>
        </View>
      ) : (
        /* Filtros de categoria */
        <View style={styles.filterBar}>
          {['Todas', ...CATS].map((c) => (
            <TouchableOpacity
              key={c}
              style={[styles.chip, filter === c && { backgroundColor: CAT_COLOR[c] ?? colors.primary }]}
              onPress={() => setFilter(c)}
            >
              <Text style={[styles.chipTxt, filter === c && { color: '#fff', fontWeight: '700' }]}>
                {c}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      {/* Grade de fotos */}
      <FlatList
        data={filtered}
        keyExtractor={keyExtractor}
        numColumns={3}
        initialNumToRender={9}
        maxToRenderPerBatch={6}
        updateCellsBatchingPeriod={50}
        windowSize={5}
        removeClippedSubviews
        getItemLayout={getItemLayout}
        extraData={`${selectionMode}-${Array.from(selectedIds).join(',')}`}
        contentContainerStyle={[styles.grid, filtered.length === 0 && { flex: 1 }]}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Ionicons name="camera-outline" size={52} color={colors.border} />
            <Text style={styles.emptyTxt}>Nenhuma foto ainda</Text>
          </View>
        }
        renderItem={renderPhotoItem}
      />
      {/* FAB (oculto em modo seleção) */}
      {!selectionMode && (
        <TouchableOpacity style={styles.fab} onPress={() => setAddModal(true)}>
          <Ionicons name="add" size={34} color={colors.text} />
        </TouchableOpacity>
      )}

      {/* ─── Modal: adicionar foto ─────────────────────────────────────────── */}
      <Modal visible={addModal} animationType="slide" presentationStyle="pageSheet">
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
          <View style={styles.modalHead}>
            <Text style={styles.modalTitle}>Adicionar Foto</Text>
            <TouchableOpacity onPress={() => setAddModal(false)}>
              <Ionicons name="close" size={24} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>
          <ScrollView style={{ padding: 20 }}>
            <Text style={styles.catLabel}>Categoria:</Text>
            <View style={styles.catRow}>
              {CATS.map((c) => (
                <TouchableOpacity
                  key={c}
                  style={[
                    styles.catBtn,
                    selCat === c && { borderColor: CAT_COLOR[c], backgroundColor: CAT_COLOR[c] + '18' },
                  ]}
                  onPress={() => setSelCat(c)}
                >
                  <Text style={[styles.catBtnTxt, selCat === c && { color: CAT_COLOR[c], fontWeight: '700' }]}>
                    {c}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <Button
              title="Tirar Foto"
              onPress={() => requestAndPick(true)}
              loading={loading}
              style={{ marginBottom: 12 }}
              icon={<Ionicons name="camera-outline" size={20} color="#fff" />}
            />
            <Button
              title="Escolher da Galeria"
              onPress={() => requestAndPick(false)}
              loading={loading}
              variant="outline"
              icon={<Ionicons name="images-outline" size={20} color={colors.primary} />}
            />
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* ─── Menu ⋮ — bottom sheet ────────────────────────────────────────── */}
      <Modal
        visible={!!menuPhoto}
        transparent
        animationType="fade"
        onRequestClose={() => setMenuPhoto(null)}
      >
        <TouchableOpacity
          style={styles.overlay}
          activeOpacity={1}
          onPress={() => setMenuPhoto(null)}
        >
          <View style={styles.menuSheet}>
            {/* Cabeçalho: miniatura + categoria */}
            <View style={styles.menuHeader}>
              {menuPhoto && (
                <CachedPhotoImage uri={getPhotoPreviewUri(menuPhoto)} style={styles.menuThumb} />
              )}
              <View>
                <Text style={styles.menuHeaderTxt}>
                  {menuPhoto?.category ?? ''}
                </Text>
                <Text style={styles.menuHeaderDate}>
                  {menuPhoto ? formatDate(menuPhoto.date) : ''}
                </Text>
              </View>
            </View>
            <View style={styles.menuDivider} />

            {/* Editar */}
            <TouchableOpacity style={styles.menuItem} onPress={() => handleEdit(menuPhoto)}>
              <View style={[styles.menuIconWrap, { backgroundColor: colors.secondary + '18' }]}>
                <Ionicons name="pencil-outline" size={20} color={colors.secondary} />
              </View>
              <Text style={styles.menuItemTxt}>Editar</Text>
              <Ionicons name="chevron-forward" size={16} color={colors.border} />
            </TouchableOpacity>

            {/* Partilhar */}
            <TouchableOpacity style={styles.menuItem} onPress={() => handleShare(menuPhoto)}>
              <View style={[styles.menuIconWrap, { backgroundColor: colors.primary + '18' }]}>
                <Ionicons name="share-outline" size={20} color={colors.primary} />
              </View>
              <Text style={styles.menuItemTxt}>Partilhar</Text>
              <Ionicons name="chevron-forward" size={16} color={colors.border} />
            </TouchableOpacity>

            {/* Apagar */}
            <TouchableOpacity style={styles.menuItem} onPress={() => handleDelete(menuPhoto)}>
              <View style={[styles.menuIconWrap, { backgroundColor: colors.danger + '18' }]}>
                <Ionicons name="trash-outline" size={20} color={colors.danger} />
              </View>
              <Text style={[styles.menuItemTxt, { color: colors.danger }]}>Apagar</Text>
              <Ionicons name="chevron-forward" size={16} color={colors.border} />
            </TouchableOpacity>

            {/* Cancelar */}
            <TouchableOpacity style={styles.menuCancel} onPress={() => setMenuPhoto(null)}>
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
    flexDirection: 'row', padding: 10, gap: 8,
    backgroundColor: colors.surface,
    borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  chip: {
    paddingHorizontal: 14, paddingVertical: 6,
    borderRadius: 20, backgroundColor: colors.background,
    borderWidth: 1, borderColor: colors.border,
  },
  chipTxt: { fontSize: 13, color: colors.textSecondary, fontWeight: '500' },

  // ── Barra de seleção ──
  selectionBar: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 12, paddingVertical: 8, gap: 10,
    backgroundColor: colors.surface,
    borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  selCancelBtn: { padding: 4 },
  selCountTxt: { flex: 1, fontSize: 15, fontWeight: '600', color: colors.text },
  selActionBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    borderRadius: 20, paddingHorizontal: 12, paddingVertical: 7,
  },
  selDeleteBtn: { backgroundColor: colors.danger },
  selShareBtn: { backgroundColor: colors.primary },
  selActionTxt: { fontSize: 13, fontWeight: '700', color: '#fff' },

  // ── Grade ──
  grid: { padding: 1, paddingBottom: 100 },
  thumb: { width: '33.33%', aspectRatio: 1, padding: 1.5, position: 'relative' },
  thumbImg: { width: '100%', height: '100%', borderRadius: 4 },
  thumbSelected: { opacity: 0.6, borderWidth: 3, borderColor: colors.primary, borderRadius: 4 },
  thumbBadge: {
    position: 'absolute', bottom: 6, left: 6,
    paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4,
  },
  thumbBadgeTxt: { fontSize: 9, color: '#fff', fontWeight: '700' },
  menuBtn: {
    position: 'absolute', top: 6, right: 6,
    width: 26, height: 26, borderRadius: 13,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center', justifyContent: 'center',
  },

  // ── Indicador de seleção ──
  checkCircle: {
    position: 'absolute', top: 6, right: 6,
    width: 22, height: 22, borderRadius: 11,
    borderWidth: 2, borderColor: '#fff',
    backgroundColor: 'rgba(0,0,0,0.3)',
    alignItems: 'center', justifyContent: 'center',
  },
  checkCircleActive: {
    backgroundColor: colors.primary, borderColor: colors.primary,
  },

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
  catRow: { flexDirection: 'row', gap: 10, marginBottom: 24 },
  catBtn: {
    flex: 1, paddingVertical: 10, borderRadius: 8,
    borderWidth: 1.5, borderColor: colors.border,
    alignItems: 'center', backgroundColor: colors.background,
  },
  catBtnTxt: { fontSize: 14, color: colors.textSecondary },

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
  menuThumb: { width: 48, height: 48, borderRadius: 8 },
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
