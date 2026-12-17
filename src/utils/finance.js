// src/utils/finance.js
//
// Lógica pura do módulo Finanças (sem React Native): totais, lucro por
// obra/serviço, ranking, duração e geração da planilha XLSX formatada. Separada
// para poder ser testada em Node com dados fictícios.
//
// Finanças é área interna e só para owner/admin da empresa. Nada aqui
// entra em orçamento nem em documento do cliente.

export const FINANCE_CATEGORIES = {
  entrada: ['Cliente', 'Adiantamento', 'Venda', 'Outros'],
  saida: [
    'Materiais',
    'Mão de obra',
    'Transporte',
    'Ferramentas',
    'Aluguel',
    'Impostos e taxas',
    'Outros',
  ],
};

export function financeCategoriesFor(type, terms) {
  const list = [...(FINANCE_CATEGORIES[type] || FINANCE_CATEGORIES.saida)];
  if (terms?.isWorkshop) {
    return list.map((c) => (c === 'Materiais' ? 'Peças' : c));
  }
  return list;
}

export const PAYMENT_METHODS = [
  'Dinheiro',
  'Transferência',
  'Cartão',
  'MB Way',
  'Pix',
  'Cheque',
  'Outro',
];

export function parseMoneyInput(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : NaN;
  const clean = String(value ?? '')
    .trim()
    .replace(/[€\s]/g, '')
    .replace(/\.(?=\d{3}(\D|$))/g, '')
    .replace(',', '.');
  if (!clean) return NaN;
  const n = Number(clean);
  return Number.isFinite(n) ? n : NaN;
}

export function formatMoney(value) {
  const n = Number(value) || 0;
  const sign = n < 0 ? '-' : '';
  const [int, dec] = Math.abs(n).toFixed(2).split('.');
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${sign}${grouped},${dec} €`;
}

function toDate(value) {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function entryDateKey(entry) {
  const raw = String(entry?.entry_date || entry?.entryDate || '').slice(0, 10);
  return raw || null;
}

// Períodos do painel total: mês atual, últimos 6 meses, ano atual,
// personalizado (datas inclusivas) ou tudo.
export function periodRange(period, custom = {}, now = new Date()) {
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (period === 'mes') {
    return { start: new Date(now.getFullYear(), now.getMonth(), 1), end };
  }
  if (period === '6meses') {
    return {
      start: new Date(now.getFullYear(), now.getMonth() - 5, 1),
      end,
    };
  }
  if (period === 'ano') {
    return { start: new Date(now.getFullYear(), 0, 1), end };
  }
  if (period === 'personalizado') {
    return {
      start: toDate(custom.start) || new Date(0),
      end: toDate(custom.end) || end,
    };
  }
  return { start: new Date(0), end: new Date(8640000000000000) };
}

export function inRange(dateValue, range) {
  const d = toDate(dateValue);
  if (!d || !range) return false;
  const day = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const start = new Date(
    range.start.getFullYear(),
    range.start.getMonth(),
    range.start.getDate()
  );
  const end = new Date(
    range.end.getFullYear(),
    range.end.getMonth(),
    range.end.getDate()
  );
  return day >= start && day <= end;
}

export function filterEntries(entries, { range, obraId } = {}) {
  return (entries || []).filter((entry) => {
    if (range && !inRange(entryDateKey(entry), range)) return false;
    if (obraId && entry.obra_id !== obraId && entry.obraId !== obraId) {
      return false;
    }
    return true;
  });
}

// Resumo: lucro realizado (pago), a receber/a pagar (pendente).
export function summarizeEntries(entries) {
  const summary = {
    entradas: 0,
    saidas: 0,
    lucro: 0,
    aReceber: 0,
    aPagar: 0,
    total: 0,
  };
  (entries || []).forEach((entry) => {
    const amount = Number(entry.amount) || 0;
    summary.total += 1;
    if (entry.status === 'pendente') {
      if (entry.type === 'entrada') summary.aReceber += amount;
      else summary.aPagar += amount;
      return;
    }
    if (entry.type === 'entrada') summary.entradas += amount;
    else summary.saidas += amount;
  });
  summary.lucro = summary.entradas - summary.saidas;
  return summary;
}

// Duração da obra/serviço em dias: início->fim; sem fim, início->hoje
// (em execução). Sem início, usa a criação. Null se não der para saber.
export function workDurationDays(obra, now = new Date()) {
  if (!obra) return null;
  const start = toDate(obra.startDate || obra.start_date || obra.createdAt || obra.created_at);
  if (!start) return null;
  const end = toDate(obra.endDate || obra.end_date) || now;
  const days = Math.round(
    (new Date(end.getFullYear(), end.getMonth(), end.getDate()) -
      new Date(start.getFullYear(), start.getMonth(), start.getDate())) /
      86400000
  );
  return days >= 0 ? days : null;
}

export function isWorkFinished(obra) {
  const status = String(obra?.status || '').toLowerCase();
  return (
    Boolean(obra?.endDate || obra?.end_date) ||
    status.includes('conclu') ||
    status.includes('finaliz') ||
    status.includes('entregue')
  );
}

// Obras/serviços que "aconteceram" no período: começaram, terminaram
// ou tiveram lançamento financeiro dentro dele.
export function worksInPeriod(obras, entries, range) {
  const withEntries = new Set(
    filterEntries(entries, { range })
      .map((e) => e.obra_id || e.obraId)
      .filter(Boolean)
  );
  return (obras || []).filter((obra) => {
    if (withEntries.has(obra.id)) return true;
    const start = obra.startDate || obra.start_date || obra.createdAt || obra.created_at;
    const end = obra.endDate || obra.end_date;
    return inRange(start, range) || (end && inRange(end, range));
  });
}

// Ranking por lucro (realizado) de cada obra/serviço no período,
// com duração e contagens. Lançamentos sem obra entram como
// "Empresa (geral)".
export function rankingByWork(obras, entries, range, now = new Date()) {
  const inPeriod = filterEntries(entries, { range });
  const byObra = new Map();
  inPeriod.forEach((entry) => {
    const key = entry.obra_id || entry.obraId || '__geral__';
    if (!byObra.has(key)) byObra.set(key, []);
    byObra.get(key).push(entry);
  });

  const rows = [];
  const seen = new Set();
  (obras || []).forEach((obra) => {
    const list = byObra.get(obra.id) || [];
    const active =
      list.length > 0 ||
      inRange(obra.startDate || obra.start_date || obra.createdAt || obra.created_at, range) ||
      inRange(obra.endDate || obra.end_date, range);
    if (!active) return;
    seen.add(obra.id);
    rows.push({
      obraId: obra.id,
      name: obra.name || 'Sem nome',
      client: obra.client || '',
      status: obra.status || '',
      finished: isWorkFinished(obra),
      durationDays: workDurationDays(obra, now),
      ...summarizeEntries(list),
    });
  });

  if (byObra.has('__geral__')) {
    rows.push({
      obraId: null,
      name: 'Empresa (geral)',
      client: '',
      status: '',
      finished: false,
      durationDays: null,
      ...summarizeEntries(byObra.get('__geral__')),
    });
  }

  return rows.sort((a, b) => b.lucro - a.lucro);
}

export function averageDurationDays(rows) {
  const finished = (rows || []).filter(
    (r) => r.finished && typeof r.durationDays === 'number'
  );
  const base = finished.length
    ? finished
    : (rows || []).filter((r) => typeof r.durationDays === 'number');
  if (!base.length) return null;
  return Math.round(
    base.reduce((sum, r) => sum + r.durationDays, 0) / base.length
  );
}

// ─── Planilha XLSX formatada (Google Sheets / Excel) ─────────────────────
//
// O XLSX é um ZIP de XML em UTF-8. Gerar esse formato diretamente evita
// a dupla codificação que quebrava os acentos no CSV aberto pelo Sheets
// ("Finanças" virava "FinanÃ§as") e permite cabeçalho colorido, negrito,
// larguras de coluna, bordas e valores monetários de verdade, sem
// adicionar uma biblioteca pesada ao aplicativo.

function xmlEscape(value) {
  return String(value ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function normalizeHexColor(value, fallback) {
  const match = String(value || '').trim().match(/^#?([0-9a-f]{6})$/i);
  return match ? match[1].toUpperCase() : fallback;
}

function columnName(index) {
  let n = index + 1;
  let name = '';
  while (n > 0) {
    const rest = (n - 1) % 26;
    name = String.fromCharCode(65 + rest) + name;
    n = Math.floor((n - 1) / 26);
  }
  return name;
}

function excelDateSerial(value) {
  const key = String(value || '').slice(0, 10);
  const match = key.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const utc = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return utc / 86400000 + 25569;
}

function encodeUtf8(text) {
  const bytes = [];
  for (let i = 0; i < text.length; i += 1) {
    let code = text.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff && i + 1 < text.length) {
      const next = text.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        code = 0x10000 + ((code - 0xd800) * 0x400) + (next - 0xdc00);
        i += 1;
      }
    }
    if (code < 0x80) {
      bytes.push(code);
    } else if (code < 0x800) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else if (code < 0x10000) {
      bytes.push(
        0xe0 | (code >> 12),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f)
      );
    } else {
      bytes.push(
        0xf0 | (code >> 18),
        0x80 | ((code >> 12) & 0x3f),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f)
      );
    }
  }
  return Uint8Array.from(bytes);
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes) {
  let crc = 0xffffffff;
  bytes.forEach((byte) => {
    crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  });
  return (crc ^ 0xffffffff) >>> 0;
}

function zipStored(files) {
  const chunks = [];
  const central = [];
  let offset = 0;
  // Data fixa nos metadados do ZIP: o conteúdo é o que importa.
  const dosTime = 0;
  const dosDate = ((2026 - 1980) << 9) | (12 << 5) | 17;

  const push = (bytes) => {
    chunks.push(bytes);
    offset += bytes.length;
  };
  const u16 = (value) => Uint8Array.from([value & 0xff, (value >>> 8) & 0xff]);
  const u32 = (value) =>
    Uint8Array.from([
      value & 0xff,
      (value >>> 8) & 0xff,
      (value >>> 16) & 0xff,
      (value >>> 24) & 0xff,
    ]);

  files.forEach(({ name, content }) => {
    const nameBytes = encodeUtf8(name);
    const data = encodeUtf8(content);
    const crc = crc32(data);
    const localOffset = offset;

    push(u32(0x04034b50));
    push(u16(20));
    push(u16(0x0800)); // nomes em UTF-8
    push(u16(0)); // armazenado, sem compressão
    push(u16(dosTime));
    push(u16(dosDate));
    push(u32(crc));
    push(u32(data.length));
    push(u32(data.length));
    push(u16(nameBytes.length));
    push(u16(0));
    push(nameBytes);
    push(data);

    central.push({ nameBytes, crc, size: data.length, localOffset });
  });

  const centralStart = offset;
  central.forEach(({ nameBytes, crc, size, localOffset }) => {
    push(u32(0x02014b50));
    push(u16(20));
    push(u16(20));
    push(u16(0x0800));
    push(u16(0));
    push(u16(dosTime));
    push(u16(dosDate));
    push(u32(crc));
    push(u32(size));
    push(u32(size));
    push(u16(nameBytes.length));
    push(u16(0)); // extra
    push(u16(0)); // comentário
    push(u16(0)); // disco inicial
    push(u16(0)); // atributos internos
    push(u32(0)); // atributos externos
    push(u32(localOffset));
    push(nameBytes);
  });
  const centralSize = offset - centralStart;

  push(u32(0x06054b50));
  push(u16(0));
  push(u16(0));
  push(u16(central.length));
  push(u16(central.length));
  push(u32(centralSize));
  push(u32(centralStart));
  push(u16(0));

  const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const result = new Uint8Array(total);
  let position = 0;
  chunks.forEach((chunk) => {
    result.set(chunk, position);
    position += chunk.length;
  });
  return result;
}

function bytesToBase64(bytes) {
  const alphabet =
    'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let output = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    output += alphabet[a >> 2];
    output += alphabet[((a & 0x03) << 4) | (b >> 4)];
    output += i + 1 < bytes.length ? alphabet[((b & 0x0f) << 2) | (c >> 6)] : '=';
    output += i + 2 < bytes.length ? alphabet[c & 0x3f] : '=';
  }
  return output;
}

// Planilha completa e formatada: resumo total da empresa no período,
// ranking por obra/serviço e lançamentos com saldo acumulado.
export function buildFinanceXlsx({
  companyName,
  periodLabel,
  entries,
  obras,
  range,
  terms,
  colors,
  now = new Date(),
}) {
  const workLabel = terms?.work || 'Obra';
  const worksLabel = terms?.works || 'Obras';
  const inPeriod = filterEntries(entries, { range }).sort((a, b) =>
    String(entryDateKey(a)).localeCompare(String(entryDateKey(b)))
  );
  const summary = summarizeEntries(inPeriod);
  const ranking = rankingByWork(obras, entries, range, now);
  const periodWorks = worksInPeriod(obras, entries, range);
  const finishedCount = periodWorks.filter(isWorkFinished).length;
  const avgDuration = averageDurationDays(ranking);
  const obraById = new Map((obras || []).map((o) => [o.id, o]));

  const primary = normalizeHexColor(colors?.primary, '1E3A5F');
  const secondary = normalizeHexColor(colors?.secondary, '2E86AB');

  // Fontes: 0 normal, 1 título, 2 seção, 3 cabeçalho, 4 negrito,
  // 5 verde negrito, 6 vermelho negrito, 7 branco, 8 cinza.
  const fonts = [
    '<font><sz val="11"/><name val="Calibri"/></font>',
    '<font><b/><sz val="16"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>',
    '<font><b/><sz val="12"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>',
    '<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>',
    '<font><b/><sz val="11"/><name val="Calibri"/></font>',
    '<font><b/><sz val="11"/><color rgb="FF1E8E4F"/><name val="Calibri"/></font>',
    '<font><b/><sz val="11"/><color rgb="FFC0392B"/><name val="Calibri"/></font>',
    '<font><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>',
    '<font><sz val="11"/><color rgb="FF5B6770"/><name val="Calibri"/></font>',
  ];
  // Preenchimentos: 0/1 obrigatórios do formato, 2 primária,
  // 3 secundária, 4 claro, 5 linha alternada, 6 branco, 7 destaque.
  const fills = [
    '<fill><patternFill patternType="none"/></fill>',
    '<fill><patternFill patternType="gray125"/></fill>',
    `<fill><patternFill patternType="solid"><fgColor rgb="FF${primary}"/><bgColor rgb="FF${primary}"/></patternFill></fill>`,
    `<fill><patternFill patternType="solid"><fgColor rgb="FF${secondary}"/><bgColor rgb="FF${secondary}"/></patternFill></fill>`,
    '<fill><patternFill patternType="solid"><fgColor rgb="FFF2F4F7"/><bgColor rgb="FFF2F4F7"/></patternFill></fill>',
    '<fill><patternFill patternType="solid"><fgColor rgb="FFEAF0F6"/><bgColor rgb="FFEAF0F6"/></patternFill></fill>',
    '<fill><patternFill patternType="solid"><fgColor rgb="FFFFFFFF"/><bgColor rgb="FFFFFFFF"/></patternFill></fill>',
    '<fill><patternFill patternType="solid"><fgColor rgb="FFFFF4D6"/><bgColor rgb="FFFFF4D6"/></patternFill></fill>',
  ];
  const borders = [
    '<border><left/><right/><top/><bottom/><diagonal/></border>',
    '<border>' +
      ['left', 'right', 'top', 'bottom']
        .map((side) => `<${side} style="thin"><color rgb="FFD0D7E3"/></${side}>`)
        .join('') +
      '<diagonal/></border>',
  ];

  const styleIds = new Map();
  const cellXfs = [];
  const styleFor = ({
    font = 0,
    fill = 0,
    border = 0,
    numFmt = 0,
    horizontal,
    vertical = 'center',
    wrap = false,
    indent = 0,
  } = {}) => {
    const key = [font, fill, border, numFmt, horizontal || '', vertical, wrap, indent].join('|');
    if (!styleIds.has(key)) {
      const alignment =
        `<alignment${horizontal ? ` horizontal="${horizontal}"` : ''}` +
        ` vertical="${vertical}"${wrap ? ' wrapText="1"' : ''}` +
        `${indent ? ` indent="${indent}"` : ''}/>`;
      styleIds.set(key, cellXfs.length);
      cellXfs.push(
        `<xf numFmtId="${numFmt}" fontId="${font}" fillId="${fill}" ` +
          `borderId="${border}" xfId="0"` +
          `${numFmt ? ' applyNumberFormat="1"' : ''}` +
          `${font ? ' applyFont="1"' : ''}` +
          `${fill ? ' applyFill="1"' : ''}` +
          `${border ? ' applyBorder="1"' : ''}` +
          ` applyAlignment="1">${alignment}</xf>`
      );
    }
    return styleIds.get(key);
  };

  const MONEY_FMT = 164;
  const DATE_FMT = 165;
  const INTEGER_FMT = 166;

  const rows = [];
  const merges = [];
  let rowNumber = 0;

  const addRow = (cells, { height, merge } = {}) => {
    rowNumber += 1;
    if (merge) merges.push(`${merge[0]}${rowNumber}:${merge[1]}${rowNumber}`);
    const rendered = cells
      .map((cell, index) => {
        if (!cell) return '';
        const ref = `${columnName(index)}${rowNumber}`;
        const style = styleFor(cell.style || {});
        if (cell.value == null || cell.value === '') {
          return `<c r="${ref}" s="${style}"/>`;
        }
        if (typeof cell.value === 'number') {
          return `<c r="${ref}" s="${style}"><v>${cell.value}</v></c>`;
        }
        return (
          `<c r="${ref}" s="${style}" t="inlineStr"><is>` +
          `<t xml:space="preserve">${xmlEscape(cell.value)}</t></is></c>`
        );
      })
      .join('');
    rows.push(
      `<row r="${rowNumber}"${height ? ` ht="${height}" customHeight="1"` : ''}>${rendered}</row>`
    );
    return rowNumber;
  };

  const blankCells = (count, style) =>
    Array.from({ length: count }, () => ({ value: null, style }));

  addRow(
    [
      {
        value: `Finanças — ${companyName || 'Empresa'}`,
        style: { font: 1, fill: 2, horizontal: 'left' },
      },
      ...blankCells(9, { fill: 2 }),
    ],
    { height: 30, merge: ['A', 'J'] }
  );
  addRow(
    [
      { value: 'Período', style: { font: 4, fill: 4, border: 1 } },
      {
        value: periodLabel || '',
        style: { fill: 4, border: 1, horizontal: 'left' },
      },
      ...blankCells(8, { fill: 4, border: 1 }),
    ],
    { height: 22, merge: ['B', 'J'] }
  );
  addRow([], { height: 8 });

  const sectionRow = (label) =>
    addRow(
      [
        {
          value: label,
          style: { font: 2, fill: 3, horizontal: 'left' },
        },
        ...blankCells(9, { fill: 3 }),
      ],
      { height: 24, merge: ['A', 'J'] }
    );

  const headerRow = (labels) =>
    addRow(
      labels.map((label) => ({
        value: label,
        style: {
          font: 3,
          fill: 2,
          border: 1,
          horizontal: 'center',
          wrap: true,
        },
      })),
      { height: 32 }
    );

  sectionRow('RESUMO TOTAL DA EMPRESA');
  const summaryRows = [
    ['Entradas (pagas)', summary.entradas, MONEY_FMT, 5],
    ['Saídas (pagas)', summary.saidas, MONEY_FMT, 6],
    [
      'Lucro no período',
      summary.lucro,
      MONEY_FMT,
      summary.lucro >= 0 ? 5 : 6,
    ],
    ['A receber (pendente)', summary.aReceber, MONEY_FMT, 4],
    ['A pagar (pendente)', summary.aPagar, MONEY_FMT, 4],
    [`${worksLabel} no período`, periodWorks.length, INTEGER_FMT, 4],
    [
      `${worksLabel} concluídas no período`,
      finishedCount,
      INTEGER_FMT,
      4,
    ],
    [
      `Duração média (${terms?.workLower || 'obra'}) em dias`,
      avgDuration,
      INTEGER_FMT,
      4,
    ],
  ];
  summaryRows.forEach(([label, value, numFmt, font], index) => {
    const fill = index % 2 ? 5 : 6;
    addRow(
      [
        { value: label, style: { font: 4, fill, border: 1 } },
        ...blankCells(4, { fill, border: 1 }),
        {
          value,
          style: { font, fill, border: 1, numFmt, horizontal: 'right', indent: 1 },
        },
        ...blankCells(4, { fill, border: 1 }),
      ],
      { height: 21, merge: ['A', 'E'] }
    );
    merges.push(`F${rowNumber}:J${rowNumber}`);
  });
  addRow([], { height: 8 });

  sectionRow(`RESULTADO POR ${workLabel.toUpperCase()}`);
  headerRow([
    workLabel,
    'Cliente',
    'Estado',
    'Duração (dias)',
    'Entradas',
    'Saídas',
    'Lucro',
    'A receber',
    'A pagar',
    '',
  ]);
  merges.push(`I${rowNumber}:J${rowNumber}`);
  ranking.forEach((row, index) => {
    const fill = index % 2 ? 5 : 6;
    const money = (value, font = 0) => ({
      value: Number(value) || 0,
      style: { font, fill, border: 1, numFmt: MONEY_FMT, horizontal: 'right', indent: 1 },
    });
    addRow(
      [
        { value: row.name, style: { font: 4, fill, border: 1, wrap: true } },
        { value: row.client, style: { fill, border: 1, wrap: true } },
        {
          value: row.status,
          style: { fill, border: 1, horizontal: 'center', wrap: true },
        },
        {
          value: row.durationDays,
          style: {
            fill,
            border: 1,
            numFmt: INTEGER_FMT,
            horizontal: 'center',
          },
        },
        money(row.entradas),
        money(row.saidas),
        money(row.lucro, row.lucro >= 0 ? 5 : 6),
        money(row.aReceber),
        money(row.aPagar),
        { value: null, style: { fill, border: 1 } },
      ],
      { height: 30 }
    );
    merges.push(`I${rowNumber}:J${rowNumber}`);
  });
  addRow([], { height: 8 });

  sectionRow('LANÇAMENTOS');
  const entriesHeaderRow = headerRow([
    'Data',
    'Descrição',
    'Categoria',
    workLabel,
    'Cliente',
    'Entrada',
    'Saída',
    'Saldo acumulado',
    'Status',
    'Forma de pagamento',
  ]);
  let balance = 0;
  inPeriod.forEach((entry, index) => {
    const amount = Number(entry.amount) || 0;
    const isIn = entry.type === 'entrada';
    if (entry.status !== 'pendente') {
      balance += isIn ? amount : -amount;
    }
    const obra = obraById.get(entry.obra_id || entry.obraId);
    const fill = index % 2 ? 5 : 6;
    const money = (value, font = 0) => ({
      value,
      style: { font, fill, border: 1, numFmt: MONEY_FMT, horizontal: 'right', indent: 1 },
    });
    addRow(
      [
        {
          value: excelDateSerial(entryDateKey(entry)),
          style: {
            fill,
            border: 1,
            numFmt: DATE_FMT,
            horizontal: 'center',
          },
        },
        {
          value: entry.description || '',
          style: { fill, border: 1, wrap: true },
        },
        { value: entry.category || '', style: { fill, border: 1, wrap: true } },
        {
          value:
            obra?.name ||
            (entry.obra_id || entry.obraId ? '' : 'Empresa (geral)'),
          style: { fill, border: 1, wrap: true },
        },
        { value: obra?.client || '', style: { fill, border: 1, wrap: true } },
        money(isIn ? amount : null, 5),
        money(isIn ? null : amount, 6),
        money(balance, balance >= 0 ? 5 : 6),
        {
          value:
            entry.status === 'pendente'
              ? isIn
                ? 'A receber'
                : 'A pagar'
              : 'Pago',
          style: { fill, border: 1, horizontal: 'center' },
        },
        {
          value: entry.payment_method || entry.paymentMethod || '',
          style: { fill, border: 1, horizontal: 'center', wrap: true },
        },
      ],
      { height: 24 }
    );
  });

  const lastRow = rowNumber;
  const widths = [24, 32, 18, 28, 22, 15, 15, 17, 15, 19];
  const cols = widths
    .map(
      (width, index) =>
        `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`
    )
    .join('');

  const sheetXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>' +
    `<dimension ref="A1:J${lastRow}"/>` +
    '<sheetViews><sheetView workbookViewId="0" showGridLines="0">' +
    '<pane ySplit="2" topLeftCell="A3" activePane="bottomLeft" state="frozen"/>' +
    '<selection pane="bottomLeft" activeCell="A3" sqref="A3"/>' +
    '</sheetView></sheetViews>' +
    '<sheetFormatPr defaultRowHeight="15"/>' +
    `<cols>${cols}</cols>` +
    `<sheetData>${rows.join('')}</sheetData>` +
    (inPeriod.length
      ? `<autoFilter ref="A${entriesHeaderRow}:J${lastRow}"/>`
      : '') +
    `<mergeCells count="${merges.length}">` +
    merges.map((ref) => `<mergeCell ref="${ref}"/>`).join('') +
    '</mergeCells>' +
    '<pageMargins left="0.25" right="0.25" top="0.4" bottom="0.4" header="0.2" footer="0.2"/>' +
    '<pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/>' +
    '</worksheet>';

  const stylesXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<numFmts count="3">' +
    `<numFmt numFmtId="${MONEY_FMT}" formatCode="#,##0.00 €;[Red]-#,##0.00 €"/>` +
    `<numFmt numFmtId="${DATE_FMT}" formatCode="dd/mm/yyyy"/>` +
    `<numFmt numFmtId="${INTEGER_FMT}" formatCode="#,##0"/>` +
    '</numFmts>' +
    `<fonts count="${fonts.length}">${fonts.join('')}</fonts>` +
    `<fills count="${fills.length}">${fills.join('')}</fills>` +
    `<borders count="${borders.length}">${borders.join('')}</borders>` +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    `<cellXfs count="${cellXfs.length}">${cellXfs.join('')}</cellXfs>` +
    '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
    '</styleSheet>';

  const workbookXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    '<workbookPr/>' +
    '<bookViews><workbookView xWindow="0" yWindow="0" windowWidth="18000" windowHeight="9000"/></bookViews>' +
    '<sheets><sheet name="Finanças" sheetId="1" r:id="rId1"/></sheets>' +
    '<calcPr calcId="191029"/>' +
    '</workbook>';

  const contentTypesXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
    '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
    '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
    '<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>' +
    '</Types>';

  const rootRelsXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
    '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>' +
    '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>' +
    '</Relationships>';

  const workbookRelsXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
    '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
    '</Relationships>';

  const coreXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" ' +
    'xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" ' +
    'xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
    `<dc:title>Finanças — ${xmlEscape(companyName || 'Empresa')}</dc:title>` +
    '<dc:creator>Gestor Obras</dc:creator>' +
    '</cp:coreProperties>';

  const appXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" ' +
    'xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">' +
    '<Application>Gestor Obras</Application>' +
    '</Properties>';

  return zipStored([
    { name: '[Content_Types].xml', content: contentTypesXml },
    { name: '_rels/.rels', content: rootRelsXml },
    { name: 'docProps/core.xml', content: coreXml },
    { name: 'docProps/app.xml', content: appXml },
    { name: 'xl/workbook.xml', content: workbookXml },
    { name: 'xl/_rels/workbook.xml.rels', content: workbookRelsXml },
    { name: 'xl/styles.xml', content: stylesXml },
    { name: 'xl/worksheets/sheet1.xml', content: sheetXml },
  ]);
}

export function buildFinanceXlsxBase64(options) {
  return bytesToBase64(buildFinanceXlsx(options));
}
