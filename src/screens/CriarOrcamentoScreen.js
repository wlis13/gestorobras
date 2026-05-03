import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, ScrollView,
  StyleSheet, Alert, ActivityIndicator, Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system/legacy';
import { Asset } from 'expo-asset';
import { PDFDocument, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { colors } from '../styles/globalStyles';

const MONTHS_PT = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];

const TEMPLATE_ASSET = require('../../assets/Orcamento-padrao-grupoBss.pdf');
const REGULAR_FONT_ASSET = require('@expo-google-fonts/open-sans/400Regular/OpenSans_400Regular.ttf');
const BOLD_FONT_ASSET = require('@expo-google-fonts/open-sans/700Bold/OpenSans_700Bold.ttf');
const BLUE = rgb(0.04, 0.16, 0.38);
const BLACK = rgb(0, 0, 0);
const WHITE = rgb(1, 1, 1);
const BASE64_ENCODING = 'base64';

const todayPT = () => {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, '0')} de ${MONTHS_PT[d.getMonth()]} de ${d.getFullYear()}`;
};

const currentYear = () => String(new Date().getFullYear());
const newItem = (id) => ({ id, descricao: '' });

const clean = (value) => String(value ?? '').trim();

const formatBudgetNumber = (numero, ano) => {
  const number = clean(numero).replace(/\D/g, '');
  return `${number ? number.padStart(3, '0') : '___'}/${clean(ano) || currentYear()}`;
};

const formatCurrency = (value) => {
  const text = clean(value);
  if (!text) return '-';
  return text.includes('€') ? text : `${text} €`;
};

const loadAssetBase64 = async (moduleRef) => {
  const asset = Asset.fromModule(moduleRef);
  await asset.downloadAsync();
  const uri = asset.localUri || asset.uri;
  return FileSystem.readAsStringAsync(uri, {
    encoding: BASE64_ENCODING,
  });
};

const drawCover = (page, rect) => {
  page.drawRectangle({ ...rect, color: WHITE, borderColor: WHITE, borderWidth: 0 });
};

const drawText = (page, text, options) => {
  if (!clean(text)) return;
  page.drawText(String(text), options);
};

const wrapText = (text, font, size, maxWidth) => {
  const paragraphs = String(text || '').split('\n');
  const lines = [];

  paragraphs.forEach((paragraph) => {
    const words = paragraph.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      return;
    }

    let line = '';
    words.forEach((word) => {
      const next = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(next, size) <= maxWidth) {
        line = next;
      } else {
        if (line) lines.push(line);
        line = word;
      }
    });
    if (line) lines.push(line);
  });

  return lines;
};

const drawWrappedText = (page, text, { x, y, maxWidth, size, lineHeight, font, color, maxLines }) => {
  const lines = wrapText(text, font, size, maxWidth).slice(0, maxLines);
  lines.forEach((line, index) => {
    drawText(page, line, {
      x,
      y: y - index * lineHeight,
      size,
      font,
      color,
    });
  });
};

const generateBudgetPdf = async (form) => {
  const [templateBase64, regularFontBase64, boldFontBase64] = await Promise.all([
    loadAssetBase64(TEMPLATE_ASSET),
    loadAssetBase64(REGULAR_FONT_ASSET),
    loadAssetBase64(BOLD_FONT_ASSET),
  ]);
  const pdfDoc = await PDFDocument.load(templateBase64);
  pdfDoc.registerFontkit(fontkit);
  const page = pdfDoc.getPage(0);
  const regular = await pdfDoc.embedFont(regularFontBase64);
  const bold = await pdfDoc.embedFont(boldFontBase64);

  // Page size in the original template: 1860 x 2631. Coordinates below are
  // intentionally tied to that template so all artwork remains pixel-aligned.
  const numberText = formatBudgetNumber(form.numero, form.ano);
  const dateText = clean(form.data) || todayPT();

  [
    { x: 645, y: 1740, width: 250, height: 95 },
    { x: 1325, y: 1740, width: 430, height: 95 },
    { x: 375, y: 1382, width: 1040, height: 245 },
    { x: 287, y: 475, width: 635, height: 680 },
    { x: 1440, y: 890, width: 230, height: 60 },
    { x: 1125, y: 642, width: 430, height: 62 },
    { x: 1125, y: 545, width: 430, height: 58 },
    { x: 1125, y: 407, width: 500, height: 92 },
    { x: 330, y: 220, width: 1250, height: 108 },
  ].forEach((rect) => drawCover(page, rect));

  drawText(page, numberText, { x: 645, y: 1756, size: 46, font: bold, color: BLUE });
  drawText(page, dateText, { x: 1335, y: 1756, size: 36, font: bold, color: BLUE });

  drawText(page, clean(form.clienteNome), { x: 382, y: 1520, size: 38, font: bold, color: BLACK });
  drawText(page, clean(form.clienteEndereco), { x: 382, y: 1435, size: 31, font: regular, color: BLACK });
  drawText(page, clean(form.clientePostal), { x: 382, y: 1372, size: 31, font: regular, color: BLACK });

  const workItems = form.trabalhos
    .map((item) => clean(item.descricao))
    .filter(Boolean)
    .slice(0, 12);
  const workY = [1072, 1020, 968, 916, 864, 812, 760, 708, 656, 604, 552, 500];
  workItems.forEach((description, index) => {
    drawWrappedText(page, description, {
      x: 290,
      y: workY[index],
      maxWidth: 610,
      size: 30,
      lineHeight: 34,
      font: regular,
      color: BLACK,
      maxLines: 2,
    });
  });

  const totalText = formatCurrency(form.valorTotal);
  const totalWidth = bold.widthOfTextAtSize(totalText, 36);
  drawText(page, totalText, {
    x: 1660 - totalWidth,
    y: 906,
    size: 36,
    font: bold,
    color: BLUE,
  });

  drawText(page, clean(form.prazo), { x: 1134, y: 681, size: 24, font: regular, color: BLACK });
  drawText(page, clean(form.garantia), { x: 1134, y: 583, size: 24, font: regular, color: BLACK });
  drawWrappedText(page, clean(form.pagamento), {
    x: 1134,
    y: 457,
    maxWidth: 455,
    size: 24,
    lineHeight: 31,
    font: regular,
    color: BLACK,
    maxLines: 3,
  });

  const noteLines = wrapText(clean(form.notas), regular, 24, 1130).slice(0, 4);
  noteLines.forEach((line, index) => {
    drawText(page, '•', { x: 308, y: 296 - index * 34, size: 28, font: regular, color: BLACK });
    drawText(page, line, { x: 333, y: 296 - index * 34, size: 24, font: regular, color: BLACK });
  });

  const outputBase64 = await pdfDoc.saveAsBase64();
  const fileName = `orcamento-${numberText.replace('/', '-')}.pdf`;
  const uri = `${FileSystem.cacheDirectory}${fileName}`;
  await FileSystem.writeAsStringAsync(uri, outputBase64, {
    encoding: BASE64_ENCODING,
  });

  return uri;
};

export default function CriarOrcamentoScreen() {
  const [generating, setGenerating] = useState(false);

  const [numero, setNumero] = useState('');
  const [ano, setAno] = useState(currentYear());
  const [data, setData] = useState(todayPT());
  const [clienteNome, setClienteNome] = useState('');
  const [clienteEndereco, setClienteEndereco] = useState('');
  const [clientePostal, setClientePostal] = useState('');
  const [trabalhos, setTrabalhos] = useState([newItem('1')]);
  const [valorTotal, setValorTotal] = useState('');
  const [prazo, setPrazo] = useState('7 Dias');
  const [garantia, setGarantia] = useState('3 Anos');
  const [pagamento, setPagamento] = useState(
    '50% na adjudicação da proposta e 50% no final dos trabalhos.'
  );
  const [notas, setNotas] = useState(
    'O presente orçamento inclui todos os materiais e mão de obra necessário pra a execução dos trabalhos descritos.\n' +
    'Qualquer trabalho adicional será previamente orçamentado e aprovado pelo cliente.\n' +
    'Este orçamento é válido por 30 dias.'
  );

  const addItem = () => {
    if (trabalhos.length >= 12) return;
    setTrabalhos((prev) => [...prev, newItem(Date.now().toString())]);
  };

  const removeItem = (id) => {
    if (trabalhos.length <= 1) return;
    setTrabalhos((prev) => prev.filter((t) => t.id !== id));
  };

  const updateItem = (id, value) => {
    setTrabalhos((prev) => prev.map((t) => (t.id === id ? { ...t, descricao: value } : t)));
  };

  const gerarPDF = async () => {
    if (!clienteNome.trim()) {
      Alert.alert('Campo obrigatório', 'Por favor preencha o nome do cliente.');
      return;
    }

    setGenerating(true);
    try {
      const uri = await generateBudgetPdf({
        numero,
        ano,
        data,
        clienteNome,
        clienteEndereco,
        clientePostal,
        trabalhos,
        valorTotal,
        prazo,
        garantia,
        pagamento,
        notas,
      });

      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, {
          mimeType: 'application/pdf',
          dialogTitle: 'Partilhar Orçamento',
          UTI: 'com.adobe.pdf',
        });
      } else {
        Alert.alert('PDF gerado', `Ficheiro guardado em:\n${uri}`);
      }
    } catch (e) {
      console.error(e);
      Alert.alert('Erro', 'Não foi possível gerar o PDF. Tente novamente.');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <SafeAreaView style={s.safe} edges={['bottom']}>
      <ScrollView
        style={s.scroll}
        contentContainerStyle={s.content}
        keyboardShouldPersistTaps="handled"
      >
        <View style={s.section}>
          <Text style={s.sectionTitle}>Informações do Orçamento</Text>

          <View style={s.row}>
            <View style={[s.field, { flex: 1.2 }]}>
              <Text style={s.label}>Orçamento Nº</Text>
              <View style={s.numberRow}>
                <TextInput
                  style={[s.input, s.inputSmall]}
                  value={numero}
                  onChangeText={setNumero}
                  placeholder="001"
                  keyboardType="numeric"
                  maxLength={5}
                />
                <Text style={s.slash}>/</Text>
                <TextInput
                  style={[s.input, s.inputSmall]}
                  value={ano}
                  onChangeText={setAno}
                  keyboardType="numeric"
                  maxLength={4}
                />
              </View>
            </View>

            <View style={[s.field, { flex: 2 }]}>
              <Text style={s.label}>Data</Text>
              <TextInput
                style={s.input}
                value={data}
                onChangeText={setData}
                placeholder="01 de Maio de 2026"
              />
            </View>
          </View>
        </View>

        <View style={s.section}>
          <Text style={s.sectionTitle}>Cliente</Text>

          <View style={s.field}>
            <Text style={s.label}>Nome / Empresa *</Text>
            <TextInput
              style={s.input}
              value={clienteNome}
              onChangeText={setClienteNome}
              placeholder="Nome do cliente ou empresa"
            />
          </View>

          <View style={s.field}>
            <Text style={s.label}>Endereço</Text>
            <TextInput
              style={s.input}
              value={clienteEndereco}
              onChangeText={setClienteEndereco}
              placeholder="Rua, número, localidade"
            />
          </View>

          <View style={s.field}>
            <Text style={s.label}>Código Postal / Cidade</Text>
            <TextInput
              style={s.input}
              value={clientePostal}
              onChangeText={setClientePostal}
              placeholder="0000-000 Cidade"
            />
          </View>
        </View>

        <View style={s.section}>
          <View style={s.sectionHeader}>
            <Text style={s.sectionTitle}>Descrição dos Trabalhos</Text>
            <Text style={s.sectionCount}>{trabalhos.length}/12</Text>
          </View>

          {trabalhos.map((item, i) => (
            <View key={item.id} style={s.itemRow}>
              <View style={s.itemNum}>
                <Text style={s.itemNumText}>{i + 1}</Text>
              </View>
              <TextInput
                style={[s.input, s.itemInput]}
                value={item.descricao}
                onChangeText={(v) => updateItem(item.id, v)}
                placeholder={`Trabalho ${i + 1}...`}
                multiline
              />
              {trabalhos.length > 1 && (
                <TouchableOpacity
                  onPress={() => removeItem(item.id)}
                  style={s.removeBtn}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Ionicons name="close-circle-outline" size={20} color={colors.danger} />
                </TouchableOpacity>
              )}
            </View>
          ))}

          {trabalhos.length < 12 && (
            <TouchableOpacity style={s.addBtn} onPress={addItem} activeOpacity={0.7}>
              <Ionicons name="add-circle-outline" size={18} color={colors.primary} />
              <Text style={s.addBtnText}>Adicionar trabalho</Text>
            </TouchableOpacity>
          )}
        </View>

        <View style={s.section}>
          <Text style={s.sectionTitle}>Valores</Text>
          <View style={s.field}>
            <Text style={s.label}>Total (sem IVA)</Text>
            <View style={s.currencyRow}>
              <TextInput
                style={[s.input, { flex: 1 }]}
                value={valorTotal}
                onChangeText={setValorTotal}
                placeholder="1.500,00"
                keyboardType="decimal-pad"
              />
              <Text style={s.currency}>EUR</Text>
            </View>
          </View>
        </View>

        <View style={s.section}>
          <Text style={s.sectionTitle}>Condições</Text>

          <View style={s.field}>
            <Text style={s.label}>Prazo de Conclusão</Text>
            <TextInput
              style={s.input}
              value={prazo}
              onChangeText={setPrazo}
              placeholder="Ex: 7 Dias"
            />
          </View>

          <View style={s.field}>
            <Text style={s.label}>Garantia</Text>
            <TextInput
              style={s.input}
              value={garantia}
              onChangeText={setGarantia}
              placeholder="Ex: 3 Anos"
            />
          </View>

          <View style={s.field}>
            <Text style={s.label}>Pagamento</Text>
            <TextInput
              style={[s.input, s.multiline]}
              value={pagamento}
              onChangeText={setPagamento}
              placeholder="Condições de pagamento..."
              multiline
              numberOfLines={3}
            />
          </View>
        </View>

        <View style={s.section}>
          <Text style={s.sectionTitle}>Notas</Text>
          <TextInput
            style={[s.input, s.multiline, { minHeight: 90 }]}
            value={notas}
            onChangeText={setNotas}
            placeholder="Notas adicionais..."
            multiline
            numberOfLines={4}
          />
        </View>

        <TouchableOpacity
          style={[s.pdfBtn, generating && s.pdfBtnDisabled]}
          onPress={gerarPDF}
          activeOpacity={0.8}
          disabled={generating}
        >
          {generating ? (
            <ActivityIndicator color="#fff" size="small" />
          ) : (
            <Ionicons name="document-text-outline" size={20} color="#fff" />
          )}
          <Text style={s.pdfBtnText}>
            {generating ? 'A gerar PDF...' : 'Gerar e Partilhar PDF'}
          </Text>
        </TouchableOpacity>

        <View style={{ height: 24 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const GOLD = '#EFC049';
const PRIMARY = colors.primary;
const DANGER = colors.danger ?? '#E53E3E';

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  scroll: { flex: 1 },
  content: { padding: 16, paddingBottom: 32 },

  section: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 2,
  },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  sectionTitle: { fontSize: 14, fontWeight: '700', color: PRIMARY, marginBottom: 12 },
  sectionCount: { fontSize: 12, color: colors.textSecondary },

  row: { flexDirection: 'row', gap: 12 },
  field: { marginBottom: 10 },
  label: { fontSize: 12, fontWeight: '600', color: colors.textSecondary, marginBottom: 6 },

  input: {
    borderWidth: 1,
    borderColor: colors.border ?? '#DDE1E7',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: Platform.OS === 'ios' ? 10 : 8,
    fontSize: 14,
    color: colors.text ?? '#111',
    backgroundColor: '#FAFBFC',
  },
  inputSmall: { flex: 1, textAlign: 'center' },
  multiline: { textAlignVertical: 'top', paddingTop: 10 },

  numberRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  slash: { fontSize: 18, fontWeight: '700', color: PRIMARY, marginHorizontal: 2 },
  currencyRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  currency: { fontSize: 13, fontWeight: '700', color: PRIMARY },

  itemRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginBottom: 8 },
  itemNum: {
    width: 28,
    height: 28,
    borderRadius: 6,
    backgroundColor: GOLD,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
    flexShrink: 0,
  },
  itemNumText: { fontSize: 12, fontWeight: '700', color: '#fff' },
  itemInput: { flex: 1, minHeight: 40 },
  removeBtn: { paddingTop: 8 },

  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 4,
    marginTop: 4,
  },
  addBtnText: { fontSize: 14, color: PRIMARY, fontWeight: '600' },

  pdfBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: PRIMARY,
    borderRadius: 12,
    paddingVertical: 16,
    marginTop: 8,
    shadowColor: PRIMARY,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 6,
  },
  pdfBtnDisabled: { opacity: 0.6 },
  pdfBtnText: { fontSize: 16, fontWeight: '700', color: '#fff' },
});
