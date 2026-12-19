// src/services/integrationService.js
//
// Integrações externas da empresa (primeira: Moloni, faturação
// certificada em Portugal).
//
// Regras desta integração:
//   - Cada empresa conecta a PRÓPRIA conta Moloni. Nunca usar a conta
//     de uma empresa para emitir fatura por outra.
//   - A fatura oficial sai pelo Moloni (programa certificado pela
//     Autoridade Tributária); o Gestor Obras envia os dados da obra/
//     orçamento e recebe o documento emitido.
//   - A API do Moloni está disponível a partir do plano Flex (e Pro).
//   - Tokens OAuth NUNCA ficam no aparelho em texto puro. Quando o
//     OAuth real for ativado, a troca do código por token e a guarda
//     dos tokens acontecem no servidor (Supabase Edge Function), com
//     acesso restrito por empresa (RLS) e segredos só no servidor.
//     O app só recebe o estado da conexão (conectado/não conectado).
//
// Estado atual: ainda não há registro de desenvolvedor Moloni nem
// credenciais configuradas, então a conexão fica "aguardando
// ativação". Nada aqui chama a API real nem finge que conectou.

export const MOLONI_INTEGRATION = {
  id: 'moloni',
  name: 'Moloni',
  // Virar para true somente quando o registro de desenvolvedor
  // Moloni existir e a Edge Function de OAuth estiver publicada
  // com os segredos configurados no servidor.
  oauthEnabled: false,
  // Nome planejado da Edge Function que fará o OAuth no servidor.
  edgeFunctionName: 'moloni-oauth',
};

// Integração é assunto de administração da empresa: só owner/admin,
// mesmo padrão de Finanças (canAccessFinances). Funcionário (member)
// não vê o menu nem a tela.
export function canManageIntegrations(user) {
  return ['owner', 'admin'].includes(user?.company_role);
}

// Estado da conexão Moloni da empresa logada.
// Hoje retorna sempre "não conectado / aguardando ativação", porque o
// OAuth ainda não foi ativado. Quando a Edge Function existir, esta
// função passa a consultar o servidor (nunca tokens no aparelho) e
// devolve { connected, status, companyName? } da própria empresa.
export async function getMoloniIntegrationStatus() {
  if (!MOLONI_INTEGRATION.oauthEnabled) {
    return {
      connected: false,
      configured: false,
      status: 'awaiting_activation',
    };
  }
  // OAuth ativado no futuro: consultar a Edge Function aqui.
  return {
    connected: false,
    configured: true,
    status: 'not_connected',
  };
}

// Início da conexão com o Moloni.
// Sem credenciais configuradas, devolve um resultado claro de
// "aguardando ativação" para a tela mostrar um aviso amigável,
// sem erro e sem fingir que conectou.
// Com o OAuth real, este é o ponto que abrirá a página oficial do
// Moloni para o administrador autorizar a própria conta; o retorno
// (código de autorização) será tratado no servidor.
export async function startMoloniConnection() {
  if (!MOLONI_INTEGRATION.oauthEnabled) {
    return {
      ok: false,
      reason: 'awaiting_activation',
      message:
        'A integração com o Moloni está sendo preparada e ainda aguarda ativação. Assim que estiver liberada, você poderá conectar a conta Moloni da sua empresa por aqui.',
    };
  }
  return {
    ok: false,
    reason: 'not_implemented',
    message: 'A conexão com o Moloni ainda não está disponível.',
  };
}
