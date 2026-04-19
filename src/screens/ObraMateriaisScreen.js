// src/screens/ObraMateriaisScreen.js
import React, { useState, useEffect } from 'react';
import {
  View, Text, FlatList, StyleSheet, TouchableOpacity,
  Modal, Alert, Share, ScrollView, Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useObras } from '../context/ObraContext';
import { useMaterials } from '../context/MaterialContext';
import Input from '../components/Input';
import Button from '../components/Button';
import { colors } from '../styles/globalStyles';

// Formata valor em euros com separador europeu (€ 1.250,00)
const formatEur = (value) => {
  const n = parseFloat(value) || 0;
  const formatted = n.toFixed(2)
    .replace('.', ',')
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `€ ${formatted}`;
};

export default function ObraMateriaisScreen({ route, navigation }) {
  const { obraId } = route.params;
  const {
    getObra, addMaterialToObra, updateMaterialInObra, removeMaterialFromObra,
  } = useObras();
  const { materials: catalog } = useMaterials();

  const [menuMaterial, setMenuMaterial] = useState(null);
  const [pickModal, setPickModal]       = useState(false);
  const [pickedItem, setPickedItem]     = useState(null); // item do catálogo selecionado
  const [pickedQty, setPickedQty]       = useState('1');
  const [editModal, setEditModal]       = useState(null); // material da obra a editar
  const [editQty, setEditQty]           = useState('');
  const [loading, setLoading]           = useState(false);

  const obra          = getObra(obraId);
  const obraMaterials = obra?.materials ?? [];

  // ─── Total dinâmico no header ─────────────────────────────────────────────
  useEffect(() => {
    const total = obraMaterials.reduce(
      (sum, m) => sum + (m.price ?? 0) * (m.quantity ?? 0),
      0
    );
    navigation.setOptions({
      headerRight: () => (
        <Text style={{ color: '#fff', fontWeight: '700', fontSize: 15, marginRight: 4 }}>
          {formatEur(total)}
        </Text>
      ),
    });
  }, [obraMaterials, navigation]);

  // ─── Adicionar material à obra ────────────────────────────────────────────

  const openPick = () => {
    setPickedItem(null);
    setPickedQty('1');
    setPickModal(true);
  };

  const confirmAdd = async () => {
    const qty = parseFloat(pickedQty.replace(',', '.'));
    if (isNaN(qty) || qty <= 0) {
      Alert.alert('Quantidade inválida', 'Insira uma quantidade válida.');
      return;
    }
    setLoading(true);
    try {
      await addMaterialToObra(obraId, {
        materialId: pickedItem.id,
        name:     pickedItem.name,
        unit:     pickedItem.unit,
        price:    pickedItem.price,
        quantity: qty,
        image:    pickedItem.image ?? null,
      });
      setPickModal(false);
    } catch {
      Alert.alert('Erro', 'Não foi possível adicionar o material.');
    } finally {
      setLoading(false);
    }
  };

  // ─── Editar quantidade ────────────────────────────────────────────────────

  const handleEdit = (material) => {
    setMenuMaterial(null);
    setEditQty(String(material.quantity ?? ''));
    setEditModal(material);
  };

  const confirmEdit = async () => {
    const qty = parseFloat(editQty.replace(',', '.'));
    if (isNaN(qty) || qty <= 0) {
      Alert.alert('Quantidade inválida', 'Insira uma quantidade válida.');
      return;
    }
    setLoading(true);
    try {
      await updateMaterialInObra(obraId, editModal.id, { quantity: qty });
      setEditModal(null);
    } catch {
      Alert.alert('Erro', 'Não foi possível salvar as alterações.');
    } finally {
      setLoading(false);
    }
  };

  // ─── Partilhar ────────────────────────────────────────────────────────────

  const handleShare = async (material) => {
    setMenuMaterial(null);
    try {
      const lines = [
        `📦 ${material.name}`,
        `📏 Quantidade: ${material.quantity} ${material.unit}`,
        `💰 Preço unitário: ${formatEur(material.price)}`,
        `💵 Total: ${formatEur((material.price ?? 0) * (material.quantity ?? 0))}`,
      ];
      await Share.share({ message: lines.join('\n') });
    } catch {
      Alert.alert('Erro', 'Não foi possível partilhar o material.');
    }
  };

  // ─── Apagar ───────────────────────────────────────────────────────────────

  const handleDelete = (material) => {
    setMenuMaterial(null);
    Alert.alert(
      'Apagar Material',
      `Deseja remover "${material.name}" desta obra?\nEsta ação não pode ser desfeita.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Apagar',
          style: 'destructive',
          onPress: () => removeMaterialFromObra(obraId, material.id),
        },
      ]
    );
  };

  // ─── Render ───────────────────────────────────────────────────────────────

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['bottom']}>
      <FlatList
        data={obraMaterials}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[styles.list, obraMaterials.length === 0 && { flex: 1 }]}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Ionicons name="cube-outline" size={52} color={colors.border} />
            <Text style={styles.emptyTxt}>Nenhum material nesta obra</Text>
            <Text style={styles.emptyHint}>Toque em + para adicionar</Text>
          </View>
        }
        renderItem={({ item }) => {
          const total = (item.price ?? 0) * (item.quantity ?? 0);
          return (
            <View style={styles.card}>
              {/* Informação — lado esquerdo */}
              <View style={styles.info}>
                <Text style={styles.name}>{item.name}</Text>
                <View style={styles.metaRow}>
                  <View style={styles.pill}>
                    <Text style={styles.pillTxt}>{item.unit}</Text>
                  </View>
                  <Text style={styles.unitPrice}>{formatEur(item.price)}/un</Text>
                </View>
                <View style={styles.qtyRow}>
                  <Text style={styles.qtyLabel}>Qtd: </Text>
                  <Text style={styles.qty}>{item.quantity}</Text>
                  <Text style={styles.separator}> · </Text>
                  <Text style={styles.total}>Total: {formatEur(total)}</Text>
                </View>
              </View>

              {/* Imagem ou ícone — lado direito */}
              {item.image ? (
                <Image
                  source={{ uri: item.image }}
                  style={styles.materialImg}
                  resizeMode="cover"
                />
              ) : (
                <View style={styles.iconWrap}>
                  <Ionicons name="cube-outline" size={28} color="#888" />
                </View>
              )}

              {/* Botão ⋮ */}
              <TouchableOpacity
                style={styles.menuBtn}
                onPress={() => setMenuMaterial(item)}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Ionicons name="ellipsis-vertical" size={20} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
          );
        }}
      />

      {/* FAB */}
      <TouchableOpacity style={styles.fab} onPress={openPick}>
        <Ionicons name="add" size={34} color={colors.text} />
      </TouchableOpacity>

      {/* ─── Modal: escolher material do catálogo ─────────────────────────── */}
      <Modal visible={pickModal} animationType="slide" presentationStyle="pageSheet">
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
          <View style={styles.modalHead}>
            <Text style={styles.modalTitle}>
              {pickedItem ? pickedItem.name : 'Escolher Material'}
            </Text>
            <TouchableOpacity
              onPress={() => pickedItem ? setPickedItem(null) : setPickModal(false)}
            >
              <Ionicons
                name={pickedItem ? 'arrow-back' : 'close'}
                size={24}
                color={colors.textSecondary}
              />
            </TouchableOpacity>
          </View>

          {/* Passo 1 — lista do catálogo */}
          {!pickedItem && (
            catalog.length === 0 ? (
              <View style={styles.catalogEmpty}>
                <Ionicons name="cube-outline" size={52} color={colors.border} />
                <Text style={styles.emptyTxt}>Catálogo vazio</Text>
                <Text style={[styles.emptyHint, { textAlign: 'center' }]}>
                  Adicione materiais no catálogo global{'\n'}(ícone ⬜ no ecrã principal)
                </Text>
              </View>
            ) : (
              <FlatList
                data={catalog}
                keyExtractor={(item) => item.id}
                contentContainerStyle={{ padding: 16, gap: 10 }}
                renderItem={({ item }) => (
                  <TouchableOpacity
                    style={styles.catalogItem}
                    onPress={() => { setPickedItem(item); setPickedQty('1'); }}
                    activeOpacity={0.75}
                  >
                    <View style={styles.catalogIconWrap}>
                      <Ionicons name="cube-outline" size={22} color={colors.secondary} />
                    </View>
                    <View style={styles.info}>
                      <Text style={styles.name}>{item.name}</Text>
                      <View style={styles.metaRow}>
                        <View style={styles.pill}>
                          <Text style={styles.pillTxt}>{item.unit}</Text>
                        </View>
                        <Text style={styles.unitPrice}>{formatEur(item.price)}</Text>
                      </View>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color={colors.border} />
                  </TouchableOpacity>
                )}
              />
            )
          )}

          {/* Passo 2 — definir quantidade */}
          {!!pickedItem && (
            <ScrollView style={{ padding: 20 }} keyboardShouldPersistTaps="handled">
              <View style={styles.selectedCard}>
                <View style={styles.catalogIconWrap}>
                  <Ionicons name="cube-outline" size={22} color={colors.secondary} />
                </View>
                <View style={styles.info}>
                  <Text style={styles.name}>{pickedItem.name}</Text>
                  <View style={styles.metaRow}>
                    <View style={styles.pill}>
                      <Text style={styles.pillTxt}>{pickedItem.unit}</Text>
                    </View>
                    <Text style={styles.unitPrice}>{formatEur(pickedItem.price)}/un</Text>
                  </View>
                </View>
              </View>

              <Input
                label={`Quantidade (${pickedItem.unit})`}
                value={pickedQty}
                onChangeText={setPickedQty}
                placeholder="Ex: 10"
                keyboardType="decimal-pad"
                required
                style={{ marginTop: 20 }}
              />
              <Button
                title="Adicionar à Obra"
                onPress={confirmAdd}
                loading={loading}
                icon={<Ionicons name="add-circle-outline" size={20} color="#fff" />}
              />
            </ScrollView>
          )}
        </SafeAreaView>
      </Modal>

      {/* ─── Modal: editar quantidade ─────────────────────────────────────── */}
      <Modal visible={!!editModal} animationType="slide" presentationStyle="pageSheet">
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
          <View style={styles.modalHead}>
            <Text style={styles.modalTitle}>Editar Quantidade</Text>
            <TouchableOpacity onPress={() => setEditModal(null)}>
              <Ionicons name="close" size={24} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>
          <ScrollView style={{ padding: 20 }} keyboardShouldPersistTaps="handled">
            {editModal && (
              <View style={styles.selectedCard}>
                <View style={styles.catalogIconWrap}>
                  <Ionicons name="cube-outline" size={22} color={colors.secondary} />
                </View>
                <View style={styles.info}>
                  <Text style={styles.name}>{editModal.name}</Text>
                  <View style={styles.metaRow}>
                    <View style={styles.pill}>
                      <Text style={styles.pillTxt}>{editModal.unit}</Text>
                    </View>
                    <Text style={styles.unitPrice}>{formatEur(editModal.price)}/un</Text>
                  </View>
                </View>
              </View>
            )}
            <Input
              label={`Nova quantidade${editModal ? ` (${editModal.unit})` : ''}`}
              value={editQty}
              onChangeText={setEditQty}
              placeholder="Ex: 10"
              keyboardType="decimal-pad"
              required
              style={{ marginTop: 20 }}
            />
            <Button
              title="Salvar"
              onPress={confirmEdit}
              loading={loading}
              icon={<Ionicons name="save-outline" size={20} color="#fff" />}
              style={{ marginBottom: 12 }}
            />
            <Button
              title="Cancelar"
              onPress={() => setEditModal(null)}
              variant="outline"
              disabled={loading}
            />
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* ─── Menu ⋮ — bottom sheet ────────────────────────────────────────── */}
      <Modal
        visible={!!menuMaterial}
        transparent
        animationType="fade"
        onRequestClose={() => setMenuMaterial(null)}
      >
        <TouchableOpacity
          style={styles.overlay}
          activeOpacity={1}
          onPress={() => setMenuMaterial(null)}
        >
          <View style={styles.menuSheet}>
            <View style={styles.menuHeader}>
              <View style={styles.menuIconWrapLg}>
                <Ionicons name="cube-outline" size={22} color={colors.secondary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.menuHeaderTxt} numberOfLines={1}>
                  {menuMaterial?.name ?? ''}
                </Text>
                <Text style={styles.menuHeaderSub}>
                  {`Qtd: ${menuMaterial?.quantity} ${menuMaterial?.unit}`}
                  {menuMaterial?.price
                    ? `  ·  Total: ${formatEur((menuMaterial.price ?? 0) * (menuMaterial.quantity ?? 0))}`
                    : ''}
                </Text>
              </View>
            </View>
            <View style={styles.menuDivider} />

            {/* Editar */}
            <TouchableOpacity style={styles.menuItem} onPress={() => handleEdit(menuMaterial)}>
              <View style={[styles.menuIconWrap, { backgroundColor: colors.secondary + '18' }]}>
                <Ionicons name="pencil-outline" size={20} color={colors.secondary} />
              </View>
              <Text style={styles.menuItemTxt}>Editar</Text>
              <Ionicons name="chevron-forward" size={16} color={colors.border} />
            </TouchableOpacity>

            {/* Partilhar */}
            <TouchableOpacity style={styles.menuItem} onPress={() => handleShare(menuMaterial)}>
              <View style={[styles.menuIconWrap, { backgroundColor: colors.primary + '18' }]}>
                <Ionicons name="share-outline" size={20} color={colors.primary} />
              </View>
              <Text style={styles.menuItemTxt}>Partilhar</Text>
              <Ionicons name="chevron-forward" size={16} color={colors.border} />
            </TouchableOpacity>

            {/* Apagar */}
            <TouchableOpacity style={styles.menuItem} onPress={() => handleDelete(menuMaterial)}>
              <View style={[styles.menuIconWrap, { backgroundColor: colors.danger + '18' }]}>
                <Ionicons name="trash-outline" size={20} color={colors.danger} />
              </View>
              <Text style={[styles.menuItemTxt, { color: colors.danger }]}>Apagar</Text>
              <Ionicons name="chevron-forward" size={16} color={colors.border} />
            </TouchableOpacity>

            {/* Cancelar */}
            <TouchableOpacity style={styles.menuCancel} onPress={() => setMenuMaterial(null)}>
              <Text style={styles.menuCancelTxt}>Cancelar</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  list: { padding: 16, paddingBottom: 100 },

  // ── Card da obra ──
  card: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.surface, borderRadius: 12,
    padding: 14, marginBottom: 10, gap: 12,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05, shadowRadius: 3, elevation: 2,
  },
  info: { flex: 1 },
  materialImg: {
    width: 72, height: 72, borderRadius: 12,
  },
  iconWrap: {
    width: 72, height: 72, borderRadius: 12,
    backgroundColor: colors.secondary + '12',
    alignItems: 'center', justifyContent: 'center',
  },
  name: { fontSize: 15, fontWeight: '700', color: colors.text, marginBottom: 5 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  pill: {
    backgroundColor: colors.border, borderRadius: 6,
    paddingHorizontal: 8, paddingVertical: 2,
  },
  pillTxt: { fontSize: 11, fontWeight: '600', color: colors.textSecondary },
  unitPrice: { fontSize: 13, color: colors.success, fontWeight: '600' },
  qtyRow: { flexDirection: 'row', alignItems: 'center' },
  qtyLabel: { fontSize: 12, color: colors.textSecondary },
  qty: { fontSize: 13, fontWeight: '700', color: colors.primary },
  separator: { fontSize: 12, color: colors.border },
  total: { fontSize: 12, color: colors.textSecondary },
  menuBtn: { padding: 6 },

  // ── Vazio ──
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 },
  emptyTxt: { fontSize: 16, fontWeight: '700', color: colors.text },
  emptyHint: { fontSize: 13, color: colors.textSecondary },
  catalogEmpty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 32 },

  // ── FAB ──
  fab: {
    position: 'absolute', bottom: 24, right: 24,
    width: 60, height: 60, borderRadius: 30,
    backgroundColor: colors.accent,
    alignItems: 'center', justifyContent: 'center',
    shadowColor: '#000', shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3, shadowRadius: 8, elevation: 8,
  },

  // ── Modais ──
  modalHead: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    padding: 20, backgroundColor: colors.surface,
    borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  modalTitle: { fontSize: 18, fontWeight: '700', color: colors.text },
  catalogItem: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.surface, borderRadius: 12,
    padding: 14,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05, shadowRadius: 3, elevation: 2,
  },
  catalogIconWrap: {
    width: 44, height: 44, borderRadius: 10,
    backgroundColor: colors.secondary + '18',
    alignItems: 'center', justifyContent: 'center',
    marginRight: 12,
  },
  selectedCard: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.surface, borderRadius: 12,
    padding: 14,
    borderWidth: 1.5, borderColor: colors.secondary,
  },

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
  menuHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  menuIconWrapLg: {
    width: 44, height: 44, borderRadius: 10,
    backgroundColor: colors.secondary + '18',
    alignItems: 'center', justifyContent: 'center',
  },
  menuHeaderTxt: { fontSize: 14, fontWeight: '700', color: colors.text },
  menuHeaderSub: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  menuDivider: { height: 1, backgroundColor: colors.border, marginVertical: 8 },
  menuItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, gap: 14 },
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
