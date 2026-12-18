import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  TouchableOpacity,
  Alert,
  Image,
  Linking,
  TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useMaterials } from '../../context/MaterialContext';
import { useAuth } from '../../context/AuthContext';
import { colors } from '../../styles/globalStyles';
import { formatDate } from '../../utils/helpers';
import { openPdfExternally } from '../../utils/openPdfExternally';
import { formatNumber, getUnitShortLabel, parseNumericInput } from '../../utils/materials';
import { getMyCompany, getBranchTerms } from '../../services/companyService';
import { describeConsumptionProfile } from '../../utils/materialConsumption';

const normalizeLinkUrl = (value) => {
  const trimmed = (value ?? '').trim();
  if (!trimmed) return '';

  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }

  return `https://${trimmed}`;
};

const normalizeSearchText = (value) =>
  String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

const compareMaterialNames = (a, b) =>
  String(a?.name ?? '').localeCompare(String(b?.name ?? ''), 'pt-PT', {
    numeric: true,
    sensitivity: 'base',
  });

export default function MaterialsListScreen({ navigation }) {
  const { materials, deleteMaterial } = useMaterials();
  const { user, company } = useAuth();
  const terms = getBranchTerms(company);
  const isWorkshop = terms.isWorkshop;
  // Admin global (legado) ou owner/admin da propria empresa podem gerenciar
  // o catalogo de materiais da empresa.
  const [isCompanyManager, setIsCompanyManager] = useState(false);
  useEffect(() => {
    let cancelled = false;
    if (user?.id) {
      getMyCompany(user.id).then(({ data }) => {
        if (!cancelled) {
          setIsCompanyManager(
            data?.company_role === 'owner' || data?.company_role === 'admin'
          );
        }
      });
    }
    return () => { cancelled = true; };
  }, [user?.id]);
  const isAdmin = user?.role === 'admin' || isCompanyManager;
  const [search, setSearch] = useState('');

  const visibleMaterials = useMemo(() => {
    const query = normalizeSearchText(search);
    return [...(materials ?? [])]
      .sort(compareMaterialNames)
      .filter((material) => {
        if (!query) return true;
        return normalizeSearchText(material?.name).includes(query);
      });
  }, [materials, search]);

  const confirmDelete = (material) => {
    Alert.alert(
      `Apagar ${terms.material}`,
      `Deseja apagar "${material.name}"?\nEsta acao nao pode ser desfeita.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Apagar',
          style: 'destructive',
          onPress: () => deleteMaterial(material.id),
        },
      ]
    );
  };

  const openUri = async (uri, failureMessage) => {
    try {
      await Linking.openURL(uri);
    } catch {
      Alert.alert('Erro', failureMessage);
    }
  };

  const handleOpenPdf = async (uri) => {
    if (!uri) {
      Alert.alert('Aviso', 'O PDF da ficha tecnica nao esta disponivel.');
      return;
    }

    try {
      await openPdfExternally(uri);
    } catch {
      Alert.alert('Erro', 'Nao foi possivel abrir o PDF da ficha tecnica.');
    }
  };

  const handleOpenLink = async (value) => {
    if (!value?.trim()) {
      Alert.alert('Aviso', 'O link da ficha tecnica nao esta disponivel.');
      return;
    }

    await openUri(
      normalizeLinkUrl(value),
      'Nao foi possivel abrir o link da ficha tecnica.'
    );
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['bottom']}>
      <View style={styles.fixedSearchBar}>
        <View style={styles.searchWrap}>
          <Ionicons name="search-outline" size={18} color={colors.textSecondary} />
          <TextInput
            style={styles.searchInput}
            value={search}
            onChangeText={setSearch}
            placeholder={isWorkshop ? 'Buscar peça por nome' : 'Buscar material por nome'}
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
      </View>

      <FlatList
        data={visibleMaterials}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[styles.list, visibleMaterials.length === 0 && { flex: 1 }]}
        ListEmptyComponent={(
          <View style={styles.empty}>
            <Ionicons name="cube-outline" size={56} color={colors.border} />
            <Text style={styles.emptyTitle}>
              {(materials ?? []).length === 0
                ? isWorkshop ? 'Nenhuma peça cadastrada ainda' : 'Nenhum material ainda'
                : isWorkshop ? 'Nenhuma peça encontrada' : 'Nenhum material encontrado'}
            </Text>
            <Text style={styles.emptyHint}>
              {(materials ?? []).length === 0
                ? isWorkshop
                  ? 'O Catálogo de Peças começa vazio. Toque em + para cadastrar a primeira peça.'
                  : 'Toque em + para adicionar o primeiro'
                : 'Tente outro nome na busca'}
            </Text>
          </View>
        )}
        renderItem={({ item }) => {
          const hasPdf = Boolean(item.technicalSheetFile?.uri);
          const hasLink = Boolean(item.technicalSheetLink?.trim());
          const canManageItem = isAdmin && !item.readOnly;

          return (
            <View style={styles.card}>
              {item.image && /^(https?:|file:|content:)/i.test(item.image) ? (
                <Image source={{ uri: item.image }} style={styles.preview} resizeMode="cover" />
              ) : (
                <View style={styles.iconWrap}>
                  <Ionicons name="cube-outline" size={24} color={colors.secondary} />
                </View>
              )}

              <View style={styles.info}>
                <Text style={styles.name}>{item.name}</Text>
                <Text style={styles.helper}>
                  {item.description || (isWorkshop ? 'Peça do catálogo da sua empresa.' : 'Configuracao comercial definida dentro de cada obra.')}
                </Text>
                {!isWorkshop && item.consumptionProfile ? (
                  <Text style={styles.consumptionLine}>
                    {describeConsumptionProfile(item)}
                  </Text>
                ) : !isWorkshop && parseNumericInput(item.consumptionPerSquareMeter) > 0 ? (
                  <Text style={styles.consumptionLine}>
                    {`Consumo padrao: ${formatNumber(item.consumptionPerSquareMeter)} ${getUnitShortLabel(item.consumptionUnit)}/m2`}
                  </Text>
                ) : null}

                <View style={styles.sheetBlock}>
                  <Text style={styles.sheetTitle}>Ficha técnica</Text>

                  {!hasPdf && item.source === 'globalnavy' ? (
                    <Text style={styles.sheetEmpty}>
                      Sem ficha técnica em PDF no site da Globalnavy.
                    </Text>
                  ) : null}

                  {hasPdf || hasLink ? (
                    <View style={styles.sheetActions}>
                      {hasPdf ? (
                        <TouchableOpacity
                          style={styles.sheetButton}
                          onPress={() => handleOpenPdf(item.technicalSheetFile.uri)}
                        >
                          <Ionicons name="document-text-outline" size={15} color={colors.secondary} />
                          <Text style={styles.sheetButtonText}>Ficha técnica (PDF)</Text>
                        </TouchableOpacity>
                      ) : null}

                      {hasLink ? (
                        <TouchableOpacity
                          style={styles.sheetButton}
                          onPress={() => handleOpenLink(item.technicalSheetLink)}
                        >
                          <Ionicons name="globe-outline" size={15} color={colors.secondary} />
                          <Text style={styles.sheetButtonText}>
                            {item.source === 'globalnavy' ? 'Página do produto' : 'Abrir Link'}
                          </Text>
                        </TouchableOpacity>
                      ) : null}
                    </View>
                  ) : (
                    <Text style={styles.sheetEmpty}>Ficha técnica não adicionada.</Text>
                  )}
                </View>

                <View style={styles.dateRow}>
                  <Ionicons name="calendar-outline" size={11} color={colors.textSecondary} />
                  <Text style={styles.date}>{formatDate(item.createdAt)}</Text>
                </View>
              </View>

              {canManageItem && (
                <>
                  <TouchableOpacity
                    style={styles.editBtn}
                    onPress={() => navigation.push('CreateMaterial', { materialId: item.id })}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Ionicons name="pencil-outline" size={20} color={colors.primary} />
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.deleteBtn}
                    onPress={() => confirmDelete(item)}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Ionicons name="trash-outline" size={20} color={colors.danger} />
                  </TouchableOpacity>
                </>
              )}

            </View>
          );
        }}
      />

      {isAdmin && (
        <TouchableOpacity
          style={styles.fab}
          onPress={() => navigation.push('CreateMaterial')}
        >
          <Ionicons name="add" size={34} color={colors.text} />
        </TouchableOpacity>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  list: { padding: 16, paddingBottom: 100 },
  fixedSearchBar: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 12,
    backgroundColor: colors.background,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    zIndex: 2,
    elevation: 2,
  },
  searchWrap: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
  },
  searchInput: {
    flex: 1,
    minHeight: 42,
    paddingVertical: 8,
    fontSize: 14,
    color: colors.text,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 14,
    paddingRight: 44,
    marginBottom: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 2,
  },
  iconWrap: {
    width: 46,
    height: 46,
    borderRadius: 10,
    backgroundColor: colors.secondary + '18',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  preview: {
    width: 46,
    height: 46,
    borderRadius: 10,
    marginRight: 12,
  },
  info: { flex: 1 },
  name: { fontSize: 15, fontWeight: '700', color: colors.text, marginBottom: 6 },
  helper: { fontSize: 12, color: colors.textSecondary, marginBottom: 8 },
  consumptionLine: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.secondary,
    marginBottom: 8,
  },
  sheetBlock: { marginBottom: 8 },
  sheetTitle: { fontSize: 12, fontWeight: '700', color: colors.text, marginBottom: 6 },
  sheetActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  sheetButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  sheetButtonText: { fontSize: 12, fontWeight: '600', color: colors.secondary },
  sheetEmpty: { fontSize: 12, color: colors.textSecondary },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  date: { fontSize: 11, color: colors.textSecondary },
  editBtn: { position: 'absolute', top: 8, right: 8, padding: 6 },
  deleteBtn: { position: 'absolute', bottom: 8, right: 8, padding: 6 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 },
  emptyTitle: { fontSize: 16, fontWeight: '700', color: colors.text },
  emptyHint: { fontSize: 13, color: colors.textSecondary },
  fab: {
    position: 'absolute',
    bottom: 24,
    right: 24,
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
});
