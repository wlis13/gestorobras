import React, { useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  Image,
  Linking,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { colors } from '../styles/globalStyles';
import {
  getGlobalnavyProducts,
  GLOBALNAVY_DATA_META,
  normalizeGlobalnavySearchText,
} from '../data/globalnavyProducts';
import { openPdfExternally } from '../utils/openPdfExternally';

const QUICK_FILTERS = [
  { id: 'all', label: 'Todos', icon: 'apps-outline' },
  { id: 'technical', label: 'Ficha', icon: 'document-text-outline' },
  { id: 'price', label: 'Preço', icon: 'pricetag-outline' },
  { id: 'mining', label: 'Minas', icon: 'hammer-outline' },
];

const normalizeUrl = (value) => {
  const text = String(value ?? '').trim();
  if (!text) return '';
  return /^https?:\/\//i.test(text) ? text : `https://${text}`;
};

const openExternalUrl = async (url, errorMessage) => {
  const normalized = normalizeUrl(url);
  if (!normalized) {
    Alert.alert('Indisponível', errorMessage);
    return;
  }

  try {
    await Linking.openURL(normalized);
  } catch {
    Alert.alert('Erro', errorMessage);
  }
};

const DetailPill = ({ icon, label, value }) => {
  if (!value) return null;
  return (
    <View style={styles.detailPill}>
      <Ionicons name={icon} size={14} color={colors.secondary} />
      <Text style={styles.detailPillLabel}>{label}</Text>
      <Text style={styles.detailPillValue}>{value}</Text>
    </View>
  );
};

const SectionTitle = ({ icon, children }) => (
  <View style={styles.sectionTitleRow}>
    <Ionicons name={icon} size={16} color={colors.primary} />
    <Text style={styles.sectionTitle}>{children}</Text>
  </View>
);

export default function ProdutosGlobalnavyScreen() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const [search, setSearch] = useState('');
  const [quickFilter, setQuickFilter] = useState('all');
  const [category, setCategory] = useState('Todas');
  const [selectedProduct, setSelectedProduct] = useState(null);

  const products = useMemo(() => getGlobalnavyProducts(), []);

  const categories = useMemo(() => {
    const names = new Set(products.map((product) => product.category).filter(Boolean));
    return ['Todas', ...Array.from(names).sort((a, b) => a.localeCompare(b, 'pt-PT'))];
  }, [products]);

  const filteredProducts = useMemo(() => {
    const query = normalizeGlobalnavySearchText(search);

    return products.filter((product) => {
      if (category !== 'Todas' && product.category !== category) return false;

      if (quickFilter === 'technical' && !product.technicalSheetUrl) return false;
      if (quickFilter === 'price' && product.priceRows.length === 0) return false;
      if (quickFilter === 'mining' && !product.isMiningRecommended) return false;

      if (!query) return true;
      return product.searchText.includes(query);
    });
  }, [category, products, quickFilter, search]);

  const stats = useMemo(() => ({
    total: products.length,
    visible: filteredProducts.length,
    withTechnicalSheet: products.filter((product) => product.technicalSheetUrl).length,
    withPrice: products.filter((product) => product.priceRows.length > 0).length,
    mining: products.filter((product) => product.isMiningRecommended).length,
  }), [filteredProducts.length, products]);

  const handleOpenTechnicalSheet = async (url) => {
    if (!url) {
      Alert.alert('Indisponível', 'Este produto ainda não tem ficha técnica no catálogo.');
      return;
    }

    try {
      await openPdfExternally(url);
    } catch {
      Alert.alert('Erro', 'Não foi possível abrir a ficha técnica.');
    }
  };

  if (!isAdmin) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['bottom']}>
        <View style={styles.denied}>
          <Ionicons name="lock-closed-outline" size={52} color={colors.border} />
          <Text style={styles.deniedTitle}>Acesso restrito</Text>
          <Text style={styles.deniedText}>
            Produtos Globalnavy está disponível apenas para usuários admin.
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  const renderProduct = ({ item }) => {
    const hasPrice = item.priceRows.length > 0;
    const firstPrice = item.priceRows.find((row) => row.unitPrice);

    return (
      <TouchableOpacity
        style={styles.productCard}
        activeOpacity={0.82}
        onPress={() => setSelectedProduct(item)}
      >
        {item.image ? (
          <Image source={{ uri: item.image }} style={styles.productImage} resizeMode="cover" />
        ) : (
          <View style={styles.productFallback}>
            <Ionicons name="cube-outline" size={24} color={colors.secondary} />
          </View>
        )}

        <View style={styles.productBody}>
          <View style={styles.productTitleRow}>
            <Text style={styles.productCode}>{item.code}</Text>
            {item.isMiningRecommended ? (
              <View style={styles.miningBadge}>
                <Ionicons name="hammer-outline" size={11} color="#7A4C00" />
                <Text style={styles.miningBadgeText}>Minas</Text>
              </View>
            ) : null}
          </View>

          <Text style={styles.productName} numberOfLines={2}>{item.name}</Text>
          <Text style={styles.productDescription} numberOfLines={3}>
            {item.description || item.tableDescription || 'Informação técnica a confirmar na ficha do produto.'}
          </Text>

          <View style={styles.metaRow}>
            <View style={styles.metaChip}>
              <Ionicons name="layers-outline" size={12} color={colors.textSecondary} />
              <Text style={styles.metaChipText} numberOfLines={1}>{item.family}</Text>
            </View>
            {item.solidContent ? (
              <View style={styles.metaChip}>
                <Ionicons name="water-outline" size={12} color={colors.textSecondary} />
                <Text style={styles.metaChipText}>{item.solidContent}</Text>
              </View>
            ) : null}
            {hasPrice ? (
              <View style={styles.priceChip}>
                <Text style={styles.priceChipText}>{firstPrice?.unitPrice ?? 'PVP'}</Text>
              </View>
            ) : null}
          </View>
        </View>

        <Ionicons name="chevron-forward-outline" size={18} color={colors.textSecondary} />
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <View style={styles.headerBand}>
        <View style={styles.searchWrap}>
          <Ionicons name="search-outline" size={18} color={colors.textSecondary} />
          <TextInput
            style={styles.searchInput}
            value={search}
            onChangeText={setSearch}
            placeholder="Buscar por código, nome, uso, família ou descrição"
            placeholderTextColor={colors.textSecondary}
            autoCapitalize="none"
            autoCorrect={false}
          />
          {search ? (
            <TouchableOpacity onPress={() => setSearch('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Ionicons name="close-circle" size={18} color={colors.textSecondary} />
            </TouchableOpacity>
          ) : null}
        </View>

        <View style={styles.statsRow}>
          <View style={styles.statItem}>
            <Text style={styles.statValue}>{stats.visible}</Text>
            <Text style={styles.statLabel}>visíveis</Text>
          </View>
          <View style={styles.statItem}>
            <Text style={styles.statValue}>{stats.withTechnicalSheet}</Text>
            <Text style={styles.statLabel}>fichas</Text>
          </View>
          <View style={styles.statItem}>
            <Text style={styles.statValue}>{stats.withPrice}</Text>
            <Text style={styles.statLabel}>preços</Text>
          </View>
          <View style={styles.statItem}>
            <Text style={styles.statValue}>{stats.mining}</Text>
            <Text style={styles.statLabel}>minas</Text>
          </View>
        </View>
      </View>

      <View style={styles.filterBand}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.quickFilterRow}>
          {QUICK_FILTERS.map((filter) => {
            const active = quickFilter === filter.id;
            return (
              <TouchableOpacity
                key={filter.id}
                style={[styles.quickFilter, active && styles.quickFilterActive]}
                onPress={() => setQuickFilter(filter.id)}
              >
                <Ionicons name={filter.icon} size={15} color={active ? '#FFFFFF' : colors.secondary} />
                <Text style={[styles.quickFilterText, active && styles.quickFilterTextActive]}>
                  {filter.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoryRow}>
          {categories.map((item) => {
            const active = category === item;
            return (
              <TouchableOpacity
                key={item}
                style={[styles.categoryChip, active && styles.categoryChipActive]}
                onPress={() => setCategory(item)}
              >
                <Text style={[styles.categoryText, active && styles.categoryTextActive]} numberOfLines={1}>
                  {item}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      <FlatList
        data={filteredProducts}
        keyExtractor={(item) => item.code}
        renderItem={renderProduct}
        contentContainerStyle={[styles.list, filteredProducts.length === 0 && styles.listEmpty]}
        ListEmptyComponent={(
          <View style={styles.empty}>
            <Ionicons name="search-outline" size={52} color={colors.border} />
            <Text style={styles.emptyTitle}>Nenhum produto encontrado</Text>
            <Text style={styles.emptyText}>Ajuste a busca ou remova algum filtro.</Text>
          </View>
        )}
      />

      <Modal
        visible={Boolean(selectedProduct)}
        animationType="slide"
        transparent
        onRequestClose={() => setSelectedProduct(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHandle} />

            {selectedProduct ? (
              <>
                <View style={styles.modalHeader}>
                  <View style={styles.modalTitleBlock}>
                    <Text style={styles.modalCode}>{selectedProduct.code}</Text>
                    <Text style={styles.modalTitle}>{selectedProduct.name}</Text>
                  </View>
                  <TouchableOpacity
                    style={styles.closeButton}
                    onPress={() => setSelectedProduct(null)}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Ionicons name="close" size={22} color={colors.text} />
                  </TouchableOpacity>
                </View>

                <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.modalContent}>
                  <View style={styles.detailTopRow}>
                    {selectedProduct.image ? (
                      <Image source={{ uri: selectedProduct.image }} style={styles.detailImage} resizeMode="cover" />
                    ) : (
                      <View style={styles.detailImageFallback}>
                        <Ionicons name="cube-outline" size={34} color={colors.secondary} />
                      </View>
                    )}
                    <View style={styles.detailPillsWrap}>
                      <DetailPill icon="layers-outline" label="Família" value={selectedProduct.family} />
                      <DetailPill icon="barcode-outline" label="Série" value={selectedProduct.series} />
                      <DetailPill icon="water-outline" label="Sólidos" value={selectedProduct.solidContent} />
                      <DetailPill icon="beaker-outline" label="Un." value={selectedProduct.unit} />
                    </View>
                  </View>

                  <SectionTitle icon="information-circle-outline">Resumo</SectionTitle>
                  <Text style={styles.detailText}>
                    {selectedProduct.description || 'Descrição oficial não disponível no catálogo.'}
                  </Text>

                  {selectedProduct.tableDescription ? (
                    <>
                      <SectionTitle icon="list-outline">Tabela PVP 2026</SectionTitle>
                      <Text style={styles.detailText}>{selectedProduct.tableDescription}</Text>
                      <Text style={styles.sourceLine}>
                        {`Fonte: ${GLOBALNAVY_DATA_META.pricePdf}, pág. ${selectedProduct.pricePage || '-'}. IVA não incluído.`}
                      </Text>
                    </>
                  ) : null}

                  {selectedProduct.priceRows.length > 0 ? (
                    <View style={styles.priceTable}>
                      <View style={styles.priceTableHeader}>
                        <Text style={[styles.priceCell, styles.priceHeaderCell]}>Emb.</Text>
                        <Text style={[styles.priceCell, styles.priceHeaderCell]}>Preço un.</Text>
                        <Text style={[styles.priceCell, styles.priceHeaderCell]}>Total</Text>
                      </View>
                      {selectedProduct.priceRows.map((row, index) => (
                        <View key={`${row.package}-${index}`} style={styles.priceTableRow}>
                          <Text style={styles.priceCell}>{row.package}</Text>
                          <Text style={styles.priceCell}>{row.unitPrice || '-'}</Text>
                          <Text style={styles.priceCell}>{row.totalPrice || '-'}</Text>
                        </View>
                      ))}
                    </View>
                  ) : null}

                  {selectedProduct.miningReferences.length > 0 ? (
                    <>
                      <SectionTitle icon="hammer-outline">Uso em mineradoras</SectionTitle>
                      {selectedProduct.miningReferences.map((reference, index) => (
                        <View key={`${reference.page}-${index}`} style={styles.referenceRow}>
                          <Text style={styles.referencePage}>{`p.${reference.page}`}</Text>
                          <Text style={styles.referenceText}>{reference.application}</Text>
                        </View>
                      ))}
                      <Text style={styles.sourceLine}>
                        {`Fonte: ${GLOBALNAVY_DATA_META.miningPdf}.`}
                      </Text>
                    </>
                  ) : null}

                  <View style={styles.actionRow}>
                    <TouchableOpacity
                      style={[styles.actionButton, !selectedProduct.technicalSheetUrl && styles.actionButtonDisabled]}
                      onPress={() => handleOpenTechnicalSheet(selectedProduct.technicalSheetUrl)}
                    >
                      <Ionicons name="document-text-outline" size={17} color="#FFFFFF" />
                      <Text style={styles.actionButtonText}>Ficha técnica</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.secondaryActionButton}
                      onPress={() => openExternalUrl(selectedProduct.productUrl, 'Não foi possível abrir a página do produto.')}
                    >
                      <Ionicons name="globe-outline" size={17} color={colors.secondary} />
                      <Text style={styles.secondaryActionText}>Produto</Text>
                    </TouchableOpacity>
                  </View>
                </ScrollView>
              </>
            ) : null}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  headerBand: {
    backgroundColor: colors.primary,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 12,
  },
  searchWrap: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    paddingHorizontal: 12,
  },
  searchInput: {
    flex: 1,
    minHeight: 42,
    paddingVertical: 8,
    fontSize: 14,
    color: colors.text,
  },
  statsRow: {
    flexDirection: 'row',
    marginTop: 12,
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
    borderRightWidth: StyleSheet.hairlineWidth,
    borderRightColor: 'rgba(255,255,255,0.24)',
  },
  statValue: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '800',
  },
  statLabel: {
    color: 'rgba(255,255,255,0.72)',
    fontSize: 11,
    marginTop: 2,
  },
  filterBand: {
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  quickFilterRow: {
    paddingHorizontal: 12,
    paddingTop: 10,
    gap: 8,
  },
  quickFilter: {
    minHeight: 34,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    paddingHorizontal: 11,
    backgroundColor: colors.background,
  },
  quickFilterActive: {
    backgroundColor: colors.secondary,
    borderColor: colors.secondary,
  },
  quickFilterText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.secondary,
  },
  quickFilterTextActive: {
    color: '#FFFFFF',
  },
  categoryRow: {
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 10,
    gap: 8,
  },
  categoryChip: {
    maxWidth: 220,
    minHeight: 32,
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    paddingHorizontal: 10,
    backgroundColor: colors.surface,
  },
  categoryChipActive: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  categoryText: {
    fontSize: 12,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  categoryTextActive: {
    color: colors.text,
  },
  list: {
    padding: 12,
    paddingBottom: 28,
  },
  listEmpty: {
    flex: 1,
  },
  productCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    padding: 12,
    marginBottom: 10,
  },
  productImage: {
    width: 62,
    height: 62,
    borderRadius: 8,
    backgroundColor: colors.background,
  },
  productFallback: {
    width: 62,
    height: 62,
    borderRadius: 8,
    backgroundColor: colors.secondary + '14',
    alignItems: 'center',
    justifyContent: 'center',
  },
  productBody: {
    flex: 1,
    minWidth: 0,
  },
  productTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 3,
  },
  productCode: {
    fontSize: 12,
    color: colors.secondary,
    fontWeight: '800',
  },
  miningBadge: {
    minHeight: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    borderRadius: 8,
    backgroundColor: colors.accent + '30',
  },
  miningBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#7A4C00',
  },
  productName: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.text,
    marginBottom: 4,
  },
  productDescription: {
    fontSize: 12,
    lineHeight: 17,
    color: colors.textSecondary,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 9,
  },
  metaChip: {
    minHeight: 24,
    maxWidth: 150,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 8,
    backgroundColor: colors.background,
    paddingHorizontal: 8,
  },
  metaChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  priceChip: {
    minHeight: 24,
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: colors.success + '18',
    paddingHorizontal: 8,
  },
  priceChipText: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.success,
  },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 30,
    gap: 8,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.text,
  },
  emptyText: {
    fontSize: 13,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  denied: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 36,
    gap: 10,
  },
  deniedTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.text,
  },
  deniedText: {
    fontSize: 14,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.42)',
  },
  modalSheet: {
    maxHeight: '90%',
    backgroundColor: colors.surface,
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
    paddingTop: 8,
  },
  modalHandle: {
    alignSelf: 'center',
    width: 44,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    marginBottom: 10,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  modalTitleBlock: {
    flex: 1,
    paddingRight: 12,
  },
  modalCode: {
    fontSize: 12,
    color: colors.secondary,
    fontWeight: '800',
    marginBottom: 2,
  },
  modalTitle: {
    fontSize: 18,
    lineHeight: 23,
    fontWeight: '800',
    color: colors.text,
  },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalContent: {
    padding: 16,
    paddingBottom: 28,
  },
  detailTopRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 16,
  },
  detailImage: {
    width: 96,
    height: 96,
    borderRadius: 8,
    backgroundColor: colors.background,
  },
  detailImageFallback: {
    width: 96,
    height: 96,
    borderRadius: 8,
    backgroundColor: colors.secondary + '14',
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailPillsWrap: {
    flex: 1,
    gap: 7,
  },
  detailPill: {
    minHeight: 30,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.background,
    borderRadius: 8,
    paddingHorizontal: 9,
  },
  detailPillLabel: {
    fontSize: 11,
    color: colors.textSecondary,
    fontWeight: '700',
  },
  detailPillValue: {
    flex: 1,
    textAlign: 'right',
    fontSize: 12,
    color: colors.text,
    fontWeight: '800',
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginTop: 12,
    marginBottom: 7,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.text,
  },
  detailText: {
    fontSize: 13,
    lineHeight: 19,
    color: colors.textSecondary,
  },
  sourceLine: {
    fontSize: 11,
    lineHeight: 16,
    color: colors.textSecondary,
    marginTop: 6,
  },
  priceTable: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    overflow: 'hidden',
    marginTop: 10,
  },
  priceTableHeader: {
    flexDirection: 'row',
    backgroundColor: colors.primary,
  },
  priceTableRow: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  priceCell: {
    flex: 1,
    paddingHorizontal: 10,
    paddingVertical: 9,
    fontSize: 12,
    color: colors.text,
    fontWeight: '700',
  },
  priceHeaderCell: {
    color: '#FFFFFF',
  },
  referenceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  referencePage: {
    width: 42,
    fontSize: 12,
    fontWeight: '800',
    color: colors.secondary,
  },
  referenceText: {
    flex: 1,
    fontSize: 13,
    color: colors.textSecondary,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 18,
  },
  actionButton: {
    flex: 1,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    borderRadius: 8,
    backgroundColor: colors.secondary,
  },
  actionButtonDisabled: {
    opacity: 0.55,
  },
  actionButtonText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  secondaryActionButton: {
    flex: 1,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    backgroundColor: colors.surface,
  },
  secondaryActionText: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.secondary,
  },
});
