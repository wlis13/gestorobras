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

const makeTextChoice = (code, label) => ({ code, label });

const summarizeProduct = (product) => ({
  code: product?.code,
  name: product?.name,
  family: product?.family,
  series: product?.series,
  category: product?.category,
  description: product?.description || product?.tableDescription,
  solidContent: product?.solidContent,
  unit: product?.unit,
  image: product?.image,
  tableDescription: product?.tableDescription,
  priceRows: product?.priceRows ?? [],
  pricePage: product?.pricePage,
  miningReferences: product?.miningReferences ?? [],
  hasTechnicalSheet: Boolean(product?.technicalSheetUrl),
  hasPrice: (product?.priceRows ?? []).length > 0,
  mining: Boolean(product?.isMiningRecommended),
});

const buildProductSpotlights = (items) =>
  items
    .filter(Boolean)
    .map((product) => ({
      ...summarizeProduct(product),
      studyNote: [
        product?.description,
        product?.tableDescription,
      ].filter(Boolean).join(' ').slice(0, 280),
    }));

const makeProductQuestion = (product, products, prompt, explanation, predicate) => ({
  prompt,
  answer: product.code,
  choices: makeChoiceSet(product, products, predicate),
  explanation,
});

const buildTechnicalMatrix = (items) =>
  items
    .filter(Boolean)
    .slice(0, 8)
    .map((product) => ({
      code: product.code,
      name: product.name,
      family: product.family,
      series: product.series,
      category: product.category,
      solids: product.solidContent || 'N/D',
      unit: product.unit || 'N/D',
      pvp: product.priceRows?.[0]?.unitPrice || 'N/D',
      evidence: product.tableDescription || product.description || 'Sem descrição técnica extraída.',
      page: product.pricePage,
      hasTechnicalSheet: Boolean(product.technicalSheetUrl),
      mining: Boolean(product.isMiningRecommended),
    }));

const buildProtocolBullets = (moduleId) => {
  const common = [
    'Confirmar substrato, preparação e condições ambientais antes de escolher o produto.',
    'Abrir ficha técnica para validar aplicação, cura, limites, segurança e compatibilidade.',
    'Cruzar função técnica com embalagem/PVP apenas depois de aprovar o sistema.',
  ];

  const specialized = {
    'fundamentos-protecao': [
      'Definir se o produto atua como primário, intermédio, acabamento ou solução multifuncional.',
      'Checar teor de sólidos e tolerância a humidade/ponto de orvalho quando aplicável.',
    ],
    mineracao: [
      'Mapear agressões simultâneas: química, abrasão, impacto, humidade e temperatura.',
      'Separar sistemas de aço, betão, piso e parede antes de comparar produtos.',
    ],
    pavimentos: [
      'Validar humidade da base, perfil mecânico, tráfego, resistência química e prazo de liberação.',
      'Relacionar consumo, espessura, pot-life e intervalo entre camadas.',
    ],
    impermeabilizacao: [
      'Diagnosticar origem da água, pressão, fissuração e exposição UV/mecânica.',
      'Separar membrana, resina de injeção, selagem e proteção final.',
    ],
    'alta-temperatura': [
      'Diferenciar temperatura contínua, pico térmico e ciclo de aquecimento/arrefecimento.',
      'Confirmar se a aplicação ocorre com equipamento frio, quente ou em operação.',
    ],
    'aco-protective': [
      'Classificar o ambiente corrosivo, exposição atmosférica/imersa e preparação do aço.',
      'Separar primário, barreira/intermédio e acabamento antes de comparar PVP.',
    ],
    subaquaticos: [
      'Distinguir aplicação subaquática, anti-incrustante, imersão e reparação localizada.',
      'Confirmar aderência, limpeza possível e tempo de serviço antes de escolher o sistema.',
    ],
    'colas-selantes': [
      'Identificar movimento da junta, substrato, exposição química/UV e necessidade de pintura.',
      'Validar compatibilidade com materiais adjacentes e tempo de cura antes da entrega.',
    ],
    'diluentes-aditivos': [
      'Associar cada diluente ou aditivo ao sistema correto; não tratar complementares como universais.',
      'Controlar dosagem, viscosidade, limpeza, mistura e impacto no desempenho final.',
    ],
    'catalogo-completo': [
      'Localizar produtos que aparecem no catálogo oficial mesmo quando não há PVP/ficha detalhada extraída.',
      'Registrar lacunas documentais e consultar a Globalnavy antes de transformar o item em especificação fechada.',
    ],
  };

  return [...(specialized[moduleId] ?? []), ...common];
};

export const buildGlobalnavyAcademy = (products = []) => {
  const byCode = (codes) => findProduct(products, codes);
  const firstWith = (items, fallback = products[0]) => items.find(Boolean) ?? fallback;

  const moduleDefinitions = [
    {
      id: 'fundamentos-protecao',
      title: 'Fundamentos de proteção',
      subtitle: 'Primários, sólidos e leitura de ficha',
      color: '#58CC02',
      icon: 'shield-checkmark-outline',
      xp: 120,
      products: byCode(['GN101EC', 'GN101EK', 'GN101EP', 'GN101LCEP', 'GN113EP', 'GN113EZ', 'GN114EZ', 'GN121EP']),
      sections: [
        {
          type: 'article',
          eyebrow: 'Base técnica',
          title: 'O que torna um sistema anticorrosivo confiável',
          body: 'A proteção anticorrosiva não depende apenas de escolher uma tinta forte. Ela nasce da combinação entre preparação do substrato, função da camada, espessura, cura, ambiente de exposição e compatibilidade entre produtos. Nos produtos Globalnavy, o código acelera a consulta, mas a decisão técnica precisa cruzar descrição, teor de sólidos, unidade, ficha técnica e aplicação prevista.',
          bullets: [
            'Primário cria aderência e primeira barreira contra corrosão.',
            'Intermédio acrescenta espessura, corpo e resistência.',
            'Acabamento protege o sistema e entrega desempenho visual ou químico.',
            'Teor de sólidos ajuda a prever rendimento, VOC e espessura seca.',
          ],
          illustration: 'layers',
        },
        {
          type: 'diagram',
          eyebrow: 'Ilustração',
          title: 'Leitura em camadas',
          body: 'Um especialista enxerga o produto dentro do sistema. Um produto pode acumular funções, mas essa versatilidade precisa estar confirmada em ficha.',
          nodes: ['Substrato', 'Preparação', 'Primário', 'Intermédio', 'Acabamento', 'Cura'],
        },
        {
          type: 'article',
          eyebrow: 'Método de estudo',
          title: 'Rotina profissional de leitura',
          body: 'Antes de recomendar, transforme a ficha técnica em perguntas operacionais: tolera humidade? Qual temperatura mínima de cura? Há restrição de ponto de orvalho? Qual embalagem reduz perda? Qual camada do sistema ele ocupa?',
          bullets: [
            'Nunca use apenas o nome comercial como critério.',
            'Compare produtos da mesma série por função, não apenas por preço.',
            'Produtos sem solventes exigem atenção a mistura, vida útil e aplicação.',
          ],
          illustration: 'checklist',
        },
      ],
    },
    {
      id: 'mineracao',
      title: 'Sistemas para mineração',
      subtitle: 'Ambientes agressivos, abrasão e química',
      color: '#1CB0F6',
      icon: 'hammer-outline',
      xp: 140,
      products: products.filter((product) => product.isMiningRecommended),
      sections: [
        {
          type: 'article',
          eyebrow: 'Ambiente crítico',
          title: 'Por que mineração exige outro nível de especificação',
          body: 'Mineração combina corrosão, abrasão, impacto, ataque químico, humidade e variações de temperatura. O estudo começa no ambiente: moagem, correias, extração eletrolítica, tanques, pisos, paredes ou estruturas metálicas. Só depois se escolhe a família de produtos.',
          bullets: [
            'Áreas de moagem pedem resistência mecânica e anticorrosiva.',
            'SX/EW e zonas químicas exigem atenção a epóxi novolac, viniléster ou sistemas equivalentes.',
            'Pisos, paredes e estruturas metálicas podem exigir sistemas diferentes no mesmo projeto.',
          ],
          illustration: 'risk',
        },
        {
          type: 'diagram',
          eyebrow: 'Ilustração',
          title: 'Mapa de agressividade',
          body: 'Quanto mais agressões coexistem, mais importante fica especificar sistema completo e preparo.',
          nodes: ['Química', 'Abrasão', 'Impacto', 'Humidade', 'Temperatura', 'Manutenção'],
        },
        {
          type: 'article',
          eyebrow: 'Decisão técnica',
          title: 'Como justificar uma escolha',
          body: 'Uma recomendação forte explica o risco do ambiente, a função de cada camada e a razão do produto escolhido. Em mineração, a pergunta central não é qual tinta, mas qual sistema resiste ao conjunto de agressões.',
          bullets: [
            'Relacione cada produto a uma aplicação real citada no PDF de mineração.',
            'Separe proteção de aço, proteção de betão, piso e parede.',
            'Em química severa, confirme resistência química específica antes de orçar.',
          ],
          illustration: 'mining',
        },
      ],
    },
    {
      id: 'pavimentos',
      title: 'Pavimentos',
      subtitle: 'Revestimentos, acabamento e consumo',
      color: '#CE82FF',
      icon: 'grid-outline',
      xp: 130,
      products: products.filter((product) => product.category === 'Pavimentos'),
      sections: [
        {
          type: 'article',
          eyebrow: 'Sistema de piso',
          title: 'Pavimento é sistema, não acabamento isolado',
          body: 'Em pavimentos, o desempenho depende do suporte, humidade, preparação mecânica, primário, corpo do sistema, acabamento e cura. O produto certo para uma camada pode falhar se a base estiver húmida, contaminada ou sem perfil de aderência.',
          bullets: [
            'Identifique se o produto é primário, argamassa, autonivelante, selagem ou acabamento.',
            'Consumo e espessura devem ser lidos juntos.',
            'Pot-life, intervalo entre demãos e cura afetam produtividade em obra.',
          ],
          illustration: 'floor',
        },
        {
          type: 'diagram',
          eyebrow: 'Ilustração',
          title: 'Anatomia de um pavimento técnico',
          body: 'Se uma etapa falha, o acabamento final não compensa.',
          nodes: ['Base', 'Perfil', 'Primário', 'Corpo', 'Acabamento', 'Cura'],
        },
        {
          type: 'article',
          eyebrow: 'Especificação',
          title: 'Perguntas antes de especificar',
          body: 'Pergunte se haverá tráfego leve ou pesado, derrame químico, humidade ascendente, necessidade decorativa, antiderrapância e prazo de liberação. Essas respostas mudam o sistema.',
          bullets: [
            'Tráfego pesado aumenta exigência mecânica.',
            'Química pede validação de resistência específica.',
            'Prazo curto exige cuidado com cura e liberação.',
          ],
          illustration: 'checklist',
        },
      ],
    },
    {
      id: 'impermeabilizacao',
      title: 'Impermeabilização',
      subtitle: 'Membranas, injeção e proteção',
      color: '#FF9600',
      icon: 'water-outline',
      xp: 130,
      products: products.filter((product) => product.category === 'Impermeabilizantes'),
      sections: [
        {
          type: 'article',
          eyebrow: 'Diagnóstico',
          title: 'Impermeabilizar é controlar água, fissura e exposição',
          body: 'A impermeabilização falha quando o produto é escolhido sem entender origem da água, pressão, fissuração, suporte e proteção final. A seleção deve diferenciar membranas, resinas de injeção, selagens e sistemas de proteção.',
          bullets: [
            'Água positiva e negativa pedem soluções diferentes.',
            'Fissuras ativas exigem elasticidade ou tratamento próprio.',
            'Exposição UV, tráfego e proteção mecânica mudam o acabamento.',
          ],
          illustration: 'waterproof',
        },
        {
          type: 'diagram',
          eyebrow: 'Ilustração',
          title: 'Caminho da água',
          body: 'Primeiro entenda o caminho da água. Depois escolha a tecnologia.',
          nodes: ['Origem', 'Pressão', 'Fissura', 'Suporte', 'Sistema', 'Proteção'],
        },
        {
          type: 'article',
          eyebrow: 'Critério',
          title: 'Como evitar erro de sistema',
          body: 'Não trate todos os casos como pintura impermeável. Uma laje exposta, um tanque, uma fissura com água e uma parede enterrada são problemas diferentes.',
          bullets: [
            'Confirme compatibilidade com betão, aço ou substrato existente.',
            'Leia limites de humidade e preparação.',
            'Determine se a impermeabilização ficará exposta ou protegida.',
          ],
          illustration: 'checklist',
        },
      ],
    },
    {
      id: 'alta-temperatura',
      title: 'Alta temperatura',
      subtitle: 'Limites, cura e resistência térmica',
      color: '#FF4B4B',
      icon: 'thermometer-outline',
      xp: 140,
      products: products.filter((product) =>
        product.category?.includes('Alta temperatura')
        || product.family === 'GlobalTemp'
        || product.code.endsWith('HT')
      ),
      sections: [
        {
          type: 'article',
          eyebrow: 'Serviço térmico',
          title: 'Temperatura muda a lógica da proteção',
          body: 'Produtos de alta temperatura não são escolhidos apenas pelo maior número em graus Celsius. É preciso entender temperatura contínua ou pico, ciclos térmicos, substrato, preparação, cura, cor, espessura e se o equipamento estará em operação.',
          bullets: [
            'Temperatura contínua e temperatura de pico não são equivalentes.',
            'Ciclos de aquecimento e arrefecimento podem stressar o filme.',
            'Alguns produtos precisam de cura térmica ou condições específicas.',
          ],
          illustration: 'temperature',
        },
        {
          type: 'diagram',
          eyebrow: 'Ilustração',
          title: 'Raciocínio térmico',
          body: 'Comece pelo perfil térmico e só depois escolha a família de produto.',
          nodes: ['Substrato', 'Pico', 'Contínua', 'Ciclo', 'Cura', 'Serviço'],
        },
        {
          type: 'article',
          eyebrow: 'Validação',
          title: 'Antes de recomendar',
          body: 'Uma especificação de alta temperatura deve registrar faixa térmica, tipo de equipamento, corrosão associada e preparação. Não extrapole limite térmico sem ficha técnica.',
          bullets: [
            'Confirme se aplicação ocorre com equipamento frio ou em operação.',
            'A cor e o acabamento podem ter limitações térmicas.',
            'Alta temperatura pode exigir sistema completo e não apenas acabamento.',
          ],
          illustration: 'temperature',
        },
      ],
    },
    {
      id: 'aco-protective',
      title: 'Aço e protective',
      subtitle: 'Primários, barreiras e acabamentos anticorrosivos',
      color: '#00A6A6',
      icon: 'construct-outline',
      xp: 150,
      products: products.filter((product) =>
        product.category === 'Maritima & Protective - Aco'
        || product.category === 'Maritima & Protective - Galvanizados, ligas e fibra de vidro'
      ),
      sections: [
        {
          type: 'article',
          eyebrow: 'Proteção de aço',
          title: 'Como ler produtos marítimos e protective',
          body: 'A família marítima/protective deve ser estudada como sistema anticorrosivo: preparação do aço, primário, barreira, acabamento, espessura, ambiente e manutenção. O aluno precisa reconhecer se o produto foi pensado para aderência, proteção por barreira, resistência química, acabamento ou compatibilidade com galvanizados e ligas.',
          bullets: [
            'Separe aço carbono, galvanizados, ligas e fibra de vidro antes de especificar.',
            'Produtos ricos em zinco, epóxis e acabamentos não substituem uns aos outros sem validação.',
            'A decisão técnica deve considerar exposição atmosférica, imersão, salinidade e agressividade.',
          ],
          illustration: 'layers',
        },
        {
          type: 'diagram',
          eyebrow: 'Sistema anticorrosivo',
          title: 'Do aço limpo ao acabamento',
          body: 'Cada camada precisa de uma função clara e compatibilidade com a anterior.',
          nodes: ['Aço', 'Perfil', 'Primário', 'Barreira', 'Acabamento', 'Inspeção'],
        },
        {
          type: 'article',
          eyebrow: 'Risco de erro',
          title: 'Por que comparar só pelo preço é perigoso',
          body: 'Na proteção de aço, pequenas diferenças de tecnologia, sólidos, cura e aderência podem alterar o sistema inteiro. O PVP ajuda a orçamentar depois que a camada e o ambiente já foram tecnicamente aprovados.',
          bullets: [
            'Confirme se o produto é adequado para nova pintura, manutenção ou reparação.',
            'Valide compatibilidade com esquemas existentes antes de recomendar repintura.',
            'Use a ficha para confirmar preparação mínima, intervalo entre demãos e cura.',
          ],
          illustration: 'checklist',
        },
      ],
    },
    {
      id: 'subaquaticos',
      title: 'Subaquáticos e anti-incrustantes',
      subtitle: 'Imersão, reparação e proteção em serviço',
      color: '#0077B6',
      icon: 'boat-outline',
      xp: 145,
      products: products.filter((product) =>
        product.category === 'Tintas sub-aquaticas'
        || product.category === 'Maritima & Protective - Anti-incrustantes e Sub-aquaticos'
      ),
      sections: [
        {
          type: 'article',
          eyebrow: 'Serviço em água',
          title: 'Subaquático não é apenas tinta resistente à água',
          body: 'Produtos para imersão, aplicação subaquática ou proteção anti-incrustante exigem leitura muito objetiva da ficha: condição do substrato, limpeza possível, aderência, tempo de exposição, biologia marinha, compatibilidade com sistemas existentes e janela de manutenção.',
          bullets: [
            'Diferencie produto aplicado debaixo de água, produto para imersão e anti-incrustante.',
            'A preparação real disponível em obra pode limitar a solução tecnicamente correta.',
            'Em embarcações e estruturas imersas, manutenção e compatibilidade são parte do sistema.',
          ],
          illustration: 'waterproof',
        },
        {
          type: 'diagram',
          eyebrow: 'Diagnóstico',
          title: 'Sequência de decisão em imersão',
          body: 'A decisão começa pelo estado real da superfície e pelo tipo de exposição à água.',
          nodes: ['Imersão', 'Limpeza', 'Aderência', 'Compatibilidade', 'Serviço', 'Manutenção'],
        },
        {
          type: 'article',
          eyebrow: 'Aplicação crítica',
          title: 'Como evitar uma recomendação fraca',
          body: 'Sempre registre se a área está submersa, úmida, em maré, em água doce/salgada ou apenas sujeita a salpicos. A resposta muda tecnologia, preparação e risco de falha.',
          bullets: [
            'Não trate anti-incrustante como acabamento genérico.',
            'Confirme se a aplicação exige equipamento, mergulhador ou paragem técnica.',
            'Consulte limitações de cura e entrada em serviço antes de prometer prazo.',
          ],
          illustration: 'risk',
        },
      ],
    },
    {
      id: 'colas-selantes',
      title: 'Colas e selantes',
      subtitle: 'Juntas, aderência, elasticidade e cura',
      color: '#845EC2',
      icon: 'git-branch-outline',
      xp: 125,
      products: products.filter((product) => product.category === 'Colas e selantes'),
      sections: [
        {
          type: 'article',
          eyebrow: 'União e selagem',
          title: 'Selar é controlar movimento, aderência e exposição',
          body: 'Colas e selantes devem ser estudados por tipo de junta, movimento esperado, substratos, exposição UV/química, pintura posterior, tempo de cura e elasticidade. Um selante excelente no produto errado pode falhar se a junta foi mal dimensionada.',
          bullets: [
            'Identifique se o objetivo é colar, vedar, preencher ou absorver movimento.',
            'Substratos porosos, metálicos e revestidos podem exigir preparação diferente.',
            'Cura, aderência e compatibilidade com pintura precisam estar na decisão.',
          ],
          illustration: 'checklist',
        },
        {
          type: 'diagram',
          eyebrow: 'Junta técnica',
          title: 'Anatomia da decisão',
          body: 'O produto certo depende da geometria e do comportamento da junta.',
          nodes: ['Substrato', 'Movimento', 'Primário', 'Selante', 'Cura', 'Inspeção'],
        },
        {
          type: 'article',
          eyebrow: 'Obra',
          title: 'Perguntas que o aluno deve fazer',
          body: 'Antes de recomendar, pergunte onde está a junta, que materiais encosta, se há água, sol, produtos químicos, tráfego, vibração ou pintura futura. Isso transforma uma venda de tubo em especificação técnica.',
          bullets: [
            'Verifique largura/profundidade e necessidade de cordão de fundo.',
            'Confirme se há primário recomendado para o substrato.',
            'Não acelere entrega sem respeitar pele, cura e condições ambientais.',
          ],
          illustration: 'floor',
        },
      ],
    },
    {
      id: 'diluentes-aditivos',
      title: 'Diluentes, aditivos e cargas',
      subtitle: 'Complementares que protegem o desempenho do sistema',
      color: '#2F80ED',
      icon: 'flask-outline',
      xp: 120,
      products: products.filter((product) => product.category?.startsWith('Diversos -')),
      sections: [
        {
          type: 'article',
          eyebrow: 'Complementares',
          title: 'Diluente errado pode estragar produto certo',
          body: 'Diluentes, aditivos e cargas não são acessórios genéricos. Eles alteram viscosidade, aplicação, limpeza, textura, mistura e acabamento. O aluno deve associar cada complementar ao sistema correto e entender quando ele é permitido pela ficha.',
          bullets: [
            'Associe diluente à tecnologia: epóxi, sintético, poliuretano ou outro sistema.',
            'Aditivos e cargas mudam textura, consumo, trabalhabilidade e desempenho.',
            'Dosagem fora da ficha pode comprometer cura, resistência e garantia.',
          ],
          illustration: 'risk',
        },
        {
          type: 'diagram',
          eyebrow: 'Controle de aplicação',
          title: 'Do produto principal ao ajuste correto',
          body: 'Complementares devem apoiar o sistema, nunca corrigir especificação mal escolhida.',
          nodes: ['Sistema', 'Ficha', 'Dosagem', 'Mistura', 'Aplicação', 'Resultado'],
        },
        {
          type: 'article',
          eyebrow: 'Treino prático',
          title: 'Como estudar os complementares',
          body: 'Leia estes produtos junto dos materiais principais. O objetivo não é decorar nomes, mas saber qual complementar combina com qual sistema, em que etapa entra e que risco evita.',
          bullets: [
            'Use a tabela PVP para reconhecer embalagens e unidade de compra.',
            'Antes de substituir um diluente, confirme compatibilidade documental.',
            'Registre quando a carga/aditivo afeta antiderrapância, espessura ou acabamento.',
          ],
          illustration: 'checklist',
        },
      ],
    },
    {
      id: 'catalogo-completo',
      title: 'Revisão do catálogo completo',
      subtitle: 'Produtos sem PVP detalhado, famílias especiais e lacunas documentais',
      color: '#34495E',
      icon: 'library-outline',
      xp: 160,
      products: products.filter((product) =>
        product.category === product.family
        || product.category === 'Globalnavy'
        || ['GlobalThane', 'GlobalCryl', 'GlobalTix', 'GlobalSyl'].includes(product.family)
      ),
      sections: [
        {
          type: 'article',
          eyebrow: 'Cobertura total',
          title: 'Como estudar produtos fora das categorias principais',
          body: 'Alguns produtos aparecem no catálogo oficial, mas não têm a mesma profundidade de dados extraídos da tabela PVP ou das referências de aplicação. Esses itens continuam importantes no curso: o aluno precisa reconhecê-los, entender a família, identificar lacunas e saber quando consultar documentação adicional ou o suporte técnico Globalnavy.',
          bullets: [
            'Produto sem PVP extraído não deve ser ignorado; deve ser marcado para validação.',
            'Famílias como GlobalThane, GlobalCryl, GlobalTix e GlobalSyl podem exigir contexto específico de aplicação.',
            'Quando a ficha ou preço não estiverem claros, a decisão correta é documentar a dúvida antes de orçamentar.',
          ],
          illustration: 'checklist',
        },
        {
          type: 'diagram',
          eyebrow: 'Auditoria técnica',
          title: 'Ciclo de revisão do catálogo',
          body: 'A última etapa transforma a lista de produtos em processo de estudo contínuo.',
          nodes: ['Código', 'Família', 'Descrição', 'Ficha', 'PVP', 'Validação'],
        },
        {
          type: 'article',
          eyebrow: 'Formação do aluno',
          title: 'O que o aluno deve saber ao terminar',
          body: 'Ao concluir a Academy, o aluno deve conseguir navegar pelo catálogo Globalnavy, diferenciar famílias, reconhecer produtos com dados fortes, localizar lacunas e explicar por que uma especificação precisa de ficha, sistema e contexto de obra.',
          bullets: [
            'Saber procurar por código, família, categoria e aplicação.',
            'Entender quando um produto está pronto para orçamento e quando precisa de confirmação.',
            'Cruzar catálogo oficial, PVP 2026, ficha técnica e referências de aplicação.',
          ],
          illustration: 'layers',
        },
      ],
    },
  ];

  return moduleDefinitions.map((lesson, lessonIndex) => {
    const moduleProducts = lesson.products.length ? lesson.products : products.slice(lessonIndex, lessonIndex + 6);
    const primary = firstWith(moduleProducts, products[lessonIndex] ?? products[0]);
    const secondary = firstWith(moduleProducts.slice(1), products[lessonIndex + 2] ?? primary);
    const tertiary = firstWith(moduleProducts.slice(2), products[lessonIndex + 4] ?? secondary);
    const priceProduct = firstWith(moduleProducts.filter((product) => product.priceRows.length > 0), primary);
    const technicalProduct = firstWith(moduleProducts.filter((product) => product.technicalSheetUrl), primary);
    const miningProduct = firstWith(moduleProducts.filter((product) => product.isMiningRecommended), primary);

    return {
      ...lesson,
      products: moduleProducts,
      status: lessonIndex === 0 ? 'available' : 'locked',
      sections: [
        ...lesson.sections,
        {
          id: `${lesson.id}-matrix`,
          type: 'matrix',
          eyebrow: 'Matriz técnica Globalnavy',
          title: 'Comparação profissional dos produtos do módulo',
          body: 'Esta matriz usa os dados extraídos da tabela PVP 2026 e do catálogo/fichas Globalnavy para treinar leitura comparativa. O objetivo é decidir por função técnica, evidência documental e compatibilidade, não por memorização isolada.',
          products: buildTechnicalMatrix(moduleProducts),
        },
        {
          id: `${lesson.id}-protocol`,
          type: 'protocol',
          eyebrow: 'Protocolo de especificação',
          title: 'Checklist técnico antes de recomendar',
          body: 'Use este protocolo como rotina de obra. Se qualquer ponto crítico estiver em aberto, a recomendação ainda não está madura para orçamento.',
          bullets: buildProtocolBullets(lesson.id),
        },
        {
          id: `${lesson.id}-products`,
          type: 'products',
          eyebrow: 'Produtos do módulo',
          title: 'Especificidade dos produtos em foco',
          body: 'Estude cada produto pela função, família, descrição, sólidos, unidade, ficha técnica, preço e aplicação. O objetivo é reconhecer diferenças técnicas antes de abrir um orçamento.',
          products: buildProductSpotlights(moduleProducts),
        },
      ],
      tests: [
        {
          id: `${lesson.id}-teste-leitura`,
          title: 'Teste 1: leitura de produto',
          objective: 'Reconhecer código, nome, ficha e dados técnicos.',
          questions: [
            makeProductQuestion(primary, products, `Qual produto corresponde ao código ${primary.code}?`, `${primary.code} é ${primary.name}.`, (product) => product.family === primary.family || product.category === primary.category),
            makeProductQuestion(technicalProduct, products, 'Qual item deste módulo tem ficha técnica disponível para estudo?', `A ficha técnica de ${technicalProduct.code} confirma aplicação, limitações e preparação.`, (product) => product.category === technicalProduct.category),
            {
              prompt: 'Qual dado ajuda a estimar rendimento e espessura seca?',
              answer: 'solidos',
              choices: [
                makeTextChoice('solidos', 'Teor de sólidos'),
                makeTextChoice('cor', 'Apenas a cor do produto'),
                makeTextChoice('email', 'Email comercial'),
                makeTextChoice('pagina', 'Número da página isolado'),
              ],
              explanation: 'O teor de sólidos é um dado técnico central para estimar filme seco, rendimento e VOC.',
            },
            {
              prompt: 'Na matriz técnica, qual evidência deve pesar mais para validar a função do produto?',
              answer: 'descricao-ficha',
              choices: [
                makeTextChoice('descricao-ficha', 'Descrição técnica extraída e ficha do produto'),
                makeTextChoice('nome-curto', 'Apenas o nome curto'),
                makeTextChoice('primeira-foto', 'A primeira imagem disponível'),
                makeTextChoice('menor-embalagem', 'A menor embalagem'),
              ],
              explanation: 'A função técnica precisa ser confirmada por descrição, ficha e contexto de aplicação.',
            },
          ],
        },
        {
          id: `${lesson.id}-teste-aplicacao`,
          title: 'Teste 2: aplicação e sistema',
          objective: 'Entender ambiente, função da camada e decisão técnica.',
          questions: [
            {
              prompt: 'Qual sequência de raciocínio é mais segura antes de especificar?',
              answer: 'ambiente-sistema-ficha',
              choices: [
                makeTextChoice('ambiente-sistema-ficha', 'Ambiente, função no sistema e ficha técnica'),
                makeTextChoice('preco-cor', 'Preço e cor disponíveis'),
                makeTextChoice('nome-apenas', 'Nome comercial apenas'),
                makeTextChoice('embalagem', 'Maior embalagem sempre'),
              ],
              explanation: 'A escolha profissional começa pelo ambiente e pela função no sistema; preço vem depois da validação técnica.',
            },
            makeProductQuestion(secondary, products, `Qual código localiza ${secondary.name}?`, `O código de busca é ${secondary.code}; ele evita confusão entre produtos parecidos.`, (product) => product.family === secondary.family || product.series === secondary.series),
            {
              prompt: 'Quando dois produtos parecem semelhantes, o que deve decidir a escolha?',
              answer: 'funcao-limitacoes',
              choices: [
                makeTextChoice('funcao-limitacoes', 'Função no sistema, limitações e ficha técnica'),
                makeTextChoice('alfabetica', 'Ordem alfabética'),
                makeTextChoice('logo', 'Apenas aparência da embalagem'),
                makeTextChoice('primeiro', 'Primeiro resultado da busca'),
              ],
              explanation: 'Produtos semelhantes podem ter funções, cura, resistências e limitações diferentes.',
            },
            {
              prompt: 'Qual item torna uma recomendação mais defensável em obra?',
              answer: 'protocolo',
              choices: [
                makeTextChoice('protocolo', 'Protocolo com substrato, ambiente, sistema e ficha'),
                makeTextChoice('palpite', 'Palpite baseado em produto conhecido'),
                makeTextChoice('cor-padrao', 'Cor padrão disponível'),
                makeTextChoice('atalho', 'Atalho sem validação de compatibilidade'),
              ],
              explanation: 'O protocolo reduz risco técnico porque força validação do sistema antes do orçamento.',
            },
          ],
        },
        {
          id: `${lesson.id}-teste-comercial`,
          title: 'Teste 3: ficha, PVP e obra',
          objective: 'Ligar estudo técnico com orçamento e compra.',
          questions: [
            makeProductQuestion(priceProduct, products, 'Qual produto deste módulo tem linhas de PVP extraídas da tabela 2026?', `${priceProduct.code} tem embalagem e PVP na tabela, mas preço não substitui validação técnica.`, (product) => product.category === priceProduct.category),
            {
              prompt: 'O que significa usar a tabela PVP corretamente?',
              answer: 'comparar-embalagem-validado',
              choices: [
                makeTextChoice('comparar-embalagem-validado', 'Comparar embalagem/preço depois de validar tecnicamente'),
                makeTextChoice('substituir-ficha', 'Substituir a ficha técnica'),
                makeTextChoice('escolher-barato', 'Escolher sempre o menor preço por litro/kg'),
                makeTextChoice('ignorar-unidade', 'Ignorar unidade e embalagem'),
              ],
              explanation: 'A tabela PVP ajuda o orçamento, mas a especificação precisa vir da aplicação e da ficha.',
            },
            makeProductQuestion(tertiary, products, `Qual produto está associado a esta descrição: ${String(tertiary.description || tertiary.tableDescription).slice(0, 110)}...?`, `${tertiary.code} deve ser reconhecido pela descrição e pela família, não apenas pelo código.`, (product) => product.category === tertiary.category || product.family === tertiary.family),
            {
              prompt: 'O que o especialista deve fazer quando a tabela PVP tem preço, mas a aplicação é crítica?',
              answer: 'validar-ficha',
              choices: [
                makeTextChoice('validar-ficha', 'Validar ficha, sistema e condições antes de orçar'),
                makeTextChoice('preco-basta', 'Usar o preço como aprovação técnica'),
                makeTextChoice('ignorar-ambiente', 'Ignorar ambiente de serviço'),
                makeTextChoice('comprar-direto', 'Comprar direto para testar em obra'),
              ],
              explanation: 'Preço disponível não significa produto aprovado para o ambiente; a validação técnica vem primeiro.',
            },
          ],
        },
      ],
      finalExam: [
        {
          prompt: 'Na prova final do módulo, qual é a postura de especialista?',
          answer: 'diagnostico',
          choices: [
            makeTextChoice('diagnostico', 'Diagnosticar ambiente, substrato, sistema, ficha e orçamento'),
            makeTextChoice('memoria', 'Decorar nomes sem consultar ficha'),
            makeTextChoice('preco', 'Escolher pelo menor preço'),
            makeTextChoice('cor', 'Escolher pela cor mais comum'),
          ],
          explanation: 'Especialista combina diagnóstico técnico, leitura documental e viabilidade de obra.',
        },
        makeProductQuestion(primary, products, 'Qual produto abre o estudo deste módulo e deve ser dominado primeiro?', `${primary.code} representa bem a lógica desta família ou aplicação.`, (product) => product.category === primary.category || product.family === primary.family),
        {
          prompt: 'Qual fonte deve ser consultada antes de fechar especificação em obra crítica?',
          answer: 'ficha',
          choices: [
            makeTextChoice('ficha', 'Ficha técnica do produto'),
            makeTextChoice('memoria', 'Memória do aplicador apenas'),
            makeTextChoice('foto', 'Foto da embalagem apenas'),
            makeTextChoice('preco', 'Preço total apenas'),
          ],
          explanation: 'A ficha técnica confirma preparação, aplicação, cura, limitações e segurança.',
        },
        makeProductQuestion(miningProduct, products, lesson.id === 'mineracao' ? 'Qual produto aparece como relevante para estudar sistemas de mineração?' : 'Qual produto do módulo deve ser comparado com atenção pela descrição técnica?', `${miningProduct.code} deve ser ligado ao contexto de aplicação antes do orçamento.`, (product) => product.category === miningProduct.category || product.isMiningRecommended),
        {
          prompt: 'Qual erro mais compromete a formação de especialista?',
          answer: 'produto-isolado',
          choices: [
            makeTextChoice('produto-isolado', 'Tratar produto isolado como sistema completo sem verificar compatibilidade'),
            makeTextChoice('abrir-ficha', 'Abrir ficha técnica'),
            makeTextChoice('comparar', 'Comparar produtos da mesma família'),
            makeTextChoice('registrar', 'Registrar ambiente e preparação'),
          ],
          explanation: 'Produto isolado sem sistema, preparo e compatibilidade aumenta risco técnico e comercial.',
        },
        {
          prompt: 'Qual é a melhor forma de usar os PDFs Globalnavy no estudo técnico?',
          answer: 'evidencia',
          choices: [
            makeTextChoice('evidencia', 'Como evidência para comparar produto, aplicação, ficha, PVP e contexto'),
            makeTextChoice('decorar', 'Como lista para decorar códigos sem entender função'),
            makeTextChoice('preco-unico', 'Somente como tabela de menor preço'),
            makeTextChoice('substituir-visita', 'Como substituto total de diagnóstico de obra'),
          ],
          explanation: 'Os PDFs alimentam evidência técnica e comercial, mas a decisão profissional cruza documento, ambiente e sistema.',
        },
      ],
    };
  });
};

export const normalizeGlobalnavySearchText = normalizeSearchText;
