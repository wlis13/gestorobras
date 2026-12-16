import { generatePDF } from 'react-native-html-to-pdf';
import {
  clean,
  escapeHtml,
  formatBudgetNumber,
  formatCurrency,
  loadAssetAsDataUri,
  loadTextAsset,
  nl2br,
  todayPT,
} from './utils';
import { getPalette, isWorkshopBranch } from '../services/companyService';

// Empresa padrão (fallback). Quando form.company é informado, cada campo
// presente substitui o correspondente abaixo; campos ausentes/vazios usam
// este fallback. Sem form.company, a saída é idêntica à anterior.
const COMPANY = {
  name: 'GRUPO BSS',
  displayName: 'Grupo BSS',
  legalName: 'Genuíno Chão Lda',
  address: 'Rua Costa Azul, Casal Henrique nº1',
  postal: '2970-643 Sesimbra',
  fullAddress: 'Avenida Costa Azul, Casal Henrique, nº 1, 2970-643 Sesimbra',
  site: 'www.grupobss.pt',
  email: 'geral@grupobss.pt',
  phone: '934654132',
  phoneDisplay: '+351 934 654 132',
  tagline: 'Revestimentos e Decorações',
};

const DEFAULT_DOCUMENT_TITLE = 'Orçamento Grupo BSS';

// Logos locais que os templates usavam fixos. Servem de fallback do
// placeholder {{COMPANY_LOGO}} por template (cada layout tinha um logo
// próprio) e são convertidos para data URI por inlineLocalImages.
const DEFAULT_LOGO_PATHS = [
  '../image/logo-BSS.png',
  '../image/Bss-logo-retangular.png',
  '../image/Loco-retangular.png',
];

// Logo local que cada layout usava antes do placeholder {{COMPANY_LOGO}}.
// O layout industrial não tinha logo: sem logo da empresa, continua sem.
const DEFAULT_LOGO_BY_LAYOUT = {
  modern: '../image/Loco-retangular.png',
  premium: '../image/logo-BSS.png',
  industrial: '',
  commercial: '../image/Bss-logo-retangular.png',
  mobile: '../image/logo-BSS.png',
};

const firstClean = (...values) => {
  for (const value of values) {
    const text = clean(value);
    if (text) return text;
  }
  return '';
};

// Aceita form.company nos formatos camelCase e snake_case (ex.: linha do
// Supabase): { name, legalName/legal_name, address, postalCode/postal_code,
// city, phone, email, website/site, logoDataUri, logoUrl/logo_url,
// tagline/slogan, documentTitle }.
const resolveCompany = (form) => {
  const company =
    form?.company && typeof form.company === 'object' ? form.company : null;

  if (!company) {
    return {
      name: COMPANY.name,
      displayName: COMPANY.displayName,
      legalName: COMPANY.legalName,
      address: COMPANY.address,
      postal: COMPANY.postal,
      fullAddress: COMPANY.fullAddress,
      site: COMPANY.site,
      email: COMPANY.email,
      phone: COMPANY.phone,
      phoneDisplay: COMPANY.phoneDisplay,
      tagline: COMPANY.tagline,
      documentTitle: DEFAULT_DOCUMENT_TITLE,
      logoDataUri: '',
      logoUrl: '',
    };
  }

  const name = firstClean(company.name, company.nome);
  const address = firstClean(company.address, company.endereco);
  const postalCode = firstClean(company.postalCode, company.postal_code);
  const city = firstClean(company.city, company.cidade);
  const postal = [postalCode, city].filter(Boolean).join(' ');
  const phone = firstClean(company.phone, company.telefone);

  return {
    name: name || COMPANY.name,
    displayName: name || COMPANY.displayName,
    legalName:
      firstClean(company.legalName, company.legal_name, company.razaoSocial) ||
      COMPANY.legalName,
    address: address || COMPANY.address,
    postal: postal || COMPANY.postal,
    fullAddress:
      [address, postal].filter(Boolean).join(', ') || COMPANY.fullAddress,
    site:
      firstClean(company.website, company.site, company.url) || COMPANY.site,
    email: firstClean(company.email) || COMPANY.email,
    phone: phone || COMPANY.phone,
    phoneDisplay: phone || COMPANY.phoneDisplay,
    tagline:
      firstClean(company.tagline, company.slogan, company.subtitle) ||
      COMPANY.tagline,
    documentTitle:
      firstClean(company.documentTitle, company.document_title) ||
      (name ? `Orçamento ${name}` : DEFAULT_DOCUMENT_TITLE),
    logoDataUri: firstClean(company.logoDataUri, company.logo_data_uri),
    logoUrl: firstClean(company.logoUrl, company.logo_url, company.logo),
  };
};

const isValidLogoDataUri = (value) =>
  /^data:image\/[a-z0-9.+-]+;base64,[a-z0-9+/=\s]+$/i.test(clean(value));

const isHttpUrl = (value) => /^https?:\/\//i.test(clean(value));

const LOGO_FETCH_TIMEOUT_MS = 8000;
const LOGO_MAX_BYTES = 3 * 1024 * 1024;

// Baixa o logo remoto e converte para data URI (fetch + FileReader, ambos
// disponíveis no React Native). Em qualquer falha devolve a URL original,
// que o WebView do PDF tenta carregar direto.
const fetchLogoAsDataUri = async (logoUrl) => {
  if (!isHttpUrl(logoUrl) || typeof fetch !== 'function') return logoUrl;

  try {
    const response = await Promise.race([
      fetch(logoUrl),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error('logo timeout')), LOGO_FETCH_TIMEOUT_MS)
      ),
    ]);
    if (!response?.ok) return logoUrl;

    const blob = await response.blob();
    if (!blob || (blob.type && !blob.type.startsWith('image/'))) return logoUrl;
    if (blob.size && blob.size > LOGO_MAX_BYTES) return logoUrl;
    if (typeof FileReader !== 'function') return logoUrl;

    const dataUri = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error || new Error('logo read'));
      reader.readAsDataURL(blob);
    });

    return isValidLogoDataUri(dataUri) ? clean(dataUri) : logoUrl;
  } catch {
    return logoUrl;
  }
};

// Valor final de {{COMPANY_LOGO}}: data URI da empresa, URL da empresa
// (convertida quando possível) ou o logo local que o template já usava.
const resolveCompanyLogo = async (company, layout, template) => {
  if (isValidLogoDataUri(company.logoDataUri)) return clean(company.logoDataUri);
  if (company.logoUrl) return fetchLogoAsDataUri(company.logoUrl);
  if (layout?.id && layout.id in DEFAULT_LOGO_BY_LAYOUT) {
    return DEFAULT_LOGO_BY_LAYOUT[layout.id];
  }
  return DEFAULT_LOGO_PATHS.find((path) => template.includes(path)) || '';
};

// Remove <img> cujo src ficou vazio (ex.: layout industrial sem logo da
// empresa), para não aparecer ícone de imagem quebrada no PDF.
const removeEmptyLogoImages = (html) =>
  html.replace(/<img\b[^>]*\bsrc=["']\s*["'][^>]*>/gi, '');

const IMAGE_ASSETS = {
  '../image/Bss-logo-retangular.png': {
    module: require('./image/Bss-logo-retangular.png'),
    mimeType: 'image/png',
  },
  '../image/Loco-retangular.png': {
    module: require('./image/Loco-retangular.png'),
    mimeType: 'image/png',
  },
  '../image/botton-margin.png': {
    module: require('./image/botton-margin.png'),
    mimeType: 'image/png',
  },
  '../image/logo-BSS.png': {
    module: require('./image/logo-BSS.png'),
    mimeType: 'image/png',
  },
  '../image/top-margin.png': {
    module: require('./image/top-margin.png'),
    mimeType: 'image/png',
  },
  '../image/background.jpg': {
    module: require('./image/top-margin.png'),
    mimeType: 'image/png',
  },
  '../image/industry-image1.png': {
    module: require('./image/Bss-logo-retangular.png'),
    mimeType: 'image/png',
  },
};

const ICON_PATHS = {
  award: '<circle cx="12" cy="8" r="6"/><path d="M15.5 13.5 17 22l-5-3-5 3 1.5-8.5"/>',
  'badge-check': '<path d="M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.77 4 4 0 0 1 0 6.76 4 4 0 0 1-4.78 4.77 4 4 0 0 1-6.74 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z"/><path d="m9 12 2 2 4-4"/>',
  'building-2': '<path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18"/><path d="M6 12H4a2 2 0 0 0-2 2v8h20v-8a2 2 0 0 0-2-2h-2"/><path d="M10 6h4M10 10h4M10 14h4M10 18h4"/>',
  calculator: '<rect width="16" height="20" x="4" y="2" rx="2"/><path d="M8 6h8M8 10h.01M12 10h.01M16 10h.01M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01M16 18h.01"/>',
  calendar: '<path d="M8 2v4M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/>',
  'calendar-days': '<path d="M8 2v4M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01M16 18h.01"/>',
  'circle-check': '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
  'clipboard-list': '<rect width="8" height="4" x="8" y="2" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2M8 11h.01M12 11h4M8 16h.01M12 16h4"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  'credit-card': '<rect width="20" height="14" x="2" y="5" rx="2"/><path d="M2 10h20"/>',
  euro: '<path d="M4 10h10M4 14h9"/><path d="M18 6.7A7 7 0 1 0 18 17.3"/>',
  'file-text': '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6M16 13H8M16 17H8M10 9H8"/>',
  globe: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15.3 15.3 0 0 1 0 20M12 2a15.3 15.3 0 0 0 0 20"/>',
  hammer: '<path d="m15 12-8.5 8.5a2.1 2.1 0 0 1-3-3L12 9"/><path d="m17 10 4-4-3-3-4 4"/><path d="m14 7 3 3"/><path d="M5 12 2 9l4-4 3 3"/>',
  image: '<rect width="18" height="18" x="3" y="3" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/>',
  layout: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M3 9h18M9 21V9"/>',
  mail: '<rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-10 6L2 7"/>',
  'map-pin': '<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
  'notebook-pen': '<path d="M13.4 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7.4"/><path d="M2 6h4M2 10h4M2 14h4M2 18h4M18.4 2.6a2.1 2.1 0 0 1 3 3L14 13l-4 1 1-4Z"/>',
  phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 2 .7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.5c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2.1Z"/>',
  'pen-tool': '<path d="m12 19 7-7 3 3-7 7-3-3Z"/><path d="m18 13-1.5-7.5L2 2l3.5 14.5L13 18"/><path d="m2 2 7.6 7.6"/><circle cx="11" cy="11" r="2"/>',
  'shield-check': '<path d="M20 13c0 5-3.5 7.5-8 9-4.5-1.5-8-4-8-9V5l8-3 8 3Z"/><path d="m9 12 2 2 4-4"/>',
  'sticky-note': '<path d="M16 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8Z"/><path d="M15 3v5h5"/>',
  user: '<path d="M19 21a7 7 0 0 0-14 0"/><circle cx="12" cy="7" r="4"/>',
  'user-round': '<circle cx="12" cy="8" r="5"/><path d="M20 21a8 8 0 0 0-16 0"/>',
  wallet: '<path d="M19 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0 0 4h15a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a3 3 0 0 1-3-3V5"/><path d="M16 12h.01"/>',
  wrench: '<path d="M14.7 6.3a4 4 0 0 0-5 5L3 18a2.1 2.1 0 0 0 3 3l6.7-6.7a4 4 0 0 0 5-5l-2.6 2.6-2.8-2.8Z"/>',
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

const renderValueBreakdown = (lines) => {
  const values = Array.isArray(lines)
    ? lines.filter((line) => clean(line?.label) && clean(line?.total))
    : [];

  if (!values.length) return '';

  return `
    <div class="value-breakdown">
      <div class="value-breakdown-title">Discriminação de valores</div>
      <table>
        <tbody>
          ${values.map((line) => {
            const unit = clean(line.unit);
            const totalText = unit
              ? `${formatCurrency(line.total)}/${unit}`
              : formatCurrency(line.total);

            return `
              <tr>
                <td>
                  <strong>${escapeHtml(line.label)}</strong>
                  ${clean(line.detail) ? `<span>${escapeHtml(line.detail)}</span>` : ''}
                </td>
                <td>${escapeHtml(totalText)}</td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    </div>
  `;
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

const buildPdfFileName = (budgetNumber) => {
  const safeNumber = clean(budgetNumber).replace(/[^\w-]+/g, '-');
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  return `orcamento-${safeNumber || 'sem-numero'}-${timestamp}`;
};

const toFileUri = (filePath) => {
  if (!filePath) return '';
  return filePath.startsWith('file://') ? filePath : `file://${filePath}`;
};

const stripLucideScripts = (html) =>
  html
    .replace(/<script[^>]*src=["']https:\/\/unpkg\.com\/lucide@latest["'][^>]*><\/script>/gi, '')
    .replace(/<script>\s*lucide\.createIcons\(\);\s*<\/script>/gi, '');

const stripRemoteFontImports = (html) =>
  html.replace(/@import\s+url\(["']?https:\/\/fonts\.googleapis\.com\/[^"')]+["']?\);\s*/gi, '');

const removeDynamicImageSections = (html) =>
  html
    .replace(/<section\b[^>]*class=["'][^"']*\bimage-section\b[^"']*["'][\s\S]*?{{IMAGES}}[\s\S]*?<\/section>/gi, '')
    .replace(/<section\b[^>]*>[\s\S]*?{{IMAGES}}[\s\S]*?<\/section>/gi, '');

const PDF_LAYOUT_CSS = `
  <style>
    html,
    body {
      width: 100% !important;
      margin: 0 !important;
      padding: 0 !important;
      background: #ffffff !important;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }

    body {
      overflow-x: hidden !important;
    }

    .document {
      width: 100% !important;
      max-width: 100% !important;
      margin: 0 !important;
      border-radius: 0 !important;
      box-shadow: none !important;
      overflow: visible !important;
    }

    img,
    svg,
    table {
      max-width: 100% !important;
    }

    .card,
    .panel,
    .stat-box,
    .condition-item,
    .total-band,
    .total-highlight,
    .value-breakdown,
    article,
    tr {
      break-inside: avoid;
      page-break-inside: avoid;
    }

    .value-breakdown {
      width: 100%;
      margin: 14px 0 18px;
      border: 1px solid #DDE1E7;
      border-radius: 10px;
      overflow: hidden;
      background: #FFFFFF;
      color: #111827;
    }

    .value-breakdown-title {
      padding: 10px 12px;
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 0;
      text-transform: uppercase;
      color: #475467;
      background: #F8FAFC;
      border-bottom: 1px solid #DDE1E7;
    }

    .value-breakdown table {
      width: 100%;
      border-collapse: collapse;
    }

    .value-breakdown td {
      padding: 10px 12px;
      border-bottom: 1px solid #EAECF0;
      vertical-align: top;
      font-size: 12px;
      line-height: 1.35;
    }

    .value-breakdown tr:last-child td {
      border-bottom: 0;
    }

    .value-breakdown td:first-child {
      width: 70%;
    }

    .value-breakdown td:last-child {
      text-align: right;
      white-space: nowrap;
      font-weight: 800;
    }

    .value-breakdown strong,
    .value-breakdown span {
      display: block;
    }

    .value-breakdown span {
      margin-top: 2px;
      color: #667085;
      font-size: 11px;
    }

    .image-section,
    .image-grid,
    .image-slot {
      display: none !important;
    }
  </style>
`;

const injectPdfLayoutCss = (html) =>
  html.includes('</head>')
    ? html.replace('</head>', `${PDF_LAYOUT_CSS}</head>`)
    : `${PDF_LAYOUT_CSS}${html}`;

const renderIconSvg = (name, attrs = '') => {
  const path = ICON_PATHS[name] || ICON_PATHS['circle-check'];
  const style = attrs.match(/\sstyle=["']([^"']*)["']/i)?.[1] || '';
  const width = style.match(/width:\s*(\d+(?:\.\d+)?)px/i)?.[1] || '18';
  const height = style.match(/height:\s*(\d+(?:\.\d+)?)px/i)?.[1] || width;
  const svgStyle = `${style};display:inline-block;vertical-align:-0.125em;flex-shrink:0;`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="${svgStyle}">${path}</svg>`;
};

const inlineLucideIcons = (html) =>
  stripLucideScripts(html).replace(
    /<i\b([^>]*?)data-lucide=["']([^"']+)["']([^>]*)><\/i>/gi,
    (_, beforeAttrs, name, afterAttrs) => renderIconSvg(name, `${beforeAttrs || ''}${afterAttrs || ''}`)
  );

const inlineLocalImages = async (html) => {
  let processedHtml = html;

  await Promise.all(
    Object.entries(IMAGE_ASSETS).map(async ([sourcePath, asset]) => {
      const dataUri = await loadAssetAsDataUri(asset.module, asset.mimeType);
      processedHtml = processedHtml.split(sourcePath).join(dataUri);
    })
  );

  return processedHtml;
};


// Paleta da empresa aplicada aos templates: sobrescreve as variaveis
// CSS de cor de cada layout (nomes variam por template) com as cores
// escolhidas no app. form.palette (cores atuais do tema) tem prioridade;
// sem ele, usa companies.color_palette; sem empresa, paleta padrao.
const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
const safeColor = (value, fallback) =>
  HEX_COLOR.test(clean(value)) ? clean(value) : fallback;

const resolveBudgetPalette = (form) => {
  const fromTheme = form?.palette && typeof form.palette === 'object' ? form.palette : {};
  const fromCompany = getPalette(
    form?.company?.color_palette || form?.company?.colorPalette
  );
  return {
    primary: safeColor(fromTheme.primary, fromCompany.primary),
    secondary: safeColor(fromTheme.secondary, fromCompany.secondary),
    accent: safeColor(fromTheme.accent, fromCompany.accent),
    primarySoft: safeColor(fromTheme.primarySoft, '#EEF2F7'),
    background: safeColor(fromTheme.background, '#F5F7FA'),
  };
};

const injectPaletteCss = (html, palette) => {
  const css = `<style id="company-palette">:root{` +
    `--primary:${palette.primary};--primary-light:${palette.secondary};` +
    `--primary-soft:${palette.primarySoft};--accent:${palette.accent};` +
    `--accent-dark:${palette.accent};--accent-soft:${palette.primarySoft};` +
    `--steel:${palette.primary};--steel-2:${palette.secondary};` +
    `--azul-escuro:${palette.primary};--azul-medio:${palette.secondary};` +
    `--dourado-escuro:${palette.accent};--dourado-claro:${palette.accent};` +
    `--bg:${palette.background};}</style>`;
  return html.includes('</head>')
    ? html.replace('</head>', `${css}</head>`)
    : `${css}${html}`;
};

const prepareHtmlForPdf = async (html, palette) =>
  injectPaletteCss(
    await inlineLocalImages(
      injectPdfLayoutCss(stripRemoteFontImports(inlineLucideIcons(html)))
    ),
    palette
  );

// Oficinas/mecânica não têm seção Ferramentas no orçamento: remove a
// <section> inteira que contém {{TOOLS}} do template (todos os layouts
// usam uma section sem aninhamento para isso).
const stripToolsSection = (html) =>
  html.replace(
    /<section\b[^>]*>(?:(?!<section\b)[\s\S])*?\{\{TOOLS\}\}[\s\S]*?<\/section>/,
    ''
  );

// Monta o HTML final do documento (mesmo conteudo usado no PDF).
// Separado da geracao para a previa mostrar exatamente o mesmo documento
// sem gerar ficheiro, partilhar ou avancar numeracao/historico.
export async function buildBudgetHtmlFromLayout(form, layout) {
  const template = await loadTextAsset(layout.template);

  assertTextAssetLoaded(template, layout.templateFileName || 'template.html');

  const budgetNumber = formatBudgetNumber(form.numero, form.ano);
  const company = resolveCompany(form);
  const companyLogo = await resolveCompanyLogo(company, layout, template);
  const hideTools = form.hideTools === true || isWorkshopBranch(form.company);
  const baseTemplate = hideTools ? stripToolsSection(template) : template;
  const html = removeEmptyLogoImages(replacePlaceholders(removeDynamicImageSections(baseTemplate), {
    LAYOUT_NAME: escapeHtml(layout.title),
    DOCUMENT_TITLE: escapeHtml(company.documentTitle),
    BUDGET_NUMBER: escapeHtml(budgetNumber),
    DATE: escapeHtml(clean(form.data) || todayPT()),
    COMPANY_NAME: escapeHtml(company.name),
    COMPANY_DISPLAY_NAME: escapeHtml(company.displayName),
    COMPANY_LEGAL_NAME: escapeHtml(company.legalName),
    COMPANY_ADDRESS: escapeHtml(company.address),
    COMPANY_POSTAL: escapeHtml(company.postal),
    COMPANY_FULL_ADDRESS: escapeHtml(company.fullAddress),
    COMPANY_SITE: escapeHtml(company.site),
    COMPANY_WEBSITE: escapeHtml(company.site),
    COMPANY_EMAIL: escapeHtml(company.email),
    COMPANY_PHONE: escapeHtml(company.phone),
    COMPANY_PHONE_DISPLAY: escapeHtml(company.phoneDisplay),
    COMPANY_TAGLINE: escapeHtml(company.tagline),
    COMPANY_LOGO: escapeHtml(companyLogo),
    CLIENT_NAME: escapeHtml(form.clienteNome),
    CLIENT_ADDRESS: escapeHtml(form.clienteEndereco),
    CLIENT_POSTAL: escapeHtml(form.clientePostal),
    TOTAL_LABEL: escapeHtml(clean(form.totalLabel) || 'Valor (sem IVA)'),
    TOTAL: nl2br(
      clean(form.totalUnit)
        ? `${formatCurrency(form.valorTotal)}/${clean(form.totalUnit)}`
        : formatCurrency(form.valorTotal)
    ),
    VALUE_BREAKDOWN: renderValueBreakdown(form.valueBreakdownLines),
    WORK_ITEMS: renderList(form.trabalhos),
    TOOLS: renderList(form.ferramentas),
    DEADLINE: escapeHtml(form.prazo),
    WARRANTY: escapeHtml(form.garantia),
    PAYMENT: renderText(form.pagamento),
    NOTES: renderText(form.notas),
    IMAGES: '',
  }));
  return prepareHtmlForPdf(html, resolveBudgetPalette(form));
}

export async function generateHtmlPdfFromLayout(form, layout) {
  const budgetNumber = formatBudgetNumber(form.numero, form.ano);
  const pdfHtml = await buildBudgetHtmlFromLayout(form, layout);

  const result = await generatePDF({
    html: pdfHtml,
    fileName: buildPdfFileName(budgetNumber),
    directory: 'Documents',
    base64: false,
    width: 595,
    height: 842,
    padding: 0,
    paddingLeft: 0,
    paddingRight: 0,
    paddingTop: 0,
    paddingBottom: 0,
    bgColor: '#FFFFFF',
    shouldPrintBackgrounds: true,
  });

  const filePath = result?.filePath;
  if (!filePath) {
    throw new Error('A geração do PDF não retornou o caminho do ficheiro.');
  }

  return toFileUri(filePath);
}
