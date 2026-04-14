// src/screens/ObraDetalhesScreen.js
import React, { useState } from 'react';
import {
  View, Text, ScrollView, StyleSheet, TouchableOpacity,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useObras } from '../context/ObraContext';
import { colors } from '../styles/globalStyles';
import { formatDate, getStatusColor } from '../utils/helpers';

const TABS = [
  { key: 'info', label: 'Info', icon: '📋' },
  { key: 'materiais', label: 'Materiais', icon: '🧱' },
  { key: 'atividades', label: 'Atividades', icon: '⚡' },
  { key: 'fotos', label: 'Fotos', icon: '📷' },
  { key: 'documentos', label: 'Docs', icon: '📄' },
];

export default function ObraDetalhesScreen({ route, navigation }) {
  const { obraId } = route.params;
  const { getObra } = useObras();
  const [activeTab, setActiveTab] = useState('info');

  const obra = getObra(obraId);

  if (!obra) {
    return (
      <View style={styles.notFound}>
        <Text style={styles.notFoundText}>Obra não encontrada.</Text>
      </View>
    );
  }

  const statusColor = getStatusColor(obra.status);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['bottom']}>
      {/* Cabeçalho da obra */}
      <View style={styles.obraHeader}>
        <View style={styles.headerRow}>
          <View style={[styles.statusPill, { backgroundColor: statusColor }]}>
            <Text style={styles.statusPillTxt}>{obra.status}</Text>
          </View>
        </View>
        <Text style={styles.clientTxt}>👤 {obra.client}</Text>
        {obra.address ? (
          <Text style={styles.addressTxt} numberOfLines={1}>📍 {obra.address}</Text>
        ) : null}
        <Text style={styles.dateTxt}>
          📅 Início: {formatDate(obra.startDate)}
          {obra.endDate ? `   🏁 Fim: ${formatDate(obra.endDate)}` : ''}
        </Text>
      </View>

      {/* Tab bar */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.tabBar}
        contentContainerStyle={styles.tabBarContent}
      >
        {TABS.map((tab) => (
          <TouchableOpacity
            key={tab.key}
            style={[styles.tab, activeTab === tab.key && styles.tabActive]}
            onPress={() => setActiveTab(tab.key)}
          >
            <Text style={styles.tabIcon}>{tab.icon}</Text>
            <Text style={[styles.tabTxt, activeTab === tab.key && styles.tabTxtActive]}>
              {tab.label}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Conteúdo das abas */}
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.tabContent}
        showsVerticalScrollIndicator={false}
      >
        {activeTab === 'info' && <InfoTab obra={obra} navigation={navigation} />}
        {activeTab === 'materiais' && <MateriaisTab obra={obra} />}
        {activeTab === 'atividades' && (
          <NavigateTab
            icon="⚡"
            label="Registar e ver atividades da obra"
            btnLabel="Abrir Atividades"
            onPress={() => navigation.navigate('Atividades', { obraId })}
            count={obra.activities?.length}
          />
        )}
        {activeTab === 'fotos' && (
          <NavigateTab
            icon="📷"
            label="Galeria com fotos organizadas por fase"
            btnLabel="Abrir Galeria"
            onPress={() => navigation.navigate('Fotos', { obraId })}
            count={obra.photos?.length}
          />
        )}
        {activeTab === 'documentos' && (
          <NavigateTab
            icon="📄"
            label="PDFs, orçamentos, contratos e propostas"
            btnLabel="Abrir Documentos"
            onPress={() => navigation.navigate('Documentos', { obraId })}
            count={obra.documents?.length}
          />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

// ─── Sub-componente: Aba Info ─────────────────────────────────────────────────
function InfoTab({ obra, navigation }) {
  const obraId = obra.id;
  return (
    <View style={{ gap: 14 }}>
      {/* Contadores rápidos */}
      <View style={styles.countersRow}>
        {[
          { n: obra.activities?.length ?? 0, l: 'Atividades', icon: '⚡' },
          { n: obra.photos?.length ?? 0, l: 'Fotos', icon: '📷' },
          { n: obra.documents?.length ?? 0, l: 'Documentos', icon: '📄' },
          { n: obra.materials?.length ?? 0, l: 'Materiais', icon: '🧱' },
        ].map((item) => (
          <View key={item.l} style={styles.counterItem}>
            <Text style={styles.counterIcon}>{item.icon}</Text>
            <Text style={styles.counterNum}>{item.n}</Text>
            <Text style={styles.counterLbl}>{item.l}</Text>
          </View>
        ))}
      </View>

      {/* Descrição */}
      {obra.description ? (
        <View style={styles.infoCard}>
          <Text style={styles.cardTitle}>📝 Descrição</Text>
          <Text style={styles.cardBody}>{obra.description}</Text>
        </View>
      ) : null}

      {/* Ações rápidas */}
      <View style={styles.infoCard}>
        <Text style={styles.cardTitle}>⚡ Ações Rápidas</Text>
        <View style={styles.quickActions}>
          {[
            { icon: '⚡', label: 'Atividades', screen: 'Atividades' },
            { icon: '📷', label: 'Fotos', screen: 'Fotos' },
            { icon: '📄', label: 'Documentos', screen: 'Documentos' },
          ].map((a) => (
            <TouchableOpacity
              key={a.screen}
              style={styles.quickAction}
              onPress={() => navigation.navigate(a.screen, { obraId })}
            >
              <Text style={styles.qaIcon}>{a.icon}</Text>
              <Text style={styles.qaLabel}>{a.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>
    </View>
  );
}

// ─── Sub-componente: Aba Materiais ────────────────────────────────────────────
function MateriaisTab({ obra }) {
  const materials = obra.materials ?? [];
  if (materials.length === 0) {
    return (
      <View style={styles.emptyState}>
        <Text style={styles.emptyIcon}>🧱</Text>
        <Text style={styles.emptyTxt}>Nenhum material cadastrado</Text>
        <Text style={styles.emptyHint}>
          (Funcionalidade de adicionar materiais será adicionada em breve)
        </Text>
      </View>
    );
  }
  return (
    <View style={{ gap: 10 }}>
      {materials.map((m) => (
        <View key={m.id} style={styles.materialCard}>
          <Text style={styles.materialName}>{m.name}</Text>
          <View style={styles.materialRow}>
            <Text style={styles.materialInfo}>Planejado: {m.quantityPlanned} {m.unit}</Text>
            <Text style={styles.materialInfo}>Usado: {m.quantityUsed ?? 0} {m.unit}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

// ─── Sub-componente: Aba com botão de navegação ───────────────────────────────
function NavigateTab({ icon, label, btnLabel, onPress, count }) {
  return (
    <View style={styles.navTabContainer}>
      <Text style={styles.navTabIcon}>{icon}</Text>
      <Text style={styles.navTabLabel}>{label}</Text>
      {count > 0 && (
        <View style={styles.navTabBadge}>
          <Text style={styles.navTabBadgeTxt}>{count} {count === 1 ? 'item' : 'itens'}</Text>
        </View>
      )}
      <TouchableOpacity style={styles.navTabBtn} onPress={onPress} activeOpacity={0.8}>
        <Text style={styles.navTabBtnTxt}>{btnLabel} →</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  notFound: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  notFoundText: { fontSize: 16, color: colors.textSecondary },
  obraHeader: {
    backgroundColor: colors.surface,
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 5,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center' },
  statusPill: {
    paddingHorizontal: 12, paddingVertical: 4,
    borderRadius: 20, alignSelf: 'flex-start',
  },
  statusPillTxt: { color: '#fff', fontSize: 12, fontWeight: '700' },
  clientTxt: { fontSize: 14, fontWeight: '500', color: colors.text },
  addressTxt: { fontSize: 13, color: colors.textSecondary },
  dateTxt: { fontSize: 12, color: colors.textSecondary },
  tabBar: {
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    maxHeight: 52,
  },
  tabBarContent: { paddingHorizontal: 8, alignItems: 'center' },
  tab: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    paddingHorizontal: 14, paddingVertical: 14,
    borderBottomWidth: 2.5, borderBottomColor: 'transparent',
  },
  tabActive: { borderBottomColor: colors.secondary },
  tabIcon: { fontSize: 14 },
  tabTxt: { fontSize: 13, fontWeight: '500', color: colors.textSecondary },
  tabTxtActive: { color: colors.secondary, fontWeight: '700' },
  tabContent: { padding: 16, paddingBottom: 48 },
  // Info tab
  countersRow: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 16,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05, shadowRadius: 4, elevation: 2,
  },
  counterItem: { flex: 1, alignItems: 'center', gap: 3 },
  counterIcon: { fontSize: 20 },
  counterNum: { fontSize: 20, fontWeight: '700', color: colors.primary },
  counterLbl: { fontSize: 10, color: colors.textSecondary },
  infoCard: {
    backgroundColor: colors.surface, borderRadius: 12, padding: 16,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05, shadowRadius: 4, elevation: 2,
  },
  cardTitle: { fontSize: 14, fontWeight: '700', color: colors.text, marginBottom: 10 },
  cardBody: { fontSize: 14, color: colors.textSecondary, lineHeight: 21 },
  quickActions: { flexDirection: 'row', gap: 10 },
  quickAction: {
    flex: 1, alignItems: 'center', backgroundColor: colors.background,
    borderRadius: 10, paddingVertical: 14, gap: 6,
  },
  qaIcon: { fontSize: 26 },
  qaLabel: { fontSize: 12, fontWeight: '600', color: colors.text },
  // Materiais
  materialCard: {
    backgroundColor: colors.surface, borderRadius: 10, padding: 14,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05, shadowRadius: 3, elevation: 2,
  },
  materialName: { fontSize: 15, fontWeight: '600', color: colors.text, marginBottom: 6 },
  materialRow: { flexDirection: 'row', gap: 20 },
  materialInfo: { fontSize: 13, color: colors.textSecondary },
  // Navigate tab
  navTabContainer: {
    alignItems: 'center', paddingVertical: 32, gap: 10,
    backgroundColor: colors.surface, borderRadius: 12,
    borderWidth: 1.5, borderColor: colors.border, borderStyle: 'dashed',
  },
  navTabIcon: { fontSize: 48 },
  navTabLabel: { fontSize: 14, color: colors.textSecondary, textAlign: 'center' },
  navTabBadge: {
    backgroundColor: colors.primary + '20',
    paddingHorizontal: 12, paddingVertical: 4, borderRadius: 20,
  },
  navTabBadgeTxt: { fontSize: 13, fontWeight: '600', color: colors.primary },
  navTabBtn: {
    backgroundColor: colors.primary,
    paddingHorizontal: 24, paddingVertical: 12, borderRadius: 10, marginTop: 6,
  },
  navTabBtnTxt: { color: '#fff', fontSize: 15, fontWeight: '700' },
  // Empty
  emptyState: { alignItems: 'center', paddingVertical: 48, gap: 8 },
  emptyIcon: { fontSize: 48 },
  emptyTxt: { fontSize: 15, fontWeight: '600', color: colors.text },
  emptyHint: { fontSize: 12, color: colors.textSecondary, textAlign: 'center' },
});