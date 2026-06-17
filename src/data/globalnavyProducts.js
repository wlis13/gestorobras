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

const findProduct = (products, codes) => {
  const codeSet = new Set(codes.map((code) => clean(code).toUpperCase()));
  return products.filter((product) => codeSet.has(product.code.toUpperCase()));
};

const makeChoiceSet = (correct, products, predicate) => {
  const alternatives = products
    .filter((product) => product.code !== correct.code)
    .filter(predicate)
    .slice(0, 5);

  return [correct, ...alternatives]
    .slice(0, 4)
    .map((product) => ({
      code: product.code,
      label: product.name,
    }));
};

export const buildGlobalnavyAcademy = (products = []) => {
  const byCode = (codes) => findProduct(products, codes);
  const firstWith = (items, fallback = products[0]) => items.find(Boolean) ?? fallback;

  const corrosionProducts = byCode(['GN101EC', 'GN101EK', 'GN101EP', 'GN101LCEP', 'GN113EP', 'GN113EZ', 'GN114EZ', 'GN121EP']);
  const miningProducts = products.filter((product) => product.isMiningRecommended).slice(0, 10);
  const floorProducts = products.filter((product) => product.category === 'Pavimentos').slice(0, 10);
  const waterproofProducts = products.filter((product) => product.category === 'Impermeabilizantes').slice(0, 10);
  const temperatureProducts = byCode(['GN002HT', 'GN005HT', 'GN010HT', 'GN012HT', 'GN101HT']);

  const lessons = [
    {
      id: 'fundamentos-protecao',
      title: 'Fundamentos de proteção',
      subtitle: 'Primários, sólidos e leitura de ficha',
      color: '#58CC02',
      icon: 'shield-checkmark-outline',
      xp: 40,
      products: corrosionProducts.slice(0, 5),
      cards: [
        'Produtos epóxi sem solventes aparecem como base técnica para proteção anticorrosiva e tolerância a substratos húmidos.',
        'A leitura rápida deve combinar código, família, teor de sólidos, unidade comercial e ficha técnica.',
        'Na tabela PVP 2026, o preço por litro/kg e o preço total mudam conforme a embalagem.'
      ],
    },
    {
      id: 'mineracao',
      title: 'Sistemas para mineração',
      subtitle: 'Ambientes agressivos, abrasão e química',
      color: '#1CB0F6',
      icon: 'hammer-outline',
      xp: 50,
      products: miningProducts.slice(0, 6),
      cards: [
        'A apresentação de mineradoras destaca resistência química, proteção anticorrosiva e resistência mecânica.',
        'Produtos marcados como Minas foram citados nos sistemas recomendados do PDF de extração mineira.',
        'A escolha por aplicação deve confirmar ambiente, substrato, preparo e ficha técnica antes do orçamento.'
      ],
    },
    {
      id: 'pavimentos',
      title: 'Pavimentos',
      subtitle: 'Revestimentos, acabamento e consumo',
      color: '#CE82FF',
      icon: 'grid-outline',
      xp: 45,
      products: floorProducts.slice(0, 6),
      cards: [
        'Pavimentos exigem leitura conjunta de resistência, acabamento, unidade de compra e aplicação por camada.',
        'Produtos de pavimento podem compartilhar família, mas terem funções diferentes dentro do sistema.',
        'Use a ficha técnica para confirmar preparação, mistura, pot-life, espessura e cura.'
      ],
    },
    {
      id: 'impermeabilizacao',
      title: 'Impermeabilização',
      subtitle: 'Membranas, injeção e proteção',
      color: '#FF9600',
      icon: 'water-outline',
      xp: 45,
      products: waterproofProducts.slice(0, 6),
      cards: [
        'Impermeabilizantes dependem muito do suporte, humidade, ponte de fissuras e exposição.',
        'A tabela PVP ajuda a comparar embalagem, mas a seleção técnica deve vir da ficha.',
        'Quando houver dúvida, procure aplicações semelhantes e confirme limitações de uso.'
      ],
    },
    {
      id: 'alta-temperatura',
      title: 'Alta temperatura',
      subtitle: 'Limites, cura e resistência térmica',
      color: '#FF4B4B',
      icon: 'thermometer-outline',
      xp: 50,
      products: temperatureProducts.slice(0, 5),
      cards: [
        'Produtos High Temperature são estudados por faixa térmica, substrato e ciclo de serviço.',
        'A temperatura máxima anunciada não substitui a ficha técnica nem a preparação recomendada.',
        'Confirme sempre se o produto é primário, intermédio, acabamento ou sistema completo.'
      ],
    },
  ];

  return lessons.map((lesson, lessonIndex) => {
    const primary = firstWith(lesson.products);
    const secondary = firstWith(lesson.products.slice(1), products[lessonIndex + 2] ?? primary);
    const priceProduct = firstWith(lesson.products.filter((product) => product.priceRows.length > 0), primary);
    const technicalProduct = firstWith(lesson.products.filter((product) => product.technicalSheetUrl), primary);

    return {
      ...lesson,
      status: lessonIndex === 0 ? 'available' : 'locked',
      questions: [
        {
          id: `${lesson.id}-codigo`,
          prompt: `Qual produto corresponde ao código ${primary.code}?`,
          answer: primary.code,
          choices: makeChoiceSet(primary, products, (product) => product.family === primary.family || product.category === primary.category),
          explanation: `${primary.code} é ${primary.name}.`,
        },
        {
          id: `${lesson.id}-ficha`,
          prompt: `Qual destes itens tem ficha técnica disponível para estudo?`,
          answer: technicalProduct.code,
          choices: makeChoiceSet(technicalProduct, products, (product) => product.category === technicalProduct.category),
          explanation: `A ficha técnica de ${technicalProduct.code} pode ser aberta direto no detalhe do produto.`,
        },
        {
          id: `${lesson.id}-preco`,
          prompt: `Na consulta comercial, qual produto desta lição tem linhas de PVP extraídas da tabela 2026?`,
          answer: priceProduct.code,
          choices: makeChoiceSet(priceProduct, products, (product) => product.category === priceProduct.category),
          explanation: `${priceProduct.code} tem embalagem e PVP na tabela extraída do PDF.`,
        },
        {
          id: `${lesson.id}-comparacao`,
          prompt: `Qual código você usaria para encontrar rapidamente ${secondary.name}?`,
          answer: secondary.code,
          choices: makeChoiceSet(secondary, products, (product) => product.family === secondary.family || product.series === secondary.series),
          explanation: `O código de busca é ${secondary.code}.`,
        },
      ],
    };
  });
};

export const normalizeGlobalnavySearchText = normalizeSearchText;
