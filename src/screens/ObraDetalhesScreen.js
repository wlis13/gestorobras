// src/screens/ObraDetalhesScreen.js
import React, { useEffect, useMemo, useState } from 'react';
import {
  View, Text, ScrollView, StyleSheet, TouchableOpacity, Alert, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import PdfPreviewModal from '../components/PdfPreviewModal';
import { useObras } from '../context/ObraContext';
import { useAuth } from '../context/AuthContext';
import { colors } from '../styles/globalStyles';
import { formatDate, getStatusColor, getStatusIconName } from '../utils/helpers';
import { getServicesProgress, normalizeServiceItems } from '../utils/services';
import { normalizeToolItems } from '../utils/tools';
import { getBranchTerms } from '../services/companyService';
import { useTheme } from '../context/ThemeContext';
import { canAccessFinances, listFinancialEntries } from '../services/financeService';
import { formatMoney, summarizeEntries, workDurationDays } from '../utils/finance';

const TABS = [
  { key: 'info',       label: 'Info',       iconName: 'information-circle-outline' },
  { key: 'materiais',  label: 'Materiais',  iconName: 'cube-outline' },
  { key: 'atividades', label: 'Atividades', iconName: 'flash-outline' },
  { key: 'fotos',      label: 'Fotos',      iconName: 'camera-outline' },
  { key: 'documentos', label: 'Docs',       iconName: 'document-outline' },
  { key: 'financas',   label: 'Finanças',   iconName: 'wallet-outline' },
];

const formatAreaValue = (value) => {
  const parsed = Number.parseFloat(value);

  if (!Number.isFinite(parsed)) return '0';

  return parsed
    .toFixed(parsed % 1 === 0 ? 0 : 2)
    .replace('.', ',');
};

export default function ObraDetalhesScreen({ route, navigation }) {
  const { obraId } = route.params;
  const { getObra, removeObra } = useObras();
  const { user, company, companyId } = useAuth();
  const showFinances = canAccessFinances(user);
  const terms = getBranchTerms(company);
  const isWorkshop = terms.isWorkshop;
  const isAdmin = user?.role === 'admin';
  const [activeTab, setActiveTab] = useState('info');
  const [statusPillSize, setStatusPillSize] = useState({ width: 0, height: 0 });
  const [editBtnSize, setEditBtnSize] = useState({ width: 0, height: 0 });

  const obra = getObra(obraId);

  useEffect(() => {
    if (obra?.name) {
      navigation.setOptions({ title: obra.name });
    }
  }, [navigation, obra?.name]);

  const handleDelete = () => {
    Alert.alert(
      `Excluir ${terms.work}`,
      `Tem certeza que deseja excluir ${isWorkshop ? 'este serviço' : 'esta obra'}?\nEsta ação não pode ser desfeita.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Excluir',
          style: 'destructive',
          onPress: () => {
            removeObra(obraId);
            navigation.navigate('Home');
          },
        },
      ]
    );
  };

  if (!obra) {
    return (
      <View style={styles.notFound}>
        <Text style={styles.notFoundText}>{terms.work} não encontrad{isWorkshop ? 'o' : 'a'}.</Text>
      </View>
    );
  }

  const statusColor = getStatusColor(obra.status);
  const sharedControlWidth = Math.max(statusPillSize.width, editBtnSize.width);
  const sharedControlHeight = Math.max(statusPillSize.height, editBtnSize.height);
  const sharedControlStyle = sharedControlWidth && sharedControlHeight
    ? {
      width: sharedControlWidth,
      height: sharedControlHeight,
      borderRadius: sharedControlHeight / 2,
    }
    : null;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['bottom']}>
      {/* Cabeçalho da obra */}
      <View style={styles.obraHeader}>
        <View style={styles.headerRow}>
          <View style={styles.statusActionRow}>
            <View
              style={[styles.statusPill, { backgroundColor: statusColor }, sharedControlStyle]}
              onLayout={({ nativeEvent }) => {
                const { width, height } = nativeEvent.layout;

                setStatusPillSize((prev) => (
                  prev.width === width && prev.height === height
                    ? prev
                    : { width, height }
                ));
              }}
            >
              <Ionicons name={getStatusIconName(obra.status)} size={13} color="#fff" />
              <Text style={styles.statusPillTxt}>{obra.status}</Text>
            </View>

            {isAdmin && (
              <TouchableOpacity
                style={[styles.editBtn, sharedControlStyle]}
                onPress={() => navigation.push('EditObra', { obraId })}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                onLayout={({ nativeEvent }) => {
                  const { width, height } = nativeEvent.layout;

                  setEditBtnSize((prev) => (
                    prev.width === width && prev.height === height
                      ? prev
                      : { width, height }
                  ));
                }}
              >
                <Ionicons name="pencil-outline" size={18} color={colors.primary} />
                <Text style={styles.editBtnTxt}>Editar</Text>
              </TouchableOpacity>
            )}
          </View>

          {isAdmin && (
            <TouchableOpacity
              style={styles.deleteBtn}
              onPress={handleDelete}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons name="trash-outline" size={22} color="#F44336" />
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.headerInfoRow}>
          <Ionicons name="person-outline" size={14} color={colors.text} />
          <Text style={styles.clientTxt}>{obra.client}</Text>
        </View>

        {obra.address ? (
          <View style={styles.headerInfoRow}>
            <Ionicons name="location-outline" size={13} color={colors.textSecondary} />
            <Text style={styles.addressTxt} numberOfLines={1}>{obra.address}</Text>
          </View>
        ) : null}

        {!isWorkshop ? (
          <View style={styles.headerInfoRow}>
            <Ionicons name="square-outline" size={13} color={colors.textSecondary} />
            <Text style={styles.addressTxt}>
              {`Total em M²: ${formatAreaValue(obra.totalAreaM2)}`}
            </Text>
          </View>
        ) : null}

        <View style={styles.headerInfoRow}>
          <Ionicons name="calendar-outline" size={12} color={colors.textSecondary} />
          <Text style={styles.dateTxt}>
            Início: {formatDate(obra.startDate)}
            {obra.endDate ? `   Fim: ${formatDate(obra.endDate)}` : ''}
          </Text>
        </View>
      </View>

      {/* Tab bar */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.tabBar}
        contentContainerStyle={styles.tabBarContent}
      >
        {TABS.filter((tab) => tab.key !== 'financas' || showFinances).map((tab) => {
          const isActive = activeTab === tab.key;
          return (
            <TouchableOpacity
              key={tab.key}
              style={[styles.tab, isActive && styles.tabActive]}
              onPress={() => setActiveTab(tab.key)}
            >
              <Ionicons
                name={tab.iconName}
                size={16}
                color={isActive ? colors.secondary : colors.textSecondary}
              />
              <Text style={[styles.tabTxt, isActive && styles.tabTxtActive]}>
                {tab.key === 'materiais' ? terms.materials : tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* Conteúdo das abas */}
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.tabContent}
        showsVerticalScrollIndicator={false}
      >
        {activeTab === 'info' && <InfoTab obra={obra} navigation={navigation} isAdmin={isAdmin} terms={terms} />}
        {activeTab === 'materiais' && (
          <NavigateTab
            iconName="cube-outline"
            label={isWorkshop ? 'Peças utilizadas e planeadas para o serviço' : 'Materiais utilizados e planeados para a obra'}
            btnLabel={`Abrir ${terms.materials}`}
            onPress={() => navigation.push('Materiais', { obraId })}
            count={obra.materials?.length}
          />
        )}
        {activeTab === 'atividades' && (
          <NavigateTab
            iconName="flash-outline"
            label={isWorkshop ? 'Registar e ver atividades do serviço' : 'Registar e ver atividades da obra'}
            btnLabel="Abrir Atividades"
            onPress={() => navigation.push('Atividades', { obraId })}
            count={obra.activities?.length}
          />
        )}
        {activeTab === 'fotos' && (
          <NavigateTab
            iconName="camera-outline"
            label="Galeria com fotos organizadas por fase"
            btnLabel="Abrir Galeria"
            onPress={() => navigation.push('Fotos', { obraId })}
            count={obra.photos?.length}
          />
        )}
        {activeTab === 'financas' && showFinances && (
          <FinancasTab obra={obra} companyId={companyId} navigation={navigation} terms={terms} />
        )}
        {activeTab === 'documentos' && (
          <NavigateTab
            iconName="document-outline"
            label="PDFs, orçamentos, contratos e propostas"
            btnLabel="Abrir Documentos"
            onPress={() => navigation.push('Documentos', { obraId })}
            count={obra.documents?.length}
          />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

// ─── Sub-componente: Aba Finanças (só owner/admin) ───────────────────────────
function FinancasTab({ obra, companyId, navigation, terms }) {
  const { colors: themeColors } = useTheme();
  const [summary, setSummary] = useState(null);

  useEffect(() => {
    let mounted = true;
    listFinancialEntries(companyId).then(({ data }) => {
      if (!mounted) return;
      setSummary(
        summarizeEntries((data || []).filter((e) => e.obra_id === obra.id))
      );
    });
    return () => { mounted = false; };
  }, [companyId, obra.id]);

  const duration = workDurationDays(obra);
  return (
    <View style={styles.infoCard}>
      <Text style={styles.cardTitle}>
        Resultado financeiro {terms.isWorkshop ? 'do serviço' : 'da obra'}
      </Text>
      {summary ? (
        <>
          <Text style={styles.cardBody}>Entradas: {formatMoney(summary.entradas)}</Text>
          <Text style={styles.cardBody}>Saídas: {formatMoney(summary.saidas)}</Text>
          <Text style={[styles.cardBody, { fontWeight: '800', color: summary.lucro >= 0 ? '#1E8E4F' : '#C0392B' }]}>
            Lucro: {formatMoney(summary.lucro)}
          </Text>
          {summary.aReceber > 0 && (
            <Text style={styles.cardBody}>A receber: {formatMoney(summary.aReceber)}</Text>
          )}
          {summary.aPagar > 0 && (
            <Text style={styles.cardBody}>A pagar: {formatMoney(summary.aPagar)}</Text>
          )}
          {duration != null && (
            <Text style={styles.cardBody}>Duração: {duration} dias</Text>
          )}
        </>
      ) : (
        <ActivityIndicator color={themeColors.primary} />
      )}
      <TouchableOpacity
        style={[styles.navigateBtn, { backgroundColor: themeColors.primary, marginTop: 12 }]}
        onPress={() => navigation.push('Financas', { obraId: obra.id })}
      >
        <Text style={styles.navigateBtnTxt}>Abrir Finanças</Text>
      </TouchableOpacity>
    </View>
  );
}

// ─── Sub-componente: Aba Info ─────────────────────────────────────────────────
function InfoTab({ obra, navigation, isAdmin, terms }) {
  const obraId = obra.id;
  const { updateObra } = useObras();
  const { colors: themeColors } = useTheme();
  const [generatingPDF, setGeneratingPDF] = useState(false);
  const [previewVisible, setPreviewVisible] = useState(false);
  const [previewHtml, setPreviewHtml] = useState('');
  const services = useMemo(
    () => normalizeServiceItems(obra.services, obra.description),
    [obra.services, obra.description]
  );
  const servicesProgress = useMemo(() => getServicesProgress(services), [services]);

  const counters = [
    { n: servicesProgress.completed, l: 'Serviços', iconName: 'checkbox-outline' },
    { n: obra.activities?.length ?? 0, l: 'Atividades', iconName: 'flash-outline' },
    { n: obra.photos?.length ?? 0,     l: 'Fotos',      iconName: 'camera-outline' },
    { n: obra.documents?.length ?? 0,  l: 'Documentos', iconName: 'document-outline' },
  ];
  const quickActions = [
    { iconName: 'flash-outline',    label: 'Atividades', screen: 'Atividades' },
    { iconName: 'camera-outline',   label: 'Fotos',      screen: 'Fotos' },
    { iconName: 'document-outline', label: 'Documentos', screen: 'Documentos' },
    { iconName: 'cube-outline',     label: 'Materiais',  screen: 'Materiais' },
  ];

  // Monta o HTML do PDF de detalhes sem gerar arquivo nem compartilhar,
  // para a prévia mostrar exatamente o documento que será gerado.
  const buildDetailsHtml = () => {
      const fmtDate = (d) => d ? new Date(d).toLocaleDateString('pt-PT') : '—';
      const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const tools = normalizeToolItems(obra.tools);
      const ferramentasRows = tools.map((tool) => `
        <tr>
          <td>${esc(tool.name)}</td>
          <td>${tool.quantity}</td>
        </tr>`).join('');

      const materiaisRows = (obra.materials ?? []).map((m) => `
        <tr>
          <td>${esc(m.name ?? '')}</td>
          <td>${m.calculationExplanation ? esc(m.calculationExplanation) : `${m.consumptionPerSquareMeter ?? 0} ${esc(m.consumptionUnit ?? '')}`}</td>
          <td>${m.purchaseUnitsNeeded ?? m.requiredQuantityInPurchaseUnit ?? m.quantityUsed ?? m.quantity ?? m.requiredQuantity ?? '—'}${m.purchaseUnitLabel ? ` ${esc(m.purchaseUnitLabel)}` : ''}</td>
          <td>R$ ${typeof m.purchasePrice === 'number' ? m.purchasePrice.toFixed(2).replace('.', ',') : '—'}</td>
        </tr>`).join('');

      const atividadesRows = (obra.activities ?? []).map((a) => `
        <tr>
          <td>${a.name ?? ''}</td>
          <td>${a.phase ?? a.category ?? ''}</td>
          <td>${a.status ?? ''}</td>
          <td>${fmtDate(a.startDate)}</td>
          <td>${fmtDate(a.endDate)}</td>
          <td style="font-size:11px; color:#6b7280;">${a.description ?? ''}</td>
        </tr>`).join('');

      const documentosRows = (obra.documents ?? []).map((d) => `
        <tr>
          <td>${d.name ?? ''}</td>
          <td>${d.category ? d.category.charAt(0).toUpperCase() + d.category.slice(1) : ''}</td>
          <td>${fmtDate(d.uploadedAt)}</td>
        </tr>`).join('');

      const servicosRows = services.map((service) => `
        <tr>
          <td>${service.title}</td>
          <td>${service.completed ? 'Concluído' : 'Pendente'}</td>
        </tr>`).join('');

      const html = `
        <!DOCTYPE html>
        <html lang="pt">
        <head>
          <meta charset="UTF-8" />
          <style>
            body { font-family: Arial, sans-serif; color: #1a1a1a; padding: 32px; }
            h1 { color: #2563EB; font-size: 24px; margin-bottom: 4px; }
            .subtitle { color: #6b7280; font-size: 14px; margin-bottom: 24px; }
            .section { margin-bottom: 20px; }
            .section-title { font-size: 14px; font-weight: bold; color: #374151; border-bottom: 1px solid #e5e7eb; padding-bottom: 4px; margin-bottom: 10px; }
            .row { display: flex; gap: 8px; margin-bottom: 6px; }
            .label { font-size: 13px; color: #6b7280; min-width: 120px; }
            .value { font-size: 13px; color: #1a1a1a; }
            table { width: 100%; border-collapse: collapse; font-size: 13px; }
            th { background: #2563EB; color: #fff; padding: 8px; text-align: left; }
            td { padding: 7px 8px; border-bottom: 1px solid #e5e7eb; vertical-align: top; }
            tr:nth-child(even) td { background: #f9fafb; }
            .badge { display: inline-block; padding: 2px 10px; border-radius: 20px; font-size: 12px; font-weight: bold; background: #dbeafe; color: #1d4ed8; }
            .counters { display: flex; gap: 16px; margin-bottom: 20px; }
            .counter { flex: 1; text-align: center; background: #f3f4f6; border-radius: 10px; padding: 12px 0; }
            .counter-n { font-size: 22px; font-weight: bold; color: #2563EB; }
            .counter-l { font-size: 11px; color: #6b7280; }
          </style>
        </head>
        <body>
          <h1>${obra.name ?? ''}</h1>
          <p class="subtitle">Relatório gerado em ${new Date().toLocaleDateString('pt-PT', { day: '2-digit', month: '2-digit', year: 'numeric' })}</p>

          <div class="counters">
            <div class="counter"><div class="counter-n">${servicesProgress.percentage}%</div><div class="counter-l">Serviços</div></div>
            <div class="counter"><div class="counter-n">${obra.activities?.length ?? 0}</div><div class="counter-l">Atividades</div></div>
            <div class="counter"><div class="counter-n">${obra.photos?.length ?? 0}</div><div class="counter-l">Fotos</div></div>
            <div class="counter"><div class="counter-n">${obra.documents?.length ?? 0}</div><div class="counter-l">Documentos</div></div>
          </div>

          <div class="section">
            <div class="section-title">Informações Gerais</div>
            <div class="row"><span class="label">Cliente:</span><span class="value">${obra.client ?? ''}</span></div>
            <div class="row"><span class="label">Estado:</span><span class="value"><span class="badge">${obra.status ?? ''}</span></span></div>
            ${obra.address ? `<div class="row"><span class="label">Endereço:</span><span class="value">${obra.address}</span></div>` : ''}
            <div class="row"><span class="label">Área total:</span><span class="value">${obra.totalAreaM2 ?? 0} m²</span></div>
            <div class="row"><span class="label">Data de início:</span><span class="value">${fmtDate(obra.startDate)}</span></div>
            ${obra.endDate ? `<div class="row"><span class="label">Data de fim:</span><span class="value">${fmtDate(obra.endDate)}</span></div>` : ''}
          </div>

          ${services.length > 0 ? `
          <div class="section">
            <div class="section-title">Serviços (${servicesProgress.percentage}% concluído)</div>
            <table>
              <thead><tr><th>Serviço</th><th>Estado</th></tr></thead>
              <tbody>${servicosRows}</tbody>
            </table>
          </div>` : ''}

          ${(obra.activities?.length ?? 0) > 0 ? `
          <div class="section">
            <div class="section-title">Atividades</div>
            <table>
              <thead><tr><th>Nome</th><th>Fase</th><th>Estado</th><th>Início</th><th>Fim</th><th>Descrição</th></tr></thead>
              <tbody>${atividadesRows}</tbody>
            </table>
          </div>` : ''}

          ${(obra.documents?.length ?? 0) > 0 ? `
          <div class="section">
            <div class="section-title">Documentos</div>
            <table>
              <thead><tr><th>Nome</th><th>Categoria</th><th>Data</th></tr></thead>
              <tbody>${documentosRows}</tbody>
            </table>
          </div>` : ''}

          ${(obra.materials?.length ?? 0) > 0 ? `
          <div class="section">
            <div class="section-title">Materiais</div>
            <table>
              <thead><tr><th>Nome</th><th>Consumo/m²</th><th>Qtd. usada</th><th>Preço unit.</th></tr></thead>
              <tbody>${materiaisRows}</tbody>
            </table>
          </div>` : ''}

          ${tools.length > 0 ? `
          <div class="section">
            <div class="section-title">Ferramentas (uso interno)</div>
            <table>
              <thead><tr><th>Ferramenta</th><th>Quantidade</th></tr></thead>
              <tbody>${ferramentasRows}</tbody>
            </table>
          </div>` : ''}
        </body>
        </html>
      `;

      return html;
  };

  const handlePreviewPDF = () => {
    try {
      setPreviewHtml(buildDetailsHtml());
      setPreviewVisible(true);
    } catch (err) {
      console.error('[PDF prévia]', err);
      Alert.alert('Erro', 'Não foi possível preparar a prévia. Tente novamente.');
    }
  };

  const handleCreatePDF = async () => {
    setGeneratingPDF(true);
    try {
      const html = buildDetailsHtml();
      const { uri } = await Print.printToFileAsync({ html, width: 595, height: 842 });
      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(uri, { UTI: '.pdf', mimeType: 'application/pdf' });
      } else {
        Alert.alert('Partilha não disponível', 'O seu dispositivo não suporta a partilha de ficheiros.');
      }
    } catch (err) {
      console.error('[PDF]', err);
      Alert.alert('Erro', 'Não foi possível gerar o PDF. Tente novamente.');
    } finally {
      setGeneratingPDF(false);
    }
  };

  const toggleService = async (serviceId) => {
    const updatedServices = services.map((service) => (
      service.id === serviceId
        ? { ...service, completed: !service.completed, updatedAt: new Date().toISOString() }
        : service
    ));

    try {
      await updateObra(obraId, { services: updatedServices });
    } catch {
      Alert.alert('Erro', 'Nao foi possivel atualizar o servico. Tente novamente.');
    }
  };

  return (
    <View style={{ gap: 14 }}>
      {/* Contadores rápidos */}
      <View style={styles.countersRow}>
        {counters.map((item) => (
          <View key={item.l} style={styles.counterItem}>
            <Ionicons name={item.iconName} size={22} color={colors.primary} />
            <Text style={styles.counterNum}>{item.n}</Text>
            <Text style={styles.counterLbl}>{item.l}</Text>
          </View>
        ))}
      </View>

      {/* Serviços */}
      {services.length > 0 ? (
        <View style={styles.infoCard}>
          <View style={styles.serviceHeader}>
            <View style={styles.cardTitleRow}>
              <Ionicons name="checkbox-outline" size={15} color={colors.text} />
              <Text style={styles.cardTitle}>Serviços</Text>
            </View>
            <Text style={styles.serviceProgressText}>
              {servicesProgress.completed}/{servicesProgress.total}
            </Text>
          </View>

          <View style={styles.serviceList}>
            {services.map((service) => (
              <TouchableOpacity
                key={service.id}
                style={[
                  styles.serviceItem,
                  service.completed && styles.serviceItemDone,
                ]}
                onPress={() => toggleService(service.id)}
                activeOpacity={0.75}
              >
                <View style={[
                  styles.serviceCheckbox,
                  service.completed && styles.serviceCheckboxDone,
                ]}>
                  {service.completed ? (
                    <Ionicons name="checkmark" size={15} color="#fff" />
                  ) : null}
                </View>
                <Text style={[
                  styles.serviceTitle,
                  service.completed && styles.serviceTitleDone,
                ]}>
                  {service.title}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={styles.serviceProgressBox}>
            <View style={styles.serviceProgressTrack}>
              <View
                style={[
                  styles.serviceProgressFill,
                  { width: `${servicesProgress.percentage}%` },
                ]}
              />
            </View>
            <Text style={styles.serviceProgressFooter}>
              {servicesProgress.percentage}% concluído
            </Text>
          </View>
        </View>
      ) : null}

      {/* Descrição */}
      {obra.description && services.length === 0 ? (
        <View style={styles.infoCard}>
          <View style={styles.cardTitleRow}>
            <Ionicons name="create-outline" size={15} color={colors.text} />
            <Text style={styles.cardTitle}>Descrição</Text>
          </View>
          <Text style={styles.cardBody}>{obra.description}</Text>
        </View>
      ) : null}

      {/* Ações rápidas */}
      <View style={styles.infoCard}>
        <View style={styles.cardTitleRow}>
          <Ionicons name="flash-outline" size={15} color={colors.text} />
          <Text style={styles.cardTitle}>Ações Rápidas</Text>
        </View>
        <View style={styles.quickActions}>
          {quickActions.map((a) => (
            <TouchableOpacity
              key={a.screen}
              style={styles.quickAction}
              onPress={() => navigation.push(a.screen, { obraId })}
            >
              <Ionicons name={a.iconName} size={26} color={colors.primary} />
              <Text style={styles.qaLabel}>{a.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* Ver prévia do PDF de detalhes */}
      <TouchableOpacity
        style={[styles.previewBtn, { borderColor: themeColors.primary }, generatingPDF && { opacity: 0.6 }]}
        onPress={handlePreviewPDF}
        disabled={generatingPDF}
        activeOpacity={0.8}
        hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
      >
        <Ionicons name="eye-outline" size={20} color={themeColors.primary} />
        <Text style={[styles.previewBtnTxt, { color: themeColors.primary }]}>Ver prévia</Text>
      </TouchableOpacity>

      {/* Criar PDF */}
      <TouchableOpacity
        style={[styles.pdfBtn, { backgroundColor: themeColors.primary }, generatingPDF && { opacity: 0.6 }]}
        onPress={handleCreatePDF}
        disabled={generatingPDF}
        activeOpacity={0.8}
      >
        {generatingPDF ? (
          <ActivityIndicator size="small" color="#fff" />
        ) : (
          <Ionicons name="document-text-outline" size={20} color="#fff" />
        )}
        <Text style={styles.pdfBtnTxt}>
          {generatingPDF ? 'A gerar PDF…' : `Criar PDF ${terms?.isWorkshop ? 'do Serviço' : 'da Obra'}`}
        </Text>
      </TouchableOpacity>

      {/* Prévia do PDF de detalhes (sem gerar arquivo nem compartilhar) */}
      <PdfPreviewModal
        visible={previewVisible}
        title={`Prévia do PDF ${terms?.isWorkshop ? 'do serviço' : 'da obra'}`}
        subtitle={obra.name ?? ''}
        html={previewHtml}
        onClose={() => setPreviewVisible(false)}
        primaryColor={themeColors.primary}
      />
    </View>
  );
}

// ─── Sub-componente: Aba com botão de navegação ───────────────────────────────
function NavigateTab({ iconName, label, btnLabel, onPress, count }) {
  return (
    <View style={styles.navTabContainer}>
      <Ionicons name={iconName} size={48} color={colors.secondary} />
      <Text style={styles.navTabLabel}>{label}</Text>
      {count > 0 && (
        <View style={styles.navTabBadge}>
          <Text style={styles.navTabBadgeTxt}>{count} {count === 1 ? 'item' : 'itens'}</Text>
        </View>
      )}
      <TouchableOpacity style={styles.navTabBtn} onPress={onPress} activeOpacity={0.8}>
        <Text style={styles.navTabBtnTxt}>{btnLabel}</Text>
        <Ionicons name="arrow-forward" size={16} color="#fff" />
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
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  statusActionRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  headerInfoRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  statusPill: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    paddingHorizontal: 12, paddingVertical: 4,
    borderRadius: 20,
    alignSelf: 'flex-start',
    justifyContent: 'center',
  },
  editBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    minHeight: 34,
    borderRadius: 17,
    backgroundColor: colors.primary + '15',
    justifyContent: 'center',
  },
  editBtnTxt: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.primary,
  },
  deleteBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.danger + '12',
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusPillTxt: { color: '#fff', fontSize: 12, fontWeight: '700' },
  clientTxt: { fontSize: 14, fontWeight: '500', color: colors.text },
  addressTxt: { fontSize: 13, color: colors.textSecondary, flex: 1 },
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
  counterNum: { fontSize: 20, fontWeight: '700', color: colors.primary },
  counterLbl: { fontSize: 10, color: colors.textSecondary },
  infoCard: {
    backgroundColor: colors.surface, borderRadius: 12, padding: 16,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05, shadowRadius: 4, elevation: 2,
  },
  cardTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10 },
  cardTitle: { fontSize: 14, fontWeight: '700', color: colors.text },
  cardBody: { fontSize: 14, color: colors.textSecondary, lineHeight: 21 },
  navigateBtn: {
    minHeight: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center',
  },
  navigateBtnTxt: { color: '#fff', fontWeight: '800' },
  serviceHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  serviceProgressText: {
    fontSize: 12,
    fontWeight: '800',
    color: colors.success,
  },
  serviceList: { gap: 8 },
  serviceItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    backgroundColor: colors.background,
  },
  serviceItemDone: {
    borderColor: colors.success + '40',
    backgroundColor: colors.success + '10',
  },
  serviceCheckbox: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  serviceCheckboxDone: {
    borderColor: colors.success,
    backgroundColor: colors.success,
  },
  serviceTitle: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    color: colors.text,
    lineHeight: 20,
  },
  serviceTitleDone: {
    color: colors.success,
    textDecorationLine: 'line-through',
  },
  serviceProgressBox: { marginTop: 12, gap: 8 },
  serviceProgressTrack: {
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
    backgroundColor: colors.success + '20',
  },
  serviceProgressFill: {
    height: '100%',
    borderRadius: 4,
    backgroundColor: colors.success,
  },
  serviceProgressFooter: {
    fontSize: 12,
    fontWeight: '800',
    color: colors.success,
    textAlign: 'right',
  },
  quickActions: { flexDirection: 'row', gap: 10 },
  quickAction: {
    flex: 1, alignItems: 'center', backgroundColor: colors.background,
    borderRadius: 10, paddingVertical: 14, gap: 6,
  },
  qaLabel: { fontSize: 12, fontWeight: '600', color: colors.text },
  pdfBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: colors.primary,
    borderRadius: 12, paddingVertical: 14,
  },
  pdfBtnTxt: { color: '#fff', fontSize: 15, fontWeight: '700' },
  previewBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: '#fff', borderRadius: 12, borderWidth: 1.5,
    paddingVertical: 15, marginBottom: 6,
  },
  previewBtnTxt: { fontSize: 16, fontWeight: '700' },
  previewContainer: { flex: 1, backgroundColor: '#fff' },
  previewHeader: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12,
    paddingHorizontal: 16, paddingVertical: 12,
    borderBottomWidth: 1, borderBottomColor: colors.border, backgroundColor: '#fff',
  },
  previewHeaderText: { flex: 1 },
  previewTitle: { fontSize: 17, fontWeight: '800', color: colors.text },
  previewSubtitle: { fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  previewCloseBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9,
  },
  previewCloseTxt: { fontSize: 14, fontWeight: '700', color: '#fff' },
  previewWebView: { flex: 1, backgroundColor: '#fff' },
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
  navTabLabel: { fontSize: 14, color: colors.textSecondary, textAlign: 'center' },
  navTabBadge: {
    backgroundColor: colors.primary + '20',
    paddingHorizontal: 12, paddingVertical: 4, borderRadius: 20,
  },
  navTabBadgeTxt: { fontSize: 13, fontWeight: '600', color: colors.primary },
  navTabBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: colors.primary,
    paddingHorizontal: 24, paddingVertical: 12, borderRadius: 10, marginTop: 6,
  },
  navTabBtnTxt: { color: '#fff', fontSize: 15, fontWeight: '700' },
  // Empty
  emptyState: { alignItems: 'center', paddingVertical: 48, gap: 8 },
  emptyTxt: { fontSize: 15, fontWeight: '600', color: colors.text },
  emptyHint: { fontSize: 12, color: colors.textSecondary, textAlign: 'center' },
});
