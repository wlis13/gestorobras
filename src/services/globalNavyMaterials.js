import globalNavyProducts from '../../globalnavy_produtos_com_imagens.json';
import { CONSUMPTION_UNITS, DIRECT_PURCHASE_TYPE } from '../utils/materials';

export const GLOBAL_NAVY_SOURCE = 'globalnavy';

const DEFAULT_UNIT = CONSUMPTION_UNITS[2]; // litros (L)

const clean = (value) => String(value ?? '').trim();

const toIsoDate = (value) => {
  const text = clean(value);
  if (!text) return new Date().toISOString();

  const date = new Date(`${text}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) ? new Date().toISOString() : date.toISOString();
};

// 104 produtos nao tem foto propria no catalogo: o campo image_url traz
// apenas o logo generico da Globalnavy repetido. Nesses casos devolvemos
// null para a tela mostrar o icone padrao de material em vez do logo.
const GENERIC_LOGO_PATTERN = /globalnavy-novologo/i;

const normalizeDriveImageUrl = (url) => {
  const text = clean(url);
  if (!text || GENERIC_LOGO_PATTERN.test(text)) return null;

  const match = text.match(/drive\.google\.com\/file\/d\/([^/]+)/i);
  if (!match?.[1]) return text;

  return `https://drive.google.com/thumbnail?id=${match[1]}&sz=w400`;
};

const buildMaterialId = (product) => {
  const code = clean(product?.codigo);
  if (code) return `${GLOBAL_NAVY_SOURCE}-${code.toLowerCase()}`;

  return `${GLOBAL_NAVY_SOURCE}-${product?.id}`;
};

const mapProductToMaterial = (product) => {
  const code = clean(product?.codigo);
  const name = clean(product?.nome) || code || `GlobalNavy ${product?.id}`;
  const technicalSheetUrl = clean(product?.technical_sheet_url);
  const productUrl = clean(product?.product_url);

  return {
    id: buildMaterialId(product),
    source: GLOBAL_NAVY_SOURCE,
    sourceName: 'GlobalNavy',
    externalId: product?.id ?? null,
    code,
    name,
    description: clean(product?.descricao),
    densityKgPerLiter: 1,
    consumptionPerSquareMeter: 0,
    consumptionUnit: DEFAULT_UNIT,
    purchaseType: DIRECT_PURCHASE_TYPE,
    purchaseUnitQuantity: 1,
    purchaseUnit: DEFAULT_UNIT,
    purchasePrice: 0,
    image: normalizeDriveImageUrl(product?.image_url),
    technicalSheetFile: technicalSheetUrl
      ? {
        uri: technicalSheetUrl,
        name: code ? `${code}.pdf` : 'Ficha tecnica.pdf',
        mimeType: 'application/pdf',
      }
      : null,
    technicalSheetLink: productUrl || clean(product?.source_url),
    readOnly: true,
    createdAt: toIsoDate(globalNavyProducts?.retrieved_at),
    updatedAt: toIsoDate(globalNavyProducts?.retrieved_at),
  };
};

export const getGlobalNavyMaterials = () =>
  (globalNavyProducts?.products ?? [])
    .map(mapProductToMaterial)
    .filter((material) => material.name);

export const mergeGlobalNavyMaterials = (materials = []) => {
  const globalMaterials = getGlobalNavyMaterials();
  const globalIds = new Set(globalMaterials.map((material) => material.id));

  const appMaterials = (materials ?? []).filter(
    (material) => material?.source !== GLOBAL_NAVY_SOURCE && !globalIds.has(material?.id)
  );

  return [...appMaterials, ...globalMaterials];
};
