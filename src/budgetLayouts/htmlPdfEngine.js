import { generatePDF } from 'react-native-html-to-pdf';
import {
  clean,
  escapeHtml,
  formatBudgetNumber,
  formatCurrency,
  loadTextAsset,
  nl2br,
  todayPT,
} from './utils';

const COMPANY = {
  name: 'GRUPO BSS',
  legalName: 'Genuíno Chão Lda',
  address: 'Rua Costa Azul, Casal Henrique nº1',
  postal: '2970-643 Sesimbra',
  site: 'www.grupobss.pt',
  email: 'geral@grupobss.pt',
  phone: '934654132',
};

const renderList = (items) => {
  const values = (items || [])
    .map((item) => clean(item.descricao))
    .filter(Boolean);

  if (!values.length) return '<p class="empty-value">Sem itens adicionados.</p>';

  return `
    <ul class="item-list">
      ${values.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}
    </ul>
  `;
};

const renderText = (value) => {
  const text = clean(value);
  if (!text) return '';
  return `<div>${nl2br(text)}</div>`;
};

const replacePlaceholders = (template, values) =>
  Object.entries(values).reduce(
    (html, [key, value]) => html.replace(new RegExp(`{{${key}}}`, 'g'), () => value),
    template
  );

const assertTextAssetLoaded = (value, assetName) => {
  if (!clean(value)) {
    throw new Error(`O arquivo ${assetName} não foi carregado para gerar o PDF.`);
  }
};

const assertCssLoaded = (styles) => {
  assertTextAssetLoaded(styles, 'styles.css');
  if (!styles.includes('@page') && !styles.includes('{')) {
    throw new Error('O CSS do layout não foi carregado corretamente para gerar o PDF.');
  }
};

const buildPdfFileName = (budgetNumber) => {
  const safeNumber = clean(budgetNumber).replace(/[^\w-]+/g, '-');
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  return `orcamento-${safeNumber || 'sem-numero'}-${timestamp}`;
};

const toFileUri = (filePath) => {
  if (!filePath) return '';
  return filePath.startsWith('file://') ? filePath : `file://${filePath}`;
};

export async function generateHtmlPdfFromLayout(form, layout) {
  const [template, styles] = await Promise.all([
    loadTextAsset(layout.template),
    loadTextAsset(layout.styles),
  ]);

  assertTextAssetLoaded(template, 'template.html');
  assertCssLoaded(styles);

  const budgetNumber = formatBudgetNumber(form.numero, form.ano);
  const title = clean(form.trabalhos?.[0]?.descricao) || 'Orçamento';
  const html = replacePlaceholders(template, {
    CSS: styles,
    LAYOUT_NAME: escapeHtml(layout.title),
    DOCUMENT_TITLE: escapeHtml(title),
    BUDGET_NUMBER: escapeHtml(budgetNumber),
    DATE: escapeHtml(clean(form.data) || todayPT()),
    COMPANY_NAME: escapeHtml(COMPANY.name),
    COMPANY_LEGAL_NAME: escapeHtml(COMPANY.legalName),
    COMPANY_ADDRESS: escapeHtml(COMPANY.address),
    COMPANY_POSTAL: escapeHtml(COMPANY.postal),
    COMPANY_SITE: escapeHtml(COMPANY.site),
    COMPANY_EMAIL: escapeHtml(COMPANY.email),
    COMPANY_PHONE: escapeHtml(COMPANY.phone),
    CLIENT_NAME: escapeHtml(form.clienteNome),
    CLIENT_ADDRESS: escapeHtml(form.clienteEndereco),
    CLIENT_POSTAL: escapeHtml(form.clientePostal),
    TOTAL: escapeHtml(formatCurrency(form.valorTotal)),
    WORK_ITEMS: renderList(form.trabalhos),
    TOOLS: renderList(form.ferramentas),
    DEADLINE: escapeHtml(form.prazo),
    WARRANTY: escapeHtml(form.garantia),
    PAYMENT: renderText(form.pagamento),
    NOTES: renderText(form.notas),
  });

  const result = await generatePDF({
    html,
    fileName: buildPdfFileName(budgetNumber),
    directory: 'Documents',
    base64: false,
    width: 595,
    height: 842,
  });

  const filePath = result?.filePath;
  if (!filePath) {
    throw new Error('A geração do PDF não retornou o caminho do ficheiro.');
  }

  return toFileUri(filePath);
}
