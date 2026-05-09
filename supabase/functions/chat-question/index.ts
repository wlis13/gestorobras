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


const getChatCompletionText = (response: Record<string, unknown>) => {
  const choices = Array.isArray(response.choices) ? response.choices : [];
  const firstChoice = choices[0] as { message?: { content?: unknown } } | undefined;
  const content = firstChoice?.message?.content;

  if (typeof content === 'string') return content.trim();

  if (Array.isArray(content)) {
    return content
      .map((part) => (
        part && typeof part === 'object' && typeof (part as { text?: unknown }).text === 'string'
          ? (part as { text: string }).text
          : ''
      ))
      .filter(Boolean)
      .join('\n')
      .trim();
  }

  return '';

};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }


  const groqKey = Deno.env.get('GROQ_API_KEY');

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const authorization = req.headers.get('Authorization');

  if (!groqKey) {
    return jsonResponse({ error: 'GROQ_API_KEY is not configured' }, 500);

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


  const model = Deno.env.get('GROQ_MODEL') || 'llama-3.1-8b-instant';
  const groqResponse = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${groqKey}`,

      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,

      messages: [
        {
          role: 'system',
          content: 'Voce e um assistente util dentro de um app de gestao de obras. Responda sempre em portugues, de forma clara e objetiva.',
        },
        ...messages,
      ],
    }),
  });

  const data = await groqResponse.json().catch(() => ({}));

  if (!groqResponse.ok) {
    return jsonResponse(
      { error: data?.error?.message || 'Groq request failed' },
      groqResponse.status
    );
  }

  const text = getChatCompletionText(data);

  if (!text) {
    console.warn('[chat-question] Groq chat completion without content', {
      responseId: data?.id,
      choicesLength: Array.isArray(data?.choices) ? data.choices.length : 0,
      finishReason: Array.isArray(data?.choices) ? data.choices[0]?.finish_reason : null,
    });

    return jsonResponse({ error: 'Groq returned an empty response' }, 502);
  }

  return jsonResponse({ text, model });
});
