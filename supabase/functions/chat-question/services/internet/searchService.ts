import { getCached, setCached } from './cacheService.ts';
import type { InternetResult } from './internetTypes.ts';

const SEARCH_CACHE_TTL_MS = 20 * 60 * 1000;
const SEARCH_TIMEOUT_MS = 5500;

const withTimeout = (timeoutMs: number) => {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  return {
    signal: controller.signal,
    clear: () => clearTimeout(timeoutId),
  };
};

const compactSnippet = (text: string, maxLength = 320) => {
  const compact = text.replace(/\s+/g, ' ').trim();
  return compact.length > maxLength ? `${compact.slice(0, maxLength)}...` : compact;
};

export const searchWeb = async (query: string): Promise<{
  results: InternetResult[];
  error: string | null;
}> => {
  const apiKey = Deno.env.get('BRAVE_SEARCH_API_KEY');

  if (!apiKey) {
    return {
      results: [],
      error: 'BRAVE_SEARCH_API_KEY nao configurada.',
    };
  }

  const normalizedQuery = query.trim();
  if (!normalizedQuery) {
    return {
      results: [],
      error: 'Consulta web vazia.',
    };
  }

  const cacheKey = `search:${normalizedQuery.toLowerCase()}`;
  const cached = getCached<InternetResult[]>(cacheKey);
  if (cached) return { results: cached, error: null };

  const timeout = withTimeout(SEARCH_TIMEOUT_MS);

  try {
    const params = new URLSearchParams({
      q: normalizedQuery,
      count: '5',
      search_lang: 'pt-br',
      country: 'br',
      safesearch: 'moderate',
    });
    const response = await fetch(`https://api.search.brave.com/res/v1/web/search?${params}`, {
      signal: timeout.signal,
      headers: {
        Accept: 'application/json',
        'X-Subscription-Token': apiKey,
      },
    });
    const data = await response.json().catch(() => null);

    if (!response.ok) {
      return {
        results: [],
        error: data?.message ? `Brave Search: ${data.message}` : `Brave Search retornou ${response.status}.`,
      };
    }

    const results = Array.isArray(data?.web?.results)
      ? data.web.results.slice(0, 5).map((item: Record<string, unknown>) => ({
        provider: 'Brave Search',
        title: typeof item.title === 'string' ? item.title : 'Resultado web',
        summary: compactSnippet(
          [
            typeof item.description === 'string' ? item.description : '',
            typeof item.extra_snippets?.[0] === 'string' ? item.extra_snippets[0] : '',
          ].filter(Boolean).join(' ')
        ),
        sourceUrl: typeof item.url === 'string' ? item.url : undefined,
      }))
      : [];

    setCached(cacheKey, results, SEARCH_CACHE_TTL_MS);
    return { results, error: null };
  } catch (error) {
    return {
      results: [],
      error: error instanceof Error ? `Brave Search: ${error.message}` : 'Erro ao consultar Brave Search.',
    };
  } finally {
    timeout.clear();
  }
};
