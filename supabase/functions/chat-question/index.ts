const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json',
    },
  });

const normalizeMessages = (messages: unknown) => {
  if (!Array.isArray(messages)) return [];

  return messages
    .filter((message) => (
      message &&
      typeof message === 'object' &&
      ['user', 'assistant'].includes((message as { role?: string }).role ?? '') &&
      typeof (message as { content?: unknown }).content === 'string'
    ))
    .slice(-20)
    .map((message) => ({
      role: (message as { role: 'user' | 'assistant' }).role,
      content: (message as { content: string }).content.slice(0, 4000),
    }));
};

const getOpenAIText = (response: Record<string, unknown>) => {
  if (typeof response.output_text === 'string') {
    return response.output_text.trim();
  }

  const output = Array.isArray(response.output) ? response.output : [];
  return output
    .flatMap((item) => (
      item && typeof item === 'object' && Array.isArray((item as { content?: unknown }).content)
        ? (item as { content: Array<{ text?: string }> }).content
        : []
    ))
    .map((content) => content.text ?? '')
    .filter(Boolean)
    .join('\n')
    .trim();
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  const openAIKey = Deno.env.get('OPENAI_API_KEY');
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const authorization = req.headers.get('Authorization');

  if (!openAIKey) {
    return jsonResponse({ error: 'OPENAI_API_KEY is not configured' }, 500);
  }

  if (!supabaseUrl || !supabaseAnonKey || !authorization) {
    return jsonResponse({ error: 'Unauthorized' }, 401);
  }

  const userResponse = await fetch(`${supabaseUrl}/auth/v1/user`, {
    headers: {
      apikey: supabaseAnonKey,
      Authorization: authorization,
    },
  });

  if (!userResponse.ok) {
    return jsonResponse({ error: 'Unauthorized' }, 401);
  }

  const body = await req.json().catch(() => ({}));
  const messages = normalizeMessages(body.messages);

  if (messages.length === 0) {
    return jsonResponse({ error: 'Message is required' }, 400);
  }

  const model = Deno.env.get('OPENAI_MODEL') || 'gpt-4.1-mini';
  const openAIResponse = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${openAIKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      instructions: 'Voce e um assistente util dentro de um app de gestao de obras. Responda sempre em portugues, de forma clara e objetiva.',
      input: messages,
    }),
  });

  const data = await openAIResponse.json().catch(() => ({}));

  if (!openAIResponse.ok) {
    return jsonResponse(
      { error: data?.error?.message || 'OpenAI request failed' },
      openAIResponse.status
    );
  }

  return jsonResponse({
    text: getOpenAIText(data) || 'Nao consegui gerar uma resposta agora.',
    model,
  });
});
