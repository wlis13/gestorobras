// src/screens/FotosScreen.js
import React, { useState } from 'react';
import {
  View, Text, FlatList, StyleSheet, TouchableOpacity,
  Image, Alert, Modal, ScrollView, Share, Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useObras } from '../context/ObraContext';
import Button from '../components/Button';
import { colors } from '../styles/globalStyles';
import { formatDate } from '../utils/helpers';

const CATS = ['Antes', 'Durante', 'Depois'];
const CAT_COLOR = { Antes: '#E91E63', Durante: '#2196F3', Depois: '#4CAF50' };

export default function FotosScreen({ route, navigation }) {
  const { obraId } = route.params;
  const { getObra, addPhotoToObra, removePhotoFromObra } = useObras();

  const [addModal, setAddModal]     = useState(false);
  const [viewPhoto, setViewPhoto]   = useState(null);
  const [menuPhoto, setMenuPhoto]   = useState(null); // foto com menu aberto
  const [selCat, setSelCat]         = useState('Durante');
  const [filter, setFilter]         = useState('Todas');
  const [loading, setLoading]       = useState(false);

  const obra     = getObra(obraId);
  const photos   = obra?.photos ?? [];
  const filtered = filter === 'Todas' ? photos : photos.filter((p) => p.category === filter);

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
      ? await ImagePicker.launchCameraAsync({ quality: 0.8 })
      : await ImagePicker.launchImageLibraryAsync({ quality: 0.8, allowsMultipleSelection: true });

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
    navigation.navigate('EditPhoto', { obraId, photo });
  };

  const handleShare = async (photo) => {
    setMenuPhoto(null);
    try {
      await Share.share({
        message: Platform.OS === 'android' ? photo.uri : `Foto da obra — ${photo.category}`,
        url: Platform.OS === 'ios' ? photo.uri : undefined,
      });
    } catch {
      Alert.alert('Erro', 'Não foi possível partilhar a foto.');
    }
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

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['bottom']}>
      {/* Filtros de categoria */}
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

      {/* Grade de fotos */}
      <FlatList
        data={filtered}
        keyExtractor={(item) => item.id}
        numColumns={3}
        contentContainerStyle={[styles.grid, filtered.length === 0 && { flex: 1 }]}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Ionicons name="camera-outline" size={52} color={colors.border} />
            <Text style={styles.emptyTxt}>Nenhuma foto ainda</Text>
          </View>
        }
        renderItem={({ item }) => (
          <View style={styles.thumb}>
            {/* Imagem clicável → visualizador */}
            <TouchableOpacity
              style={StyleSheet.absoluteFill}
              onPress={() => setViewPhoto(item)}
              activeOpacity={0.85}
            >
              <Image source={{ uri: item.uri }} style={styles.thumbImg} />
            </TouchableOpacity>

            {/* Badge de categoria */}
            <View style={[styles.thumbBadge, { backgroundColor: CAT_COLOR[item.category] ?? '#666' }]}>
              <Text style={styles.thumbBadgeTxt}>{item.category}</Text>
            </View>

            {/* Botão ⋮ */}
            <TouchableOpacity
              style={styles.menuBtn}
              onPress={() => setMenuPhoto(item)}
              hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
            >
              <Ionicons name="ellipsis-vertical" size={16} color="#fff" />
            </TouchableOpacity>
          </View>
        )}
      />

      {/* FAB */}
      <TouchableOpacity style={styles.fab} onPress={() => setAddModal(true)}>
        <Ionicons name="add" size={34} color={colors.text} />
      </TouchableOpacity>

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

      {/* ─── Modal: visualizar foto ────────────────────────────────────────── */}
      <Modal visible={!!viewPhoto} animationType="fade" transparent>
        <View style={styles.viewer}>
          <TouchableOpacity style={styles.viewerClose} onPress={() => setViewPhoto(null)}>
            <Ionicons name="close" size={28} color="#fff" />
          </TouchableOpacity>
          {viewPhoto && (
            <>
              <Image source={{ uri: viewPhoto.uri }} style={styles.viewerImg} resizeMode="contain" />
              <View style={styles.viewerMeta}>
                <View style={[styles.thumbBadge, { backgroundColor: CAT_COLOR[viewPhoto.category] }]}>
                  <Text style={styles.thumbBadgeTxt}>{viewPhoto.category}</Text>
                </View>
                <Text style={styles.viewerDate}>{formatDate(viewPhoto.date)}</Text>
              </View>
            </>
          )}
        </View>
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
                <Image source={{ uri: menuPhoto.uri }} style={styles.menuThumb} />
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
  grid: { padding: 1, paddingBottom: 100 },
  thumb: { width: '33.33%', aspectRatio: 1, padding: 1.5, position: 'relative' },
  thumbImg: { width: '100%', height: '100%', borderRadius: 4 },
  thumbBadge: {
    position: 'absolute', bottom: 6, left: 6,
    paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4,
  },
  thumbBadgeTxt: { fontSize: 9, color: '#fff', fontWeight: '700' },
  // Botão ⋮ sobreposto no canto superior direito
  menuBtn: {
    position: 'absolute', top: 6, right: 6,
    width: 26, height: 26, borderRadius: 13,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center', justifyContent: 'center',
  },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 },
  emptyTxt: { fontSize: 16, fontWeight: '600', color: colors.text },
  fab: {
    position: 'absolute', bottom: 24, right: 24,
    width: 60, height: 60, borderRadius: 30, backgroundColor: colors.accent,
    alignItems: 'center', justifyContent: 'center',
    shadowColor: '#000', shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3, shadowRadius: 8, elevation: 8,
  },
  // Modal adicionar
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
  // Visualizador
  viewer: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.94)',
    alignItems: 'center', justifyContent: 'center',
  },
  viewerClose: { position: 'absolute', top: 52, right: 20, padding: 8, zIndex: 10 },
  viewerImg: { width: '100%', height: '75%' },
  viewerMeta: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 16 },
  viewerDate: { color: 'rgba(255,255,255,0.7)', fontSize: 13 },
  // Menu bottom sheet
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
