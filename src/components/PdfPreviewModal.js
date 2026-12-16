// src/components/PdfPreviewModal.js
//
// Prévia fiel do PDF: o documento é renderizado como uma folha A4 de
// verdade (595 x 842, as mesmas dimensões em pontos usadas na geração
// do PDF) e apenas escalado proporcionalmente para caber na largura
// da tela. Assim fontes, logo, tabelas e espaçamentos ficam nas
// mesmas proporções do PDF final, sem o refluxo/ampliação que acontecia
// quando o HTML era renderizado na largura do celular (~390px).
//
// O zoom por pinça aproxima a folha sem refazer o layout.
import React, { useMemo } from 'react';
import { Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { WebView } from 'react-native-webview';
import { colors } from '../styles/globalStyles';

// A4 em pontos (72dpi): é a largura para a qual os layouts de orçamento
// foram desenhados e a usada em generatePDF/printToFileAsync.
export const A4_PAGE_WIDTH = 595;
export const A4_PAGE_HEIGHT = 842;
// Respiro cinza ao redor da folha, como num visualizador de PDF.
const PAGE_GUTTER = 14;

const toPx = (value, unit) => {
  const amount = Number.parseFloat(value);
  if (!Number.isFinite(amount)) return 0;
  if (unit === 'mm') return (amount * 72) / 25.4;
  if (unit === 'cm') return (amount * 72) / 2.54;
  if (unit === 'in') return amount * 72;
  if (unit === 'pt') return amount;
  return amount; // px
};

// Lê a margem vertical do @page do documento (ex.: Corporativo Moderno
// usa margin: 12mm 0) para a folha da prévia começar/terminar com o
// mesmo respiro da página impressa. Sem @page, margem zero.
const pageVerticalMarginPx = (html) => {
  const pageRule = /@page\s*\{([^}]*)\}/i.exec(html || '');
  if (!pageRule) return 0;
  const margin = /margin\s*:\s*([^;]+);?/i.exec(pageRule[1]);
  if (!margin) return 0;
  const first = /(-?[\d.]+)\s*(mm|cm|in|pt|px)?/i.exec(margin[1].trim());
  if (!first) return 0;
  return Math.max(0, Math.round(toPx(first[1], (first[2] || 'px').toLowerCase())));
};

// Envolve o HTML final do documento (o mesmo que gera o PDF) numa
// folha A4 fixa sobre fundo cinza. Não altera o conteúdo nem o PDF:
// só a forma de exibir na prévia.
export function buildA4PreviewHtml(html) {
  if (!html) return '';
  const viewportWidth = A4_PAGE_WIDTH + PAGE_GUTTER * 2;
  const pageMargin = pageVerticalMarginPx(html);
  const pagePadding =
    pageMargin > 0
      ? `padding-top:${pageMargin}px !important;padding-bottom:${pageMargin}px !important;`
      : '';

  const previewCss = `<style id="a4-preview">
    html {
      background: #525659 !important;
      -webkit-text-size-adjust: 100%;
      text-size-adjust: 100%;
    }
    body {
      width: ${A4_PAGE_WIDTH}px !important;
      max-width: ${A4_PAGE_WIDTH}px !important;
      min-height: ${A4_PAGE_HEIGHT}px;
      margin: ${PAGE_GUTTER}px auto !important;
      box-sizing: border-box;
      position: relative;
      box-shadow: 0 2px 14px rgba(0, 0, 0, 0.5);
      -webkit-text-size-adjust: 100%;
      text-size-adjust: 100%;
      ${pagePadding}
    }
    /* Linha de quebra a cada página A4, para ver onde a folha vira. */
    body::after {
      content: '';
      position: absolute;
      inset: 0;
      pointer-events: none;
      background: repeating-linear-gradient(
        to bottom,
        transparent 0,
        transparent ${A4_PAGE_HEIGHT - 1}px,
        rgba(82, 86, 89, 0.55) ${A4_PAGE_HEIGHT - 1}px,
        rgba(82, 86, 89, 0.55) ${A4_PAGE_HEIGHT}px
      );
    }
  </style>`;

  // Viewport com a largura da folha (+ respiro): a WebView escala a
  // página inteira para a tela em vez de refluir o layout no celular.
  const viewport = `<meta name="viewport" content="width=${viewportWidth}">`;
  let result = String(html).replace(
    /<meta[^>]*name=["']viewport["'][^>]*>/i,
    viewport
  );
  if (!result.includes(viewport)) {
    result = result.includes('</head>')
      ? result.replace('</head>', `${viewport}</head>`)
      : `${viewport}${result}`;
  }
  // CSS da prévia por último, para vencer o CSS de página do documento.
  result = result.includes('</head>')
    ? result.replace('</head>', `${previewCss}</head>`)
    : `${previewCss}${result}`;
  return result;
}

export default function PdfPreviewModal({
  visible,
  title,
  subtitle,
  html,
  onClose,
  primaryColor,
}) {
  const previewHtml = useMemo(
    () => (visible ? buildA4PreviewHtml(html) : ''),
    [visible, html]
  );

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <View style={styles.headerText}>
            <Text style={styles.title}>{title}</Text>
            {subtitle ? (
              <Text style={styles.subtitle} numberOfLines={1}>
                {subtitle}
              </Text>
            ) : null}
          </View>
          <TouchableOpacity
            style={[styles.closeBtn, { backgroundColor: primaryColor }]}
            onPress={onClose}
            activeOpacity={0.8}
            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          >
            <Ionicons name="close-outline" size={20} color="#fff" />
            <Text style={styles.closeText}>Fechar</Text>
          </TouchableOpacity>
        </View>
        {previewHtml ? (
          <WebView
            originWhitelist={['*']}
            source={{ html: previewHtml }}
            style={styles.webView}
            scalesPageToFit
            setBuiltInZoomControls
            setDisplayZoomControls={false}
            textZoom={100}
            showsVerticalScrollIndicator
          />
        ) : null}
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#525659' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border ?? '#DDE1E7',
    backgroundColor: '#fff',
  },
  headerText: { flex: 1 },
  title: { fontSize: 17, fontWeight: '800', color: colors.text ?? '#111' },
  subtitle: { fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  closeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  closeText: { fontSize: 14, fontWeight: '700', color: '#fff' },
  webView: { flex: 1, backgroundColor: '#525659' },
});
