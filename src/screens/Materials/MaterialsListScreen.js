import React from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  TouchableOpacity,
  Alert,
  Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useMaterials } from '../../context/MaterialContext';
import { colors } from '../../styles/globalStyles';
import { formatDate } from '../../utils/helpers';

export default function MaterialsListScreen({ navigation }) {
  const { materials, deleteMaterial } = useMaterials();

  const confirmDelete = (material) => {
    Alert.alert(
      'Apagar Material',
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

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['bottom']}>
      <FlatList
        data={materials}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[styles.list, materials.length === 0 && { flex: 1 }]}
        ListEmptyComponent={(
          <View style={styles.empty}>
            <Ionicons name="cube-outline" size={56} color={colors.border} />
            <Text style={styles.emptyTitle}>Nenhum material ainda</Text>
            <Text style={styles.emptyHint}>Toque em + para adicionar o primeiro</Text>
          </View>
        )}
        renderItem={({ item }) => (
          <View style={styles.card}>
            {item.image ? (
              <Image source={{ uri: item.image }} style={styles.preview} resizeMode="cover" />
            ) : (
              <View style={styles.iconWrap}>
                <Ionicons name="cube-outline" size={24} color={colors.secondary} />
              </View>
            )}

            <View style={styles.info}>
              <Text style={styles.name}>{item.name}</Text>
              <Text style={styles.helper}>
                Configuracao comercial definida dentro de cada obra.
              </Text>

              <View style={styles.dateRow}>
                <Ionicons name="calendar-outline" size={11} color={colors.textSecondary} />
                <Text style={styles.date}>{formatDate(item.createdAt)}</Text>
              </View>
            </View>

            <TouchableOpacity
              style={styles.editBtn}
              onPress={() => navigation.navigate('CreateMaterial', { materialId: item.id })}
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
          </View>
        )}
      />

      <TouchableOpacity
        style={styles.fab}
        onPress={() => navigation.navigate('CreateMaterial')}
      >
        <Ionicons name="add" size={34} color={colors.text} />
      </TouchableOpacity>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  list: { padding: 16, paddingBottom: 100 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 14,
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
  helper: { fontSize: 12, color: colors.textSecondary, marginBottom: 6 },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  date: { fontSize: 11, color: colors.textSecondary },
  editBtn: { padding: 6, marginRight: 2 },
  deleteBtn: { padding: 6 },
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
