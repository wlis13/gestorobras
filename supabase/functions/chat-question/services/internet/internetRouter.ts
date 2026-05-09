import { searchWeb } from './searchService.ts';
import { getWeatherSummary } from './weatherService.ts';
import type { InternetContext, InternetDecision, InternetResult } from './internetTypes.ts';

const normalize = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

const includesAny = (text: string, keywords: string[]) =>
  keywords.some((keyword) => text.includes(normalize(keyword)));

const extractLocation = (message: string) => {
  const match = message.match(/\b(?:em|para|na|no)\s+([A-Za-zÀ-ÿ\s-]{3,60})(?:[?.!,]|$)/i);
  return match?.[1]?.trim();
};

export const shouldUseInternet = (message: string): InternetDecision => {
  const normalized = normalize(message);
  const needsWeather = includesAny(normalized, [
    'clima',
    'tempo',
    'temperatura',
    'chuva',
    'humidade',
    'umidade',
    'vento',
    'condicoes para aplicacao',
    'condicoes para aplicação',
  ]);
  const needsSearch = includesAny(normalized, [
    'pesquise',
    'buscar na internet',
    'procure na internet',
    'noticia',
    'noticias',
    'preco atual',
    'preço atual',
    'fornecedor',
    'fornecedores',
    'norma recente',
    'normas recentes',
    'atualizado',
    'mais recente',
    'hoje',
    'agora',
  ]);

  return {
    shouldUse: needsWeather || needsSearch,
    needsWeather,
    needsSearch,
    reason: needsWeather
      ? 'Pergunta depende de clima/condicoes atuais.'
      : needsSearch
        ? 'Pergunta depende de informacao externa atualizada.'
        : 'Pergunta pode ser respondida com contexto interno.',
    query: message,
    location: extractLocation(message),
  };
};

const formatInternetText = (results: InternetResult[], errors: string[], reason: string) => {
  if (results.length === 0) {
    return [
      'INFORMACOES EXTERNAS CONTROLADAS',
      `Decisao: ${reason}`,
      errors.length
        ? `Nao foi possivel obter dados externos: ${errors.join(' | ')}`
        : 'Nenhuma consulta externa foi necessaria.',
    ].join('\n');
  }

  return [
    'INFORMACOES EXTERNAS CONTROLADAS',
    `Decisao: ${reason}`,
    'Use estas informacoes como dados externos recentes. Diferencie de dados internos do app.',
    ...results.map((result, index) => [
      `${index + 1}. ${result.title}`,
      `Fonte: ${result.provider}${result.sourceUrl ? ` - ${result.sourceUrl}` : ''}`,
      `Resumo: ${result.summary}`,
    ].join('\n')),
    errors.length ? `Avisos: ${errors.join(' | ')}` : '',
  ].filter(Boolean).join('\n\n');
};

export const buildInternetContext = async (message: string): Promise<InternetContext> => {
  const decision = shouldUseInternet(message);

  if (!decision.shouldUse) {
    return {
      used: false,
      reason: decision.reason,
      text: 'INFORMACOES EXTERNAS CONTROLADAS\nNenhuma consulta externa foi necessaria para esta pergunta.',
      results: [],
      errors: [],
    };
  }

  const results: InternetResult[] = [];
  const errors: string[] = [];

  if (decision.needsWeather) {
    if (decision.location) {
      const weather = await getWeatherSummary(decision.location);
      if (weather.result) results.push(weather.result);
      if (weather.error) errors.push(weather.error);
    } else {
      errors.push('Pergunta pede clima, mas nao informou localizacao.');
    }
  }

  if (decision.needsSearch) {
    const search = await searchWeb(decision.query);
    results.push(...search.results);
    if (search.error) errors.push(search.error);
  }

  return {
    used: true,
    reason: decision.reason,
    text: formatInternetText(results, errors, decision.reason),
    results,
    errors,
  };
};
