export type InternetResult = {
  provider: string;
  title: string;
  summary: string;
  sourceUrl?: string;
};

export type InternetContext = {
  used: boolean;
  reason: string;
  text: string;
  results: InternetResult[];
  errors: string[];
};

export type InternetDecision = {
  shouldUse: boolean;
  needsWeather: boolean;
  needsSearch: boolean;
  reason: string;
  query: string;
  location?: string;
};
