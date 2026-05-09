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

const knowledgeFiles = [
  'microcimento.md',
  'epoxy.md',
  'pu.md',
  'terrazzo.md',
  'ficar-materials.md',
];

const normalizeTextForMatch = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

const getLastUserMessage = (messages: Array<{ role: 'user' | 'assistant'; content: string }>) => {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    if (messages[index].role === 'user') return messages[index].content;
  }

  return '';
};

const stringifyCompact = (value: unknown, maxLength = 700) => {
  if (value === null || value === undefined || value === '') return '';

  const text = typeof value === 'string' ? value : JSON.stringify(value);
  if (!text) return '';

  return text.length > maxLength ? `${text.slice(0, maxLength)}...` : text;
};

const readString = (row: Record<string, unknown>, key: string) =>
  typeof row[key] === 'string' ? (row[key] as string).trim() : '';

const readNumber = (row: Record<string, unknown>, key: string) =>
  typeof row[key] === 'number' ? row[key] as number : null;

const fetchSupabaseRows = async (
  supabaseUrl: string,
  supabaseAnonKey: string,
  authorization: string,
  table: string,
  query = 'select=*'
) => {
  const response = await fetch(`${supabaseUrl}/rest/v1/${table}?${query}`, {
    headers: {
      apikey: supabaseAnonKey,
      Authorization: authorization,
      Accept: 'application/json',
    },
  });

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    console.warn(`[chat-question] Could not load ${table} context`, data);
    return [];
  }

  return Array.isArray(data) ? data as Array<Record<string, unknown>> : [];
};

const formatObraForContext = (row: Record<string, unknown>, index: number) => {
  const activities = Array.isArray(row.activities) ? row.activities : [];
  const materials = Array.isArray(row.materials) ? row.materials : [];
  const documents = Array.isArray(row.documents) ? row.documents : [];
  const photos = Array.isArray(row.photos) ? row.photos : [];
  const totalArea = readNumber(row, 'total_area_m2');

  return [
    `${index + 1}. ${readString(row, 'name') || 'Obra sem nome'}`,
    `cliente: ${readString(row, 'client') || 'nao informado'}`,
    `status: ${readString(row, 'status') || 'nao informado'}`,
    `endereco: ${readString(row, 'address') || 'nao informado'}`,
    totalArea !== null ? `area_m2: ${totalArea}` : '',
    `inicio: ${readString(row, 'start_date') || 'nao informado'}`,
    `fim: ${readString(row, 'end_date') || 'nao informado'}`,
    `descricao: ${stringifyCompact(row.description, 500) || 'nao informada'}`,
    `atividades: ${stringifyCompact(activities, 900) || '[]'}`,
    `materiais_da_obra: ${stringifyCompact(materials, 1200) || '[]'}`,
    `documentos: ${documents.length}`,
    `fotos: ${photos.length}`,
    `atualizado_em: ${readString(row, 'updated_at') || 'nao informado'}`,
  ].filter(Boolean).join(' | ');
};

const formatMaterialForContext = (row: Record<string, unknown>, index: number) => {
  const price = readNumber(row, 'price');
  const consumption = readNumber(row, 'consumption_per_m2');
  const density = readNumber(row, 'density_kg_per_liter');

  return [
    `${index + 1}. ${readString(row, 'name') || 'Produto sem nome'}`,
    `unidade: ${readString(row, 'unit') || 'nao informada'}`,
    price !== null ? `preco: ${price}` : '',
    consumption !== null ? `consumo_por_m2: ${consumption}` : '',
    density !== null ? `densidade_kg_l: ${density}` : '',
    `ficha_tecnica: ${readString(row, 'technical_sheet') || readString(row, 'technical_sheet_file') || 'nao informada'}`,
    `atualizado_em: ${readString(row, 'updated_at') || readString(row, 'created_at') || 'nao informado'}`,
  ].filter(Boolean).join(' | ');
};

const trimContext = (text: string, maxLength = 18000) => {
  if (text.length <= maxLength) return text;
  return `${text.slice(0, maxLength)}\n\n[Contexto truncado por limite de tamanho. Se precisar, peca uma consulta mais especifica.]`;
};

const buildKnowledgeContext = async () => {
  const loadedFiles = await Promise.all(
    knowledgeFiles.map(async (fileName) => {
      try {
        const content = await Deno.readTextFile(new URL(`./knowledge/${fileName}`, import.meta.url));
        const trimmed = content.trim();

        if (!trimmed) return null;

        return {
          fileName,
          content: `# Fonte: ${fileName}\n${trimmed}`,
        };
      } catch (error) {
        console.warn(`[chat-question] Could not load knowledge file ${fileName}`, error);
        return null;
      }
    })
  );

  const files = loadedFiles.filter((file): file is { fileName: string; content: string } => Boolean(file));
  const text = files.length
    ? [
      'MEMORIA PERSISTENTE EM ARQUIVOS MARKDOWN',
      'Use estas informacoes como base tecnica e institucional complementar aos dados do Supabase.',
      ...files.map((file) => file.content),
    ].join('\n\n---\n\n')
    : 'MEMORIA PERSISTENTE EM ARQUIVOS MARKDOWN\nNenhum arquivo de conhecimento foi carregado.';

  return {
    text: trimContext(text, 14000),
    stats: {
      filesCount: files.length,
      files: files.map((file) => file.fileName),
    },
  };
};

const buildAppContext = async (
  supabaseUrl: string,
  supabaseAnonKey: string,
  authorization: string
) => {
  const [obras, materials] = await Promise.all([
    fetchSupabaseRows(supabaseUrl, supabaseAnonKey, authorization, 'obras', 'select=*&order=created_at.desc'),
    fetchSupabaseRows(supabaseUrl, supabaseAnonKey, authorization, 'materials', 'select=*&order=name.asc'),
  ]);

  const context = [
    'CONTEXTO DO APP GESTOR DE OBRAS',
    `Total de obras disponiveis para este usuario: ${obras.length}`,
    obras.length
      ? obras.map(formatObraForContext).join('\n')
      : 'Nenhuma obra encontrada para este usuario.',
    '',
    `Total de produtos/materiais disponiveis para este usuario: ${materials.length}`,
    materials.length
      ? materials.map(formatMaterialForContext).join('\n')
      : 'Nenhum produto/material encontrado para este usuario.',
  ].join('\n');

  return {
    text: trimContext(context),
    stats: {
      obrasCount: obras.length,
      materialsCount: materials.length,
      obrasSample: obras.slice(0, 5).map((obra) => readString(obra, 'name') || 'Obra sem nome'),
      materialsSample: materials.slice(0, 5).map((material) => readString(material, 'name') || 'Produto sem nome'),
    },
  };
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

  const [appContext, knowledgeContext] = await Promise.all([
    buildAppContext(supabaseUrl, supabaseAnonKey, authorization),
    buildKnowledgeContext(),
  ]);
  const lastUserMessage = normalizeTextForMatch(getLastUserMessage(messages));

  if (
    lastUserMessage.includes('diagnostico do contexto') ||
    lastUserMessage.includes('diagnostico contexto') ||
    lastUserMessage.includes('debug contexto') ||
    lastUserMessage.includes('diagnostico da memoria') ||
    lastUserMessage.includes('debug memoria')
  ) {
    return jsonResponse({
      text: [
        'Diagnostico do contexto do Supabase:',
        `Obras encontradas: ${appContext.stats.obrasCount}`,
        `Materiais/produtos encontrados: ${appContext.stats.materialsCount}`,
        `Exemplos de obras: ${appContext.stats.obrasSample.length ? appContext.stats.obrasSample.join(', ') : 'nenhuma'}`,
        `Exemplos de materiais/produtos: ${appContext.stats.materialsSample.length ? appContext.stats.materialsSample.join(', ') : 'nenhum'}`,
        '',
        'Diagnostico da memoria persistente:',
        `Arquivos carregados: ${knowledgeContext.stats.filesCount}`,
        `Fontes: ${knowledgeContext.stats.files.length ? knowledgeContext.stats.files.join(', ') : 'nenhuma'}`,
        '',
        appContext.stats.obrasCount === 0 && appContext.stats.materialsCount === 0
          ? 'A Edge Function executou, mas nao conseguiu ler obras nem materiais para este usuario. Verifique deploy, login do usuario e policies RLS de SELECT nas tabelas obras e materials.'
          : 'A Edge Function conseguiu ler dados do Supabase para este usuario.',
      ].join('\n'),
      model: 'context-diagnostic',
    });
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
          content: [
            'Voce e um assistente util dentro de um app de gestao de obras.',
            'Responda sempre em portugues, de forma clara e objetiva.',
            'Use o contexto do app abaixo para responder perguntas sobre obras, clientes, status, atividades, materiais e produtos.',
            'Use tambem a memoria persistente em Markdown para responder perguntas tecnicas, materiais, aplicacoes e padroes internos.',
            'Nao invente dados. Se a informacao nao estiver no contexto, diga que nao encontrou essa informacao nos dados disponiveis.',
            appContext.text,
            knowledgeContext.text,
          ].join('\n\n'),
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
