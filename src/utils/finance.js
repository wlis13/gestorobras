// src/utils/finance.js
//
// Lógica pura do módulo Finanças (sem React Native): totais, lucro por
// obra/serviço, ranking, duração e geração da planilha CSV. Separada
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

// ─── Planilha CSV (Google Sheets / Excel, pt: ; e decimal com vírgula) ───

function csvCell(value) {
  const text = String(value ?? '');
  return /[";\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function csvMoney(value) {
  return (Number(value) || 0).toFixed(2).replace('.', ',');
}

function csvDate(value) {
  const key = String(value || '').slice(0, 10);
  const match = key.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : key;
}

// Planilha completa: resumo total da empresa no período, ranking por
// obra/serviço e lançamentos com saldo acumulado.
export function buildFinanceCsv({
  companyName,
  periodLabel,
  entries,
  obras,
  range,
  terms,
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

  const lines = [];
  const push = (cells) => lines.push(cells.map(csvCell).join(';'));

  push([`Finanças — ${companyName || 'Empresa'}`]);
  push(['Período', periodLabel || '']);
  push([]);
  push(['RESUMO TOTAL DA EMPRESA']);
  push(['Entradas (pagas)', csvMoney(summary.entradas)]);
  push(['Saídas (pagas)', csvMoney(summary.saidas)]);
  push(['Lucro no período', csvMoney(summary.lucro)]);
  push(['A receber (pendente)', csvMoney(summary.aReceber)]);
  push(['A pagar (pendente)', csvMoney(summary.aPagar)]);
  push([`${worksLabel} no período`, periodWorks.length]);
  push([`${worksLabel} concluídas no período`, finishedCount]);
  push([
    `Duração média (${terms?.workLower || 'obra'}) em dias`,
    avgDuration == null ? '' : avgDuration,
  ]);
  push([]);
  push([`RESULTADO POR ${workLabel.toUpperCase()}`]);
  push([
    workLabel,
    'Cliente',
    'Estado',
    'Duração (dias)',
    'Entradas',
    'Saídas',
    'Lucro',
    'A receber',
    'A pagar',
  ]);
  ranking.forEach((row) => {
    push([
      row.name,
      row.client,
      row.status,
      row.durationDays == null ? '' : row.durationDays,
      csvMoney(row.entradas),
      csvMoney(row.saidas),
      csvMoney(row.lucro),
      csvMoney(row.aReceber),
      csvMoney(row.aPagar),
    ]);
  });
  push([]);
  push(['LANÇAMENTOS']);
  push([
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
  inPeriod.forEach((entry) => {
    const amount = Number(entry.amount) || 0;
    const isIn = entry.type === 'entrada';
    if (entry.status !== 'pendente') {
      balance += isIn ? amount : -amount;
    }
    const obra = obraById.get(entry.obra_id || entry.obraId);
    push([
      csvDate(entryDateKey(entry)),
      entry.description || '',
      entry.category || '',
      obra?.name || (entry.obra_id || entry.obraId ? '' : 'Empresa (geral)'),
      obra?.client || '',
      isIn ? csvMoney(amount) : '',
      isIn ? '' : csvMoney(amount),
      csvMoney(balance),
      entry.status === 'pendente'
        ? isIn
          ? 'A receber'
          : 'A pagar'
        : 'Pago',
      entry.payment_method || entry.paymentMethod || '',
    ]);
  });

  // BOM para o Excel/Sheets reconhecer acentos.
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}
