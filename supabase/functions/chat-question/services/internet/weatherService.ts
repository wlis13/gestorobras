import { getCached, setCached } from './cacheService.ts';
import type { InternetResult } from './internetTypes.ts';

const WEATHER_CACHE_TTL_MS = 10 * 60 * 1000;
const WEATHER_TIMEOUT_MS = 4500;

const withTimeout = (timeoutMs: number) => {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  return {
    signal: controller.signal,
    clear: () => clearTimeout(timeoutId),
  };
};

export const getWeatherSummary = async (location: string): Promise<{
  result: InternetResult | null;
  error: string | null;
}> => {
  const apiKey = Deno.env.get('OPENWEATHER_API_KEY');

  if (!apiKey) {
    return {
      result: null,
      error: 'OPENWEATHER_API_KEY nao configurada.',
    };
  }

  const normalizedLocation = location.trim();
  if (!normalizedLocation) {
    return {
      result: null,
      error: 'Localizacao nao informada para consulta de clima.',
    };
  }

  const cacheKey = `weather:${normalizedLocation.toLowerCase()}`;
  const cached = getCached<InternetResult>(cacheKey);
  if (cached) return { result: cached, error: null };

  const timeout = withTimeout(WEATHER_TIMEOUT_MS);

  try {
    const params = new URLSearchParams({
      q: normalizedLocation,
      appid: apiKey,
      units: 'metric',
      lang: 'pt_br',
    });
    const response = await fetch(`https://api.openweathermap.org/data/2.5/weather?${params}`, {
      signal: timeout.signal,
    });
    const data = await response.json().catch(() => null);

    if (!response.ok) {
      return {
        result: null,
        error: data?.message ? `OpenWeather: ${data.message}` : `OpenWeather retornou ${response.status}.`,
      };
    }

    const temperature = typeof data?.main?.temp === 'number' ? Math.round(data.main.temp) : null;
    const feelsLike = typeof data?.main?.feels_like === 'number' ? Math.round(data.main.feels_like) : null;
    const humidity = typeof data?.main?.humidity === 'number' ? data.main.humidity : null;
    const wind = typeof data?.wind?.speed === 'number' ? data.wind.speed : null;
    const description = data?.weather?.[0]?.description || 'sem descricao';
    const cityName = data?.name || normalizedLocation;

    const result: InternetResult = {
      provider: 'OpenWeather',
      title: `Clima atual em ${cityName}`,
      summary: [
        temperature !== null ? `temperatura ${temperature}°C` : '',
        feelsLike !== null ? `sensacao ${feelsLike}°C` : '',
        humidity !== null ? `humidade ${humidity}%` : '',
        wind !== null ? `vento ${wind} m/s` : '',
        `condicao: ${description}`,
      ].filter(Boolean).join(', '),
      sourceUrl: 'https://openweathermap.org/current',
    };

    setCached(cacheKey, result, WEATHER_CACHE_TTL_MS);
    return { result, error: null };
  } catch (error) {
    return {
      result: null,
      error: error instanceof Error ? `OpenWeather: ${error.message}` : 'Erro ao consultar OpenWeather.',
    };
  } finally {
    timeout.clear();
  }
};
