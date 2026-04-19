import React, { useState } from 'react';
import {
  View, Text, FlatList, StyleSheet, TouchableOpacity,
  Modal, Alert, Share,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useObras } from '../context/ObraContext';
import { colors } from '../styles/globalStyles';
import { formatDate } from '../utils/helpers';

export default function AtividadesScreen({ route, navigation }) {
  const { obraId } = route.params;
  const { getObra, removeActivityFromObra } = useObras();
  const [menuActivity, setMenuActivity] = useState(null);

  const obra = getObra(obraId);
  const activities = [...(obra?.activities ?? [])].reverse();

  const handleEdit = (activity) => {
    setMenuActivity(null);
    navigation.navigate('CreateActivity', { obraId, activity });
  };

  const handleShare = async (activity) => {
    setMenuActivity(null);
    try {
      const lines = [];

      if (activity.title) lines.push(`📋 ${activity.title}`);
      if (activity.description) lines.push(`📝 ${activity.description}`);
      if (activity.notes || activity.observations) {
        lines.push(`💬 ${activity.notes || activity.observations}`);
      }
      if (activity.entryTime) lines.push(`🕒 Entrada: ${activity.entryTime}`);
      if (activity.exitTime) lines.push(`🕒 Saída: ${activity.exitTime}`);
      lines.push(`📅 ${formatDate(activity.date)}`);

      await Share.share({ message: lines.join('\n') });
    } catch {
      Alert.alert('Erro', 'Não foi possível partilhar a atividade.');
    }
  };

  const handleDelete = (activity) => {
    setMenuActivity(null);
    Alert.alert(
      'Apagar Atividade',
      'Tem certeza que deseja apagar esta atividade?\nEsta ação não pode ser desfeita.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Apagar',
          style: 'destructive',
          onPress: () => removeActivityFromObra(obraId, activity.id),
        },
      ]
    );
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['bottom']}>
      <FlatList
        data={activities}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[styles.list, activities.length === 0 && { flex: 1 }]}
        ListEmptyComponent={(
          <View style={styles.empty}>
            <Ionicons name="flash-outline" size={52} color={colors.border} />
            <Text style={styles.emptyTxt}>Nenhuma atividade registrada</Text>
            <Text style={styles.emptyHint}>Toque no + para adicionar</Text>
          </View>
        )}
        renderItem={({ item, index }) => (
          <View style={styles.row}>
            <View style={styles.timeline}>
              <View style={styles.dot} />
              {index < activities.length - 1 && <View style={styles.line} />}
            </View>

            <View style={styles.actCard}>
              <View style={styles.cardHeader}>
                <View style={styles.actDateRow}>
                  <Ionicons name="calendar-outline" size={11} color={colors.textSecondary} />
                  <Text style={styles.actDate}>{formatDate(item.date)}</Text>
                </View>
                <TouchableOpacity
                  onPress={() => setMenuActivity(item)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Ionicons name="ellipsis-vertical" size={18} color={colors.textSecondary} />
                </TouchableOpacity>
              </View>

              {item.title ? (
                <Text style={styles.actTitle}>{item.title}</Text>
              ) : null}

              <Text style={styles.actDesc}>{item.description}</Text>

              {(item.notes || item.observations) ? (
                <View style={styles.actNotesRow}>
                  <Ionicons name="chatbubble-outline" size={12} color={colors.textSecondary} />
                  <Text style={styles.actNotes}>
                    {item.notes || item.observations}
                  </Text>
                </View>
              ) : null}

              <View style={styles.actTimeRow}>
                <Ionicons name="time-outline" size={12} color={colors.textSecondary} />
                <Text style={styles.actTimeText}>
                  {(item.entryTime || item.exitTime)
                    ? `${item.entryTime ? `Entrada: ${item.entryTime}` : ''}${item.entryTime && item.exitTime ? '   ·   ' : ''}${item.exitTime ? `Saída: ${item.exitTime}` : ''}`
                    : 'Horários não adicionados'}
                </Text>
              </View>
            </View>
          </View>
        )}
      />

      <TouchableOpacity
        style={styles.fab}
        onPress={() => navigation.navigate('CreateActivity', { obraId })}
      >
        <Ionicons name="add" size={34} color={colors.text} />
      </TouchableOpacity>

      <Modal
        visible={!!menuActivity}
        transparent
        animationType="fade"
        onRequestClose={() => setMenuActivity(null)}
      >
        <TouchableOpacity
          style={styles.overlay}
          activeOpacity={1}
          onPress={() => setMenuActivity(null)}
        >
          <View style={styles.menuSheet}>
            <Text style={styles.menuTitle} numberOfLines={1}>
              {menuActivity?.title || menuActivity?.description || 'Atividade'}
            </Text>
            <View style={styles.menuDivider} />

            <TouchableOpacity
              style={styles.menuItem}
              onPress={() => handleEdit(menuActivity)}
            >
              <View style={[styles.menuIconWrap, { backgroundColor: colors.secondary + '18' }]}>
                <Ionicons name="pencil-outline" size={20} color={colors.secondary} />
              </View>
              <Text style={styles.menuItemTxt}>Editar</Text>
              <Ionicons name="chevron-forward" size={16} color={colors.border} />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.menuItem}
              onPress={() => handleShare(menuActivity)}
            >
              <View style={[styles.menuIconWrap, { backgroundColor: colors.primary + '18' }]}>
                <Ionicons name="share-outline" size={20} color={colors.primary} />
              </View>
              <Text style={styles.menuItemTxt}>Partilhar</Text>
              <Ionicons name="chevron-forward" size={16} color={colors.border} />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.menuItem}
              onPress={() => handleDelete(menuActivity)}
            >
              <View style={[styles.menuIconWrap, { backgroundColor: colors.danger + '18' }]}>
                <Ionicons name="trash-outline" size={20} color={colors.danger} />
              </View>
              <Text style={[styles.menuItemTxt, { color: colors.danger }]}>Apagar</Text>
              <Ionicons name="chevron-forward" size={16} color={colors.border} />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.menuCancel}
              onPress={() => setMenuActivity(null)}
            >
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
  row: { flexDirection: 'row', marginBottom: 12 },
  timeline: { alignItems: 'center', width: 24, paddingTop: 4 },
  dot: { width: 13, height: 13, borderRadius: 7, backgroundColor: colors.secondary, zIndex: 1 },
  line: { width: 2, flex: 1, backgroundColor: colors.border, marginTop: 2 },
  actCard: {
    flex: 1,
    marginLeft: 12,
    backgroundColor: colors.surface,
    borderRadius: 10,
    padding: 14,
    gap: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 2,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  actDateRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  actDate: { fontSize: 11, color: colors.textSecondary },
  actTitle: { fontSize: 14, fontWeight: '700', color: colors.primary },
  actDesc: { fontSize: 15, fontWeight: '600', color: colors.text, lineHeight: 21 },
  actNotesRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 5 },
  actNotes: { fontSize: 13, color: colors.textSecondary, fontStyle: 'italic', flex: 1 },
  actTimeRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 },
  actTimeText: { fontSize: 12, color: colors.textSecondary, flex: 1 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 },
  emptyTxt: { fontSize: 16, fontWeight: '600', color: colors.text },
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
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  menuSheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingBottom: 32,
    paddingTop: 8,
    paddingHorizontal: 16,
  },
  menuTitle: {
    fontSize: 13,
    color: colors.textSecondary,
    textAlign: 'center',
    paddingVertical: 10,
  },
  menuDivider: { height: 1, backgroundColor: colors.border, marginBottom: 8 },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    gap: 14,
  },
  menuIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuItemTxt: { flex: 1, fontSize: 16, fontWeight: '500', color: colors.text },
  menuCancel: {
    marginTop: 8,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: colors.background,
    alignItems: 'center',
  },
  menuCancelTxt: { fontSize: 16, fontWeight: '600', color: colors.textSecondary },
});
