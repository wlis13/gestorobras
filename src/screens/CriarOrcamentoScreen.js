import React, { useEffect, useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, ScrollView, FlatList,
  StyleSheet, Alert, ActivityIndicator, Platform, Modal, KeyboardAvoidingView,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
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

const NOTAS_MAX = 300;
const PAGAMENTO_MAX = 120;
const UNITS = ['Dias', 'Semanas', 'Meses'];
const BUDGET_OPTIONS = Array.from({ length: 999 }, (_, i) => String(i + 1).padStart(3, '0'));
const BUDGET_SEQUENCE_KEY = '@gestor_obras:budget_sequence_by_year';
const DEFAULT_NEXT_BUDGET_NUMBER = 5;

// #E9BD50 → rgb(233/255, 189/255, 80/255)
const GOLD_RGB = rgb(0.914, 0.741, 0.314);

const clean = (value) => String(value ?? '').trim();

const onlyDigits = (value) => String(value ?? '').replace(/\D/g, '');

const padBudgetNumber = (value) => {
  const digits = onlyDigits(value).slice(0, 3);
  return digits ? digits.padStart(3, '0') : '';
};

const parseBudgetNumber = (value) => {
  const parsed = parseInt(onlyDigits(value), 10);
  return Number.isFinite(parsed) ? parsed : 0;
};

const readBudgetSequence = async () => {
  try {
    const raw = await AsyncStorage.getItem(BUDGET_SEQUENCE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
};

const getNextBudgetNumberForYear = async (year) => {
  const sequence = await readBudgetSequence();
  const lastNumber = parseBudgetNumber(sequence[year]);
  const defaultNextNumber = year === currentYear() ? DEFAULT_NEXT_BUDGET_NUMBER : 1;
  const nextNumber = lastNumber > 0 ? lastNumber + 1 : defaultNextNumber;
  return String(Math.min(nextNumber, 999)).padStart(3, '0');
};

const saveLastBudgetNumberForYear = async (year, number) => {
  const parsedNumber = parseBudgetNumber(number);
  if (!year || parsedNumber <= 0) return;

  const sequence = await readBudgetSequence();
  const currentLast = parseBudgetNumber(sequence[year]);
  sequence[year] = String(Math.max(currentLast, parsedNumber)).padStart(3, '0');
  await AsyncStorage.setItem(BUDGET_SEQUENCE_KEY, JSON.stringify(sequence));
};

const formatPostalCode = (value) => {
  const digits = onlyDigits(value).slice(0, 7);
  if (digits.length <= 4) return digits;
  return `${digits.slice(0, 4)}-${digits.slice(4)}`;
};

const formatMoneyInput = (value) => {
  const digits = onlyDigits(value).slice(0, 10);
  if (!digits) return '';
  const cents = digits.padStart(3, '0');
  const integerPart = cents.slice(0, -2).replace(/^0+(?=\d)/, '') || '0';
  const decimalPart = cents.slice(-2);
  const grouped = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${grouped},${decimalPart}`;
};

const buildAddress = ({ rua, numero, localidade }) =>
  [clean(rua), clean(numero) && `nº ${clean(numero)}`, clean(localidade)]
    .filter(Boolean)
    .join(', ');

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


const drawText = (page, text, options) => {
  if (!clean(text)) return;
  page.drawText(String(text), options);
};

const fitText = (text, font, size, maxWidth) => {
  let s = String(text || '');
  while (s.length > 0 && font.widthOfTextAtSize(s, size) > maxWidth) {
    s = s.slice(0, -1);
  }
  return s;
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
      // Truncate a single word that would be wider than maxWidth on its own
      let w = word;
      while (w.length > 0 && font.widthOfTextAtSize(w, size) > maxWidth) {
        w = w.slice(0, -1);
      }
      const next = line ? `${line} ${w}` : w;
      if (font.widthOfTextAtSize(next, size) <= maxWidth) {
        line = next;
      } else {
        if (line) lines.push(line);
        line = w;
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

  // ── Strategy ────────────────────────────────────────────────────────────────
  // PDF templates often store editable values as AcroForm fields. Those fields
  // are rendered by the viewer in a separate layer — ABOVE all page content —
  // so white cover rectangles drawn on the page never hide them.
  //
  // Fix (two-step):
  //   1. Load the template, wipe every text field's value, then flatten()
  //      → fields become empty regions merged into the page content stream.
  //   2. Embed the flattened template as an XObject background in a new PDF,
  //      then draw white covers + new text on top (guaranteed z-order win).
  // ────────────────────────────────────────────────────────────────────────────

  // Step 1 — erase all AcroForm field values, then flatten into page content
  const templateDoc = await PDFDocument.load(templateBase64);
  try {
    const templateForm = templateDoc.getForm();
    templateForm.getFields().forEach((field) => {
      try { templateForm.getTextField(field.getName()).setText(''); } catch (_) {}
    });
    templateForm.flatten();
  } catch (_) {}

  // Step 2 — fresh PDF: template is XObject background, covers + text are on top
  const pdfDoc = await PDFDocument.create();
  pdfDoc.registerFontkit(fontkit);

  const [embeddedTemplate] = await pdfDoc.embedPdf(templateDoc, [0]);
  const { width, height } = templateDoc.getPage(0).getSize();
  const page = pdfDoc.addPage([width, height]);

  // Background at z-order 0
  page.drawPage(embeddedTemplate, { x: 0, y: 0, width, height });

  const regular = await pdfDoc.embedFont(regularFontBase64);
  const bold    = await pdfDoc.embedFont(boldFontBase64);

  // ── Cover rectangles ────────────────────────────────────────────────────────
  // Each outer rect defines the template's box area. We fill only the interior
  // (inset by COVER_INSET on all sides) so the template's border lines remain
  // fully visible and are never painted over by the white fill.
  const COVER_INSET = 4;
  const coverRects = [
    { x: 645,  y: 1740, width: 250,  height: 95  }, // orçamento number
    { x: 1325, y: 1740, width: 430,  height: 95  }, // date
    { x: 375,  y: 1382, width: 1040, height: 245 }, // client area
    { x: 287,  y: 475,  width: 635,  height: 680 }, // work items
    // These are deliberately tight: they erase only the example values, not
    // the rectangle borders, divider lines, icons, or condition labels.
    { x: 1448, y: 898,  width: 156,  height: 44  }, // valor amount
    { x: 1126, y: 674,  width: 520,  height: 42  }, // prazo value
    { x: 1126, y: 576,  width: 520,  height: 42  }, // garantia value
    { x: 1126, y: 446,  width: 520,  height: 82  }, // pagamento value
    { x: 290,  y: 205,  width: 1295, height: 130 }, // notas
  ];
  coverRects.forEach(({ x, y, width, height }) =>
    page.drawRectangle({
      x: x + COVER_INSET,
      y: y + COVER_INSET,
      width:  width  - COVER_INSET * 2,
      height: height - COVER_INSET * 2,
      color:  WHITE,
    })
  );

  // ── Text — drawn last, guaranteed on top ─────────────────────────────────
  // Every single-line field is passed through fitText so the rendered text
  // never extends past the right edge of its box.

  // right boundaries (outer_x + outer_width - COVER_INSET):
  const numRight     = 645  + 250  - COVER_INSET; // 891
  const dateRight    = 1325 + 430  - COVER_INSET; // 1751
  const clientRight  = 375  + 1040 - COVER_INSET; // 1411
  const condRight    = 1646;                       // right edge inside condition text area
  const valorTextX   = 1454;                       // same start as the original value
  const valorRight   = 1600;                       // right edge of the original value area

  const numberText = fitText(formatBudgetNumber(form.numero, form.ano), bold,    46, numRight  - 645);
  const dateText   = fitText(clean(form.data) || todayPT(),             bold,    36, dateRight - 1335);

  drawText(page, numberText, { x: 645,  y: 1775, size: 46, font: bold,    color: BLUE });
  drawText(page, dateText,   { x: 1335, y: 1775, size: 36, font: bold,    color: BLUE });

  drawText(page, 'Cliente:',
    { x: 382, y: 1580, size: 26, font: bold, color: GOLD_RGB });
  drawText(page, fitText(clean(form.clienteNome),     bold,    38, clientRight - 382),
    { x: 382, y: 1520, size: 38, font: bold,    color: BLACK });
  drawText(page, fitText(clean(form.clienteEndereco), regular, 31, clientRight - 382),
    { x: 382, y: 1435, size: 31, font: regular, color: BLACK });
  drawText(page, fitText(clean(form.clientePostal),   regular, 31, clientRight - 382),
    { x: 382, y: 1372, size: 31, font: regular, color: BLACK });

  const workItems = form.trabalhos
    .map((item) => clean(item.descricao))
    .filter(Boolean)
    .slice(0, 12);
  const workMaxW = (287 + 635 - COVER_INSET) - 290; // 628
  const workY = [1072, 1020, 968, 916, 864, 812, 760, 708, 656, 604, 552, 500];
  workItems.forEach((description, index) => {
    drawWrappedText(page, description, {
      x: 290, y: workY[index],
      maxWidth: workMaxW, size: 30, lineHeight: 34,
      font: regular, color: BLACK, maxLines: 2,
    });
  });

  const rawTotal   = formatCurrency(form.valorTotal);
  const totalSize  = 22;
  const totalFit   = fitText(rawTotal, bold, totalSize, valorRight - valorTextX);
  drawText(page, totalFit, { x: valorTextX, y: 912, size: totalSize, font: bold, color: BLUE });

  const condTextX = 1134;
  const condMaxW = condRight - condTextX;
  drawText(page, fitText(clean(form.prazo),    regular, 24, condMaxW), { x: condTextX, y: 681, size: 24, font: regular, color: BLACK });
  drawText(page, fitText(clean(form.garantia), regular, 24, condMaxW), { x: condTextX, y: 583, size: 24, font: regular, color: BLACK });
  drawWrappedText(page, clean(form.pagamento), {
    x: condTextX, y: 485,
    maxWidth: condMaxW, size: 24, lineHeight: 31,
    font: regular, color: BLACK, maxLines: 2,
  });

  const notesMaxW = (290 + 1295 - COVER_INSET) - 333; // 1248
  const noteLines = wrapText(clean(form.notas), regular, 24, notesMaxW).slice(0, 3);
  noteLines.forEach((line, index) => {
    drawText(page, '•',  { x: 308, y: 296 - index * 34, size: 28, font: regular, color: BLACK });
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
  const [budgetModalVisible, setBudgetModalVisible] = useState(false);
  const [addressModalVisible, setAddressModalVisible] = useState(false);
  const [notesModalVisible, setNotesModalVisible] = useState(false);

  const [numero, setNumero] = useState('');
  const [ano, setAno] = useState(currentYear());
  const [data, setData] = useState(todayPT());
  const [clienteNome, setClienteNome] = useState('');
  const [rua, setRua] = useState('');
  const [numeroPorta, setNumeroPorta] = useState('');
  const [localidade, setLocalidade] = useState('');
  const [clienteEndereco, setClienteEndereco] = useState('');
  const [clientePostal, setClientePostal] = useState('');
  const [trabalhos, setTrabalhos] = useState([newItem('1')]);
  const [valorTotal, setValorTotal] = useState('');
  const [prazoNum,  setPrazoNum]  = useState('7');
  const [prazoUnit, setPrazoUnit] = useState('Dias');
  const [garantiaNum,  setGarantiaNum]  = useState('12');
  const [garantiaUnit, setGarantiaUnit] = useState('Meses');
  const [pagamento, setPagamento] = useState(
    '50% na adjudicação da proposta e 50% no final dos trabalhos.'
  );
  const [notas, setNotas] = useState(
    'O presente orçamento inclui todos os materiais e mão de obra necessário pra a execução dos trabalhos descritos.\n' +
    'Qualquer trabalho adicional será previamente orçamentado e aprovado pelo cliente.\n' +
    'Este orçamento é válido por 30 dias.'
  );

  useEffect(() => {
    let mounted = true;

    async function loadNextBudgetNumber() {
      const nextNumber = await getNextBudgetNumberForYear(ano || currentYear());
      if (mounted) setNumero(nextNumber);
    }

    loadNextBudgetNumber();
    return () => {
      mounted = false;
    };
  }, [ano]);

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

  const updateBudgetNumber = (value) => {
    setNumero(onlyDigits(value).slice(0, 3));
  };

  const normalizeBudgetNumber = () => {
    setNumero((prev) => padBudgetNumber(prev));
  };

  const saveAddress = () => {
    setClienteEndereco(buildAddress({ rua, numero: numeroPorta, localidade }));
    setAddressModalVisible(false);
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
        prazo: `${prazoNum || '0'} ${prazoUnit}`,
        garantia: `${garantiaNum || '0'} ${garantiaUnit}`,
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

      await saveLastBudgetNumberForYear(ano || currentYear(), numero);
      const nextNumber = await getNextBudgetNumberForYear(ano || currentYear());
      setNumero(nextNumber);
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
            <View style={[s.field, s.budgetNumberField]}>
              <Text style={s.label}>Orçamento Nº</Text>
              <View style={s.numberRow}>
                <View style={[s.input, s.budgetNumberInputWrap]}>
                  <TextInput
                    style={s.budgetNumberInput}
                    value={numero}
                    onChangeText={updateBudgetNumber}
                    onBlur={normalizeBudgetNumber}
                    keyboardType="numeric"
                    maxLength={3}
                    placeholder="001"
                  />
                  <TouchableOpacity
                    style={s.budgetPickerBtn}
                    onPress={() => setBudgetModalVisible(true)}
                    activeOpacity={0.75}
                  >
                    <Ionicons name="chevron-down-outline" size={16} color={colors.textSecondary} />
                  </TouchableOpacity>
                </View>
                <Text style={s.slash}>/</Text>
                <TextInput
                  style={[s.input, s.yearInput]}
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
                maxLength={30}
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
              maxLength={50}
            />
          </View>

          <View style={s.field}>
            <Text style={s.label}>Endereço</Text>
            <TouchableOpacity
              style={[s.input, s.touchInput]}
              onPress={() => setAddressModalVisible(true)}
              activeOpacity={0.75}
            >
              <Text style={[s.touchInputText, !clienteEndereco && s.placeholderText]}>
                {clienteEndereco || 'Rua, número, localidade'}
              </Text>
              <Ionicons name="create-outline" size={18} color={PRIMARY} />
            </TouchableOpacity>
          </View>

          <View style={s.field}>
            <Text style={s.label}>Código Postal / Cidade</Text>
            <TextInput
              style={s.input}
              value={clientePostal}
              onChangeText={(v) => setClientePostal(formatPostalCode(v))}
              placeholder="0000-000"
              keyboardType="numeric"
              maxLength={8}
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
                maxLength={75}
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
                onChangeText={(v) => setValorTotal(formatMoneyInput(v))}
                placeholder="1.500,00"
                keyboardType="numeric"
                maxLength={15}
              />
              <Text style={s.currency}>EUR</Text>
            </View>
          </View>
        </View>

        <View style={s.section}>
          <Text style={s.sectionTitle}>Condições</Text>

          <View style={s.field}>
            <Text style={s.label}>Prazo de Conclusão</Text>
            <View style={s.numUnitRow}>
              <TextInput
                style={[s.input, s.numInput]}
                value={prazoNum}
                onChangeText={(v) => setPrazoNum(v.replace(/\D/g, '').slice(0, 3))}
                keyboardType="numeric"
                maxLength={3}
                placeholder="0"
              />
              {UNITS.map((u) => (
                <TouchableOpacity
                  key={u}
                  style={[s.unitBtn, prazoUnit === u && s.unitBtnActive]}
                  onPress={() => setPrazoUnit(u)}
                  activeOpacity={0.75}
                >
                  <Text style={[s.unitBtnText, prazoUnit === u && s.unitBtnTextActive]}>{u}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          <View style={s.field}>
            <Text style={s.label}>Garantia</Text>
            <View style={s.numUnitRow}>
              <TextInput
                style={[s.input, s.numInput]}
                value={garantiaNum}
                onChangeText={(v) => setGarantiaNum(v.replace(/\D/g, '').slice(0, 3))}
                keyboardType="numeric"
                maxLength={3}
                placeholder="0"
              />
              {UNITS.map((u) => (
                <TouchableOpacity
                  key={u}
                  style={[s.unitBtn, garantiaUnit === u && s.unitBtnActive]}
                  onPress={() => setGarantiaUnit(u)}
                  activeOpacity={0.75}
                >
                  <Text style={[s.unitBtnText, garantiaUnit === u && s.unitBtnTextActive]}>{u}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          <View style={s.field}>
            <View style={s.labelRow}>
              <Text style={s.label}>Pagamento</Text>
              <Text style={[s.charCount, pagamento.length >= PAGAMENTO_MAX && s.sectionCountLimit]}>
                {pagamento.length}/{PAGAMENTO_MAX}
              </Text>
            </View>
            <TextInput
              style={[s.input, s.multiline]}
              value={pagamento}
              onChangeText={(v) => setPagamento(v.slice(0, PAGAMENTO_MAX))}
              placeholder="Condições de pagamento..."
              multiline
              numberOfLines={3}
              maxLength={PAGAMENTO_MAX}
            />
          </View>
        </View>

        <View style={s.section}>
          <View style={s.sectionHeader}>
            <Text style={s.sectionTitle}>Notas</Text>
            <Text style={[s.sectionCount, notas.length >= NOTAS_MAX && s.sectionCountLimit]}>
              {notas.length}/{NOTAS_MAX}
            </Text>
          </View>
          <TouchableOpacity
            style={[s.input, s.multiline, s.notesPreview]}
            onPress={() => setNotesModalVisible(true)}
            activeOpacity={0.75}
          >
            <Text style={[s.notesPreviewText, !notas && s.placeholderText]} numberOfLines={4}>
              {notas || 'Notas adicionais...'}
            </Text>
          </TouchableOpacity>
          {notas.length >= NOTAS_MAX && (
            <Text style={s.limitWarning}>Limite máximo atingido.</Text>
          )}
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

      <Modal
        visible={budgetModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setBudgetModalVisible(false)}
      >
        <View style={s.modalBackdrop}>
          <View style={s.modalCard}>
            <View style={s.modalHeader}>
              <Text style={s.modalTitle}>Orçamento Nº</Text>
              <TouchableOpacity onPress={() => setBudgetModalVisible(false)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <Ionicons name="close-outline" size={24} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
            <Text style={s.pickerCurrent}>{numero || '001'}</Text>
            <FlatList
              data={BUDGET_OPTIONS}
              horizontal
              showsHorizontalScrollIndicator={false}
              keyExtractor={(item) => item}
              contentContainerStyle={s.budgetPickerContent}
              initialScrollIndex={Math.max(0, (parseInt(numero || '1', 10) || 1) - 3)}
              getItemLayout={(_, index) => ({ length: 68, offset: 68 * index, index })}
              onScrollToIndexFailed={() => {}}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={[s.budgetOption, numero === item && s.budgetOptionActive]}
                  onPress={() => {
                    setNumero(item);
                    setBudgetModalVisible(false);
                  }}
                  activeOpacity={0.75}
                >
                  <Text style={[s.budgetOptionText, numero === item && s.budgetOptionTextActive]}>
                    {item}
                  </Text>
                </TouchableOpacity>
              )}
            />
          </View>
        </View>
      </Modal>

      <Modal
        visible={addressModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setAddressModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={s.modalBackdropTop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={s.modalCard}>
            <View style={s.modalHeader}>
              <Text style={s.modalTitle}>Endereço</Text>
              <TouchableOpacity onPress={() => setAddressModalVisible(false)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <Ionicons name="close-outline" size={24} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <View style={s.field}>
              <Text style={s.label}>Rua</Text>
              <TextInput
                style={s.input}
                value={rua}
                onChangeText={setRua}
                placeholder="Nome da rua"
                maxLength={45}
              />
            </View>
            <View style={s.field}>
              <Text style={s.label}>Número</Text>
              <TextInput
                style={s.input}
                value={numeroPorta}
                onChangeText={(v) => setNumeroPorta(onlyDigits(v).slice(0, 6))}
                placeholder="Número"
                keyboardType="numeric"
                maxLength={6}
              />
            </View>
            <View style={s.field}>
              <Text style={s.label}>Localidade</Text>
              <TextInput
                style={s.input}
                value={localidade}
                onChangeText={setLocalidade}
                placeholder="Localidade"
                maxLength={35}
              />
            </View>

            <TouchableOpacity style={s.modalPrimaryBtn} onPress={saveAddress} activeOpacity={0.8}>
              <Text style={s.modalPrimaryBtnText}>Guardar endereço</Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal
        visible={notesModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setNotesModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={s.modalBackdropTop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={s.modalCard}>
            <View style={s.modalHeader}>
              <Text style={s.modalTitle}>Notas</Text>
              <Text style={[s.sectionCount, notas.length >= NOTAS_MAX && s.sectionCountLimit]}>
                {notas.length}/{NOTAS_MAX}
              </Text>
            </View>
            <TextInput
              style={[s.input, s.notesModalInput]}
              value={notas}
              onChangeText={(v) => setNotas(v.slice(0, NOTAS_MAX))}
              placeholder="Notas adicionais..."
              multiline
              autoFocus
              maxLength={NOTAS_MAX}
            />
            <TouchableOpacity style={s.modalPrimaryBtn} onPress={() => setNotesModalVisible(false)} activeOpacity={0.8}>
              <Text style={s.modalPrimaryBtnText}>Concluir</Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>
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
  sectionCountLimit: { color: colors.danger ?? '#E53E3E', fontWeight: '700' },
  limitWarning: { fontSize: 11, color: colors.danger ?? '#E53E3E', marginTop: 4 },

  row: { flexDirection: 'row', gap: 12 },
  field: { marginBottom: 10 },
  budgetNumberField: { width: 156, marginBottom: 10 },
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
  yearInput: { width: 66, textAlign: 'center' },
  budgetNumberInputWrap: {
    width: 74,
    minHeight: 40,
    paddingHorizontal: 8,
    paddingVertical: 0,
    flexDirection: 'row',
    alignItems: 'center',
  },
  budgetNumberInput: {
    flex: 1,
    height: 40,
    padding: 0,
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '700',
    color: colors.text ?? '#111',
  },
  budgetPickerBtn: {
    width: 20,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  multiline: { textAlignVertical: 'top', paddingTop: 10 },
  selectInput: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  selectInputText: { fontSize: 14, fontWeight: '600', color: colors.text ?? '#111' },
  placeholderText: { color: colors.textSecondary ?? '#888', fontWeight: '400' },
  touchInput: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  touchInputText: { flex: 1, fontSize: 14, color: colors.text ?? '#111' },
  notesPreview: { minHeight: 90 },
  notesPreviewText: { fontSize: 14, lineHeight: 20, color: colors.text ?? '#111' },

  numberRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  slash: { fontSize: 18, fontWeight: '700', color: PRIMARY, marginHorizontal: 2 },
  currencyRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  currency: { fontSize: 13, fontWeight: '700', color: PRIMARY },

  // Number + unit selector (Prazo / Garantia)
  numUnitRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  numInput: { width: 64, textAlign: 'center' },
  unitBtn: {
    flex: 1,
    paddingVertical: Platform.OS === 'ios' ? 10 : 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border ?? '#DDE1E7',
    alignItems: 'center',
    backgroundColor: '#FAFBFC',
  },
  unitBtnActive: {
    backgroundColor: PRIMARY,
    borderColor: PRIMARY,
  },
  unitBtnText: { fontSize: 13, fontWeight: '600', color: colors.textSecondary ?? '#888' },
  unitBtnTextActive: { color: '#fff' },

  // Inline label + char counter row
  labelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  charCount: { fontSize: 11, color: colors.textSecondary ?? '#888' },

  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: 18,
  },
  modalBackdropTop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-start',
    padding: 18,
    paddingTop: Platform.OS === 'ios' ? 70 : 36,
  },
  modalCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.18,
    shadowRadius: 12,
    elevation: 8,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  modalTitle: { fontSize: 16, fontWeight: '700', color: PRIMARY },
  pickerCurrent: {
    alignSelf: 'center',
    minWidth: 96,
    textAlign: 'center',
    fontSize: 28,
    fontWeight: '800',
    color: PRIMARY,
    marginBottom: 14,
  },
  budgetPickerContent: {
    paddingHorizontal: 4,
    paddingVertical: 4,
    gap: 8,
  },
  budgetOption: {
    width: 60,
    minHeight: 48,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border ?? '#DDE1E7',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FAFBFC',
  },
  budgetOptionActive: { backgroundColor: PRIMARY, borderColor: PRIMARY },
  budgetOptionText: { fontSize: 13, fontWeight: '700', color: colors.text ?? '#111' },
  budgetOptionTextActive: { color: '#fff' },
  modalPrimaryBtn: {
    backgroundColor: PRIMARY,
    borderRadius: 10,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 6,
  },
  modalPrimaryBtnText: { color: '#fff', fontSize: 14, fontWeight: '700' },
  notesModalInput: {
    minHeight: 180,
    maxHeight: 240,
    textAlignVertical: 'top',
    marginBottom: 12,
  },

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
