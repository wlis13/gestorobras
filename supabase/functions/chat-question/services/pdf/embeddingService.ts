const EMBEDDING_TIMEOUT_MS = 12000;

const withTimeout = (timeoutMs: number) => {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  return {
    signal: controller.signal,
    clear: () => clearTimeout(timeoutId),
  };
};

export const getEmbeddingConfig = () => ({
  apiKey: Deno.env.get('EMBEDDING_API_KEY') || '',
  baseUrl: (Deno.env.get('EMBEDDING_BASE_URL') || 'https://api.openai.com/v1').replace(/\/$/, ''),
  model: Deno.env.get('EMBEDDING_MODEL') || 'text-embedding-3-small',
  dimensions: Number(Deno.env.get('EMBEDDING_DIMENSIONS') || '0'),
  task: Deno.env.get('EMBEDDING_TASK') || '',
});

const shouldUseJinaTaskParams = (baseUrl: string, model: string) =>
  baseUrl.includes('api.jina.ai') &&
  !model.includes('v2');

export const createEmbedding = async (
  input: string,
  task: 'retrieval.query' | 'retrieval.passage' = 'retrieval.query'
): Promise<number[]> => {
  const config = getEmbeddingConfig();

  if (!config.apiKey) {
    throw new Error('EMBEDDING_API_KEY nao configurada.');
  }

  const timeout = withTimeout(EMBEDDING_TIMEOUT_MS);

  try {
    const response = await fetch(`${config.baseUrl}/embeddings`, {
      method: 'POST',
      signal: timeout.signal,
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: config.model,
        input,
        ...(config.dimensions > 0 ? { dimensions: config.dimensions } : {}),
        ...(shouldUseJinaTaskParams(config.baseUrl, config.model)
          ? { task: config.task || task }
          : {}),
      }),
    });
    const data = await response.json().catch(() => null);

    if (!response.ok) {
      throw new Error(
        data?.error?.message ||
        data?.detail?.[0]?.msg ||
        data?.detail ||
        `Embedding API retornou ${response.status}.`
      );
    }

    const embedding = data?.data?.[0]?.embedding;
    if (!Array.isArray(embedding)) {
      throw new Error('Embedding API nao retornou vetor valido.');
    }

    return embedding;
  } finally {
    timeout.clear();
  }
};

export const createEmbeddings = async (inputs: string[]) => {
  const embeddings: number[][] = [];

  for (const input of inputs) {
    embeddings.push(await createEmbedding(input, 'retrieval.passage'));
  }

  return embeddings;
};
