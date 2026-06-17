import catalogData from '../../globalnavy_produtos_com_imagens.json';
import pdfData from './globalnavyPdfData.json';

const clean = (value) => String(value ?? '').trim();

const normalizeDriveImageUrl = (url) => {
  const text = clean(url);
  if (!text) return null;

  const match = text.match(/drive\.google\.com\/file\/d\/([^/]+)/i);
  if (!match?.[1]) return text;

  return `https://drive.google.com/thumbnail?id=${match[1]}&sz=w600`;
};

const normalizeSearchText = (value) =>
  clean(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

const getSeriesFromCode = (code) => {
  const text = clean(code);
  const match = text.match(/^GN\d+([A-Z]+[A-Z0-9#]*)$/i);
  return match?.[1]?.toUpperCase() ?? 'OUTROS';
};

const getFamilyFromName = (name) => {
  const text = clean(name);
  const match = text.match(/^(Global[A-Za-z]+)/);
  return match?.[1] ?? 'Globalnavy';
};

const extractSolidContent = (text) => {
  const match = clean(text).match(/\b\d{1,3}%\b/);
  return match?.[0] ?? null;
};

const extractUnit = (text) => {
  const match = clean(text).match(/\b(Lt|kg|Kg|un|Un)\b/);
  return match?.[0] ?? null;
};

const buildOfficialProducts = () =>
  (catalogData?.products ?? []).map((product) => ({
    id: product.id,
    code: clean(product.codigo),
    name: clean(product.nome),
    description: clean(product.descricao),
    image: normalizeDriveImageUrl(product.image_url),
    productUrl: clean(product.product_url),
    technicalSheetUrl: clean(product.technical_sheet_url),
    officialSourceUrl: clean(product.source_url),
    hasTechnicalSheetInCatalog: Boolean(product.ficha_tecnica_disponivel_na_tabela),
  }));

const buildPriceMap = () => {
  const map = new Map();
  (pdfData?.products ?? []).forEach((product) => {
    map.set(clean(product.code).toUpperCase(), product);
  });
  return map;
};

const buildMiningMap = () => {
  const map = new Map();
  Object.entries(pdfData?.miningReferences ?? {}).forEach(([code, references]) => {
    map.set(clean(code).toUpperCase(), references ?? []);
  });
  return map;
};

export const GLOBALNAVY_DATA_META = {
  source: pdfData?.source,
  generatedAt: pdfData?.generatedAt,
  pricePdf: pdfData?.pricePdf,
  pricePdfDate: pdfData?.pricePdfDate,
  miningPdf: pdfData?.miningPdf,
  catalogRetrievedAt: catalogData?.retrieved_at,
};

export const getGlobalnavyProducts = () => {
  const priceMap = buildPriceMap();
  const miningMap = buildMiningMap();

  return buildOfficialProducts()
    .map((product) => {
      const codeKey = product.code.toUpperCase();
      const priceInfo = priceMap.get(codeKey) ?? null;
      const tableDescription = clean(priceInfo?.tableDescription);
      const miningReferences = miningMap.get(codeKey) ?? [];
      const family = getFamilyFromName(product.name);
      const series = getSeriesFromCode(product.code);
      const category = clean(priceInfo?.priceCategory) || family;

      return {
        ...product,
        family,
        series,
        category,
        tableDescription,
        solidContent: extractSolidContent(tableDescription),
        unit: extractUnit(tableDescription),
        pricePage: priceInfo?.pricePage ?? null,
        priceRows: priceInfo?.priceRows ?? [],
        miningReferences,
        isMiningRecommended: miningReferences.length > 0,
        searchText: normalizeSearchText([
          product.code,
          product.name,
          product.description,
          tableDescription,
          family,
          series,
          category,
          ...miningReferences.map((reference) => reference.application),
        ].join(' ')),
      };
    })
    .sort((a, b) => a.code.localeCompare(b.code, 'pt-PT', { numeric: true }));
};

export const normalizeGlobalnavySearchText = normalizeSearchText;
