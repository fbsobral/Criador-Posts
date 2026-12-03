import Anthropic from '@anthropic-ai/sdk';
import { getCtx } from '@/lib/ctx';
import { AI_LIGHT_MODEL } from '@/lib/ai/generate';
import { CHAT_SYSTEM, buildState } from '@/lib/chat/prompt';
import { TOOLS, TOOL_NAMES, ToolError, runTool } from '@/lib/chat/tools';
import type { ApiBlock, ApiMsg, ChatEvent } from '@/lib/chat/types';
import { TOO_MANY, rateLimit } from '@/lib/rate-limit';

export const maxDuration = 300;

const MAX_STEPS = 8; // chamadas ao modelo por mensagem do usuário
const MAX_HISTORY = 40;

const STATUS: Record<string, string> = {
  salvar_sobre_marca: 'Guardando…',
  criar_publico: 'Montando o perfil do público…',
  criar_tema: 'Organizando os temas…',
  criar_ideias: 'Pensando nas ideias (cerca de 20 segundos)…',
  escrever_roteiro: 'Escrevendo o roteiro (cerca de 30 a 60 segundos)…',
  criar_post: 'Escrevendo o post (leva cerca de 1 minuto)…',
  ajustar_roteiro: 'Ajustando o roteiro (cerca de 30 segundos)…',
  escrever_artigo: 'Escrevendo o artigo (pode levar 1 ou 2 minutos)…',
  listar_conteudos: 'Consultando…',
};

const clip = (s: unknown, n: number) => String(s ?? '').slice(0, n);

/** A conversa vem do navegador: aceita só o formato esperado (texto, pedidos de ferramenta e resultados), com limites. */
function cleanMessages(raw: unknown): ApiMsg[] | null {
  if (!Array.isArray(raw) || !raw.length || raw.length > 300) return null;
  const out: ApiMsg[] = [];
  for (const m of raw as { role?: unknown; content?: unknown }[]) {
    if (m?.role !== 'user' && m?.role !== 'assistant') return null;
    if (typeof m.content === 'string') { if (!m.content.trim()) return null; out.push({ role: m.role, content: clip(m.content, m.role === 'user' ? 8000 : 6000) }); continue; }
    if (!Array.isArray(m.content) || !m.content.length || m.content.length > 8) return null;
    const blocks: ApiBlock[] = [];
    for (const b of m.content as Record<string, unknown>[]) {
      if (b?.type === 'text' && typeof b.text === 'string' && b.text.trim()) blocks.push({ type: 'text', text: clip(b.text, 8000) });
      else if (b?.type === 'tool_use' && m.role === 'assistant' && typeof b.id === 'string' && TOOL_NAMES.has(String(b.name)) && b.input && typeof b.input === 'object' && JSON.stringify(b.input).length < 8000) blocks.push({ type: 'tool_use', id: clip(b.id, 80), name: String(b.name), input: b.input as Record<string, unknown> });
      else if (b?.type === 'tool_result' && m.role === 'user' && typeof b.tool_use_id === 'string') blocks.push({ type: 'tool_result', tool_use_id: clip(b.tool_use_id, 80), content: clip(b.content, 3500), ...(b.is_error ? { is_error: true } : {}) });
      else return null;
    }
    if (!blocks.length) return null;
    out.push({ role: m.role, content: blocks });
  }
  return out;
}

const blocksOf = (m: ApiMsg): ApiBlock[] => (typeof m.content === 'string' ? [{ type: 'text', text: m.content }] : m.content);

/** A API exige: começa e termina no usuário, papéis alternados e todo pedido de ferramenta respondido na mensagem seguinte. */
function consistent(msgs: ApiMsg[]): boolean {
  if (!msgs.length || msgs[0].role !== 'user' || msgs[msgs.length - 1].role !== 'user') return false;
  const first = blocksOf(msgs[0]);
  if (first.some((b) => b.type === 'tool_result')) return false;
  for (let i = 0; i < msgs.length; i++) {
    if (i && msgs[i].role === msgs[i - 1].role) return false;
    const uses = msgs[i].role === 'assistant' ? blocksOf(msgs[i]).filter((b) => b.type === 'tool_use') : [];
    if (uses.length) {
      const next = msgs[i + 1];
      if (!next) return false;
      const answered = new Set(blocksOf(next).filter((b) => b.type === 'tool_result').map((b) => (b as { tool_use_id: string }).tool_use_id));
      if (!uses.every((u) => answered.has((u as { id: string }).id))) return false;
    }
    if (msgs[i].role === 'user' && i) {
      const results = blocksOf(msgs[i]).filter((b) => b.type === 'tool_result');
      const prev = blocksOf(msgs[i - 1]).filter((b) => b.type === 'tool_use').map((b) => (b as { id: string }).id);
      if (results.some((r) => !prev.includes((r as { tool_use_id: string }).tool_use_id))) return false;
    }
  }
  return true;
}

/** Conversa muito longa: guarda o final, recomeçando de uma fala do usuário (sem deixar um resultado de ferramenta sem o seu pedido). */
function trim(msgs: ApiMsg[]): ApiMsg[] {
  if (msgs.length <= MAX_HISTORY) return msgs;
  let i = msgs.length - MAX_HISTORY;
  while (i < msgs.length && !(msgs[i].role === 'user' && !blocksOf(msgs[i]).some((b) => b.type === 'tool_result'))) i++;
  return msgs.slice(i);
}

const friendly = (e: unknown) => {
  const status = (e as { status?: number })?.status;
  if (status === 429 || status === 529 || status === 503) return 'A IA está muito ocupada agora. Espere um instante e tente de novo.';
  if (status === 401 || status === 403) return 'A IA não está configurada corretamente neste servidor.';
  return 'Não consegui responder agora. Tente de novo em instantes.';
};

/** Chat da assistente: o Claude conversa e aciona as ferramentas do app. A conversa fica no navegador; a cada mensagem o servidor monta o retrato atual da marca, roda o ciclo (modelo → ferramenta → modelo) e devolve o que mudou. */
export async function POST(req: Request) {
  const c = await getCtx();
  if (!c) return Response.json({ error: 'Não autorizado' }, { status: 401 });
  if (!rateLimit(`chat:${c.userId}`, 60, 10 * 60_000)) return Response.json(TOO_MANY, { status: 429 });
  const body = (await req.json().catch(() => null)) as { messages?: unknown } | null;
  const cleaned = cleanMessages(body?.messages);
  const history = cleaned ? trim(cleaned) : null;
  if (!history || !consistent(history)) return Response.json({ error: 'Conversa inválida.', reset: true }, { status: 400 });

  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(ctl) {
      const send = (e: ChatEvent) => { try { ctl.enqueue(enc.encode(`${JSON.stringify(e)}\n`)); } catch { /* o navegador fechou a conversa */ } };
      const fresh: ApiMsg[] = []; // o que esta rodada acrescenta à conversa
      try {
        if (process.env.AI_MOCK === '1') {
          const last = history[history.length - 1], said = typeof last.content === 'string' ? last.content : '';
          await new Promise((r) => setTimeout(r, 500));
          if (/pergunta|escolh/i.test(said)) {
            const id = `mock_${Date.now()}`;
            fresh.push({ role: 'assistant', content: [{ type: 'tool_use', id, name: 'perguntar', input: { pergunta: 'Para quem é esse conteúdo?', opcoes: ['Jovens', 'Famílias', 'Público geral'] } }] });
            send({ t: 'ask', ask: { id, question: 'Para quem é esse conteúdo?', options: ['Jovens', 'Famílias', 'Público geral'], multiple: false } });
          } else {
            send({ t: 'text', text: 'Modo simulado (AI_MOCK=1). Diga "pergunta" para ver uma pergunta com opções.' });
            fresh.push({ role: 'assistant', content: 'Modo simulado (AI_MOCK=1).' });
          }
          send({ t: 'done', messages: fresh });
          return;
        }
        if (!process.env.ANTHROPIC_API_KEY) { send({ t: 'error', text: 'A IA não está configurada neste servidor (ANTHROPIC_API_KEY).' }); return; }
        const client = new Anthropic();
        const system = [
          { type: 'text' as const, text: CHAT_SYSTEM, cache_control: { type: 'ephemeral' as const } },
          { type: 'text' as const, text: `ESTADO DA PLATAFORMA (agora)\n${await buildState(c)}` },
        ];
        const convo: ApiMsg[] = [...history];
        for (let step = 0; step < MAX_STEPS; step++) {
          const res = await client.beta.messages.create({
            model: AI_LIGHT_MODEL, max_tokens: 2500, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default', output_config: { effort: 'medium' }, // conversa e escolha de ferramenta: medium basta (e responde mais rápido)
            system, tools: TOOLS as unknown as Anthropic.Beta.BetaTool[], tool_choice: { type: 'auto', disable_parallel_tool_use: true },
            messages: convo as Anthropic.Beta.BetaMessageParam[],
          });
          const content: ApiBlock[] = [];
          for (const b of res.content) {
            if (b.type === 'text' && b.text.trim()) { content.push({ type: 'text', text: b.text }); send({ t: 'text', text: b.text }); }
            else if (b.type === 'tool_use') content.push({ type: 'tool_use', id: b.id, name: b.name, input: (b.input ?? {}) as Record<string, unknown> });
          }
          const uses = content.filter((b): b is Extract<ApiBlock, { type: 'tool_use' }> => b.type === 'tool_use');
          if (!content.length) { send({ t: 'text', text: 'Pode repetir de outro jeito?' }); fresh.push({ role: 'assistant', content: 'Pode repetir de outro jeito?' }); break; }
          const assistant: ApiMsg = { role: 'assistant', content };
          convo.push(assistant); fresh.push(assistant);
          if (res.stop_reason !== 'tool_use' || !uses.length) break;

          const results: ApiBlock[] = [];
          let asked = false;
          for (const u of uses) {
            if (asked) { results.push({ type: 'tool_result', tool_use_id: u.id, content: 'Aguardando a resposta do usuário.', is_error: true }); continue; }
            if (u.name === 'perguntar') {
              try {
                const out = await runTool('perguntar', u.input, c);
                if (out.ask) { send({ t: 'ask', ask: { ...out.ask, id: u.id } }); asked = true; continue; }
              } catch (e) { results.push({ type: 'tool_result', tool_use_id: u.id, content: e instanceof ToolError ? e.message : 'Erro.', is_error: true }); continue; }
            }
            if (!TOOL_NAMES.has(u.name)) { results.push({ type: 'tool_result', tool_use_id: u.id, content: 'Ferramenta desconhecida.', is_error: true }); continue; }
            send({ t: 'status', text: STATUS[u.name] ?? 'Trabalhando…' });
            try {
              const out = await runTool(u.name, u.input, c);
              if (out.cards?.length) send({ t: 'cards', cards: out.cards });
              results.push({ type: 'tool_result', tool_use_id: u.id, content: clip(out.text || 'Feito.', 3500) });
            } catch (e) {
              if (!(e instanceof ToolError)) console.error('[chat]', u.name, e);
              results.push({ type: 'tool_result', tool_use_id: u.id, content: e instanceof ToolError ? e.message : 'Não foi possível concluir esta etapa agora.', is_error: true });
            }
          }
          if (asked) break; // espera a resposta clicada (ela chega como o resultado desta pergunta)
          const user: ApiMsg = { role: 'user', content: results };
          convo.push(user); fresh.push(user);
          if (step === MAX_STEPS - 1) send({ t: 'text', text: 'Fiz o que consegui por agora. Diga como quer continuar.' });
        }
        send({ t: 'done', messages: fresh });
      } catch (e) {
        console.error('[chat]', e);
        send({ t: 'error', text: e instanceof ToolError ? e.message : friendly(e) });
      } finally {
        try { ctl.close(); } catch { /* já fechado */ }
      }
    },
  });
  return new Response(stream, { headers: { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store, no-transform', 'x-accel-buffering': 'no' } });
}
