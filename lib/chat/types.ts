/** Tipos do chat, usados no servidor e no navegador. */

/** Nome da assistente (só o primeiro nome). */
export const AGENT_NAME = 'Clara';

/** Mensagem no formato que a API do Claude entende. O navegador guarda a conversa e devolve a cada pedido. */
export type ApiBlock =
  | { type: 'text'; text: string }
  | { type: 'tool_use'; id: string; name: string; input: Record<string, unknown> }
  | { type: 'tool_result'; tool_use_id: string; content: string; is_error?: boolean };
export type ApiMsg = { role: 'user' | 'assistant'; content: string | ApiBlock[] };

/** O que o chat mostra além do texto: algo que foi criado ou encontrado na plataforma. */
export type Card = {
  kind: 'roteiro' | 'artigo' | 'ideia' | 'publico' | 'tema' | 'marca' | 'post';
  title: string;
  subtitle?: string;
  /** Texto para ler ali mesmo (ex.: a fala do roteiro). */
  body?: string;
  href?: string;
};

/** Pergunta com opções para clicar. */
export type Ask = { id: string; question: string; options: string[]; multiple: boolean };

/** Linhas que o servidor envia (uma por linha, em JSON). */
export type ChatEvent =
  | { t: 'status'; text: string }
  | { t: 'text'; text: string }
  | { t: 'cards'; cards: Card[] }
  | { t: 'ask'; ask: Ask }
  | { t: 'done'; messages: ApiMsg[] }
  | { t: 'error'; text: string; reset?: boolean };
