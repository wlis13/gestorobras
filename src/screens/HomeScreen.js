// src/screens/HomeScreen.js
import React, { useState } from 'react';
import {
  View, Text, FlatList, StyleSheet,
  TouchableOpacity, RefreshControl, Alert, ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useObras } from '../context/ObraContext';
import Card from '../components/Card';
import { colors } from '../styles/globalStyles';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { getBranchTerms } from '../services/companyService';

const FILTERS = ['Todas', 'A iniciar', 'Em andamento', 'Concluída', 'Pausada'];

export default function HomeScreen({ navigation }) {
  const { obras, loading, loadObras, removeObra } = useObras();
  const { colors: themeColors } = useTheme();
  const { company } = useAuth();
  const terms = getBranchTerms(company);
  const [activeFilter, setActiveFilter] = useState('Todas');

  const filtered = obras.filter((o) =>
    activeFilter === 'Todas' ? true : o.status === activeFilter
  );

  const confirmDelete = (obra) => {
    Alert.alert(
      `Excluir ${terms.work}`,
      `Deseja excluir "${obra.name}"?\nEsta ação não pode ser desfeita.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Excluir', style: 'destructive', onPress: () => removeObra(obra.id) },
      ]
    );
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: themeColors.background }} edges={['bottom']}>
      {/* Stats bar */}
      <View style={[styles.statsBar, { backgroundColor: themeColors.primary }]}>
        <View style={styles.stat}>
          <Text style={styles.statNum}>{obras.length}</Text>
          <Text style={styles.statLbl}>Total</Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.stat}>
          <Text style={[styles.statNum, { color: '#90A4AE' }]}>
            {obras.filter((o) => o.status === 'A iniciar').length}
          </Text>
          <Text style={styles.statLbl}>A iniciar</Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.stat}>
          <Text style={[styles.statNum, { color: '#7EC8E3' }]}>
            {obras.filter((o) => o.status === 'Em andamento').length}
          </Text>
          <Text style={styles.statLbl}>Andamento</Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.stat}>
          <Text style={[styles.statNum, { color: '#81C784' }]}>
            {obras.filter((o) => o.status === 'Concluída').length}
          </Text>
          <Text style={styles.statLbl}>Concluídas</Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.stat}>
          <Text style={[styles.statNum, { color: '#FFB74D' }]}>
            {obras.filter((o) => o.status === 'Pausada').length}
          </Text>
          <Text style={styles.statLbl}>Pausadas</Text>
        </View>
      </View>

      {/* Filtros */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.filterBar}
        contentContainerStyle={styles.filterRow}
      >
        {FILTERS.map((f) => (
          <TouchableOpacity
            key={f}
            style={[
              styles.filterChip,
              { backgroundColor: themeColors.background },
              activeFilter === f && {
                backgroundColor: themeColors.primary,
                borderColor: themeColors.primary,
              },
            ]}
            onPress={() => setActiveFilter(f)}
          >
            <Text style={[styles.filterTxt, activeFilter === f && styles.filterTxtOn]}>
              {f}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Lista */}
      <FlatList
        data={filtered}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <Card
            obra={item}
            onPress={() =>
              navigation.push('ObraDetalhes', {
                obraId: item.id,
                obraName: item.name,
              })
            }
            onLongPress={() => confirmDelete(item)}
          />
        )}
        refreshControl={
          <RefreshControl
            refreshing={loading}
            onRefresh={loadObras}
            colors={[themeColors.primary]}
            tintColor={themeColors.primary}
          />
        }
        contentContainerStyle={[
          styles.list,
          filtered.length === 0 && styles.listEmpty,
        ]}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Ionicons name="construct-outline" size={64} color={colors.border} />
            <Text style={styles.emptyTitle}>Nenhum{terms.isWorkshop ? ' serviço' : 'a obra'} encontrad{terms.isWorkshop ? 'o' : 'a'}</Text>
            <Text style={styles.emptyMsg}>
              {activeFilter !== 'Todas'
                ? `Sem ${terms.worksLower} com status "${activeFilter}"`
                : `Toque no botão + para criar ${terms.isWorkshop ? 'seu primeiro serviço' : 'sua primeira obra'}`}
            </Text>
          </View>
        }
      />

      {/* FAB */}
      <TouchableOpacity
        style={[styles.fab, { backgroundColor: themeColors.accent }]}
        onPress={() => navigation.push('NovaObra')}
        activeOpacity={0.85}
      >
        <Ionicons name="add" size={34} color={themeColors.onAccent} />
      </TouchableOpacity>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  statsBar: {
    flexDirection: 'row',
    backgroundColor: colors.primary,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 16,
  },
  stat: { flex: 1, alignItems: 'center' },
  statNum: { fontSize: 22, fontWeight: '700', color: '#fff' },
  statLbl: { fontSize: 10, color: 'rgba(255,255,255,0.65)', marginTop: 2 },
  divider: { width: 1, backgroundColor: 'rgba(255,255,255,0.2)', marginVertical: 4 },
  filterBar: {
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    height: 52,
    flexGrow: 0,
    flexShrink: 0,
  },
  filterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 52,
    gap: 6,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 20,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
  },
  filterChipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  filterTxt: { fontSize: 12, fontWeight: '500', color: colors.textSecondary },
  filterTxtOn: { color: '#fff', fontWeight: '700' },
  list: { paddingTop: 8, paddingBottom: 100 },
  listEmpty: { flex: 1 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 80, paddingHorizontal: 40, gap: 12 },
  emptyTitle: { fontSize: 18, fontWeight: '700', color: colors.text, marginBottom: 4 },
  emptyMsg: { fontSize: 14, color: colors.textSecondary, textAlign: 'center', lineHeight: 20 },
  fab: {
    position: 'absolute', bottom: 24, right: 24,
    width: 60, height: 60, borderRadius: 30,
    backgroundColor: colors.accent,
    alignItems: 'center', justifyContent: 'center',
    shadowColor: '#000', shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3, shadowRadius: 8, elevation: 8,
  },
});
