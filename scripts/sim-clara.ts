/**
 * Simulador de conversas com a Clara: 5 clientes fictícios (pequenos negócios, sem noção de marketing) conversam com a assistente de verdade
 * (mesmo prompt, mesmas ferramentas e mesma configuração do app). As ferramentas são simuladas (não há banco): o que se avalia é o COMPORTAMENTO
 * da conversa (perguntas, ordem, jargão, tamanho, se entrega), não a qualidade dos textos gerados.
 *
 * Uso:  npx tsx scripts/sim-clara.ts [--dry] [--only N]
 *   --dry   ensaio sem custo (respostas fixas, não chama a API)
 * Custo: contado pelos tokens usados; para sozinho ao passar de SIM_BUDGET_USD (padrão 0,45). Preços: Sonnet 5.5 US$2/10 por milhão (leitura de cache 0,10),
 * Haiku 5.5 US$0,10/0,50.
 */
import Anthropic from '@anthropic-ai/sdk';
import { mkdirSync, writeFileSync } from 'node:fs';
import { CHAT_SYSTEM } from '../lib/chat/system';
import { TOOLS } from '../lib/chat/tool-defs';

if (process.env.EVAL_ANTHROPIC_API_KEY) { process.env.ANTHROPIC_API_KEY = process.env.EVAL_ANTHROPIC_API_KEY; delete process.env.ANTHROPIC_BASE_URL; }
const DRY = process.argv.includes('--dry');
const ONLY = process.argv.includes('--only') ? Number(process.argv[process.argv.indexOf('--only') + 1]) : 0;
if (!DRY && !process.env.ANTHROPIC_API_KEY) { console.error('Defina EVAL_ANTHROPIC_API_KEY (a chave nunca é impressa).'); process.exit(1); }

const CLARA = 'claude-sonnet-5-5', SIM = 'claude-haiku-5-5';
const BUDGET = Number(process.env.SIM_BUDGET_USD) || 0.45;
const MAX_USER_TURNS = 6, MAX_STEPS = 8;
let spent = 0;
const price = { clara: { i: 2, w: 2.5, r: 0.1, o: 10 }, sim: { i: 0.1, w: 0.125, r: 0.01, o: 0.5 } };
type U = { input_tokens?: number; output_tokens?: number; cache_creation_input_tokens?: number | null; cache_read_input_tokens?: number | null };
function pay(who: 'clara' | 'sim', u: U) {
  const p = price[who];
  spent += ((u.input_tokens ?? 0) * p.i + (u.cache_creation_input_tokens ?? 0) * p.w + (u.cache_read_input_tokens ?? 0) * p.r + (u.output_tokens ?? 0) * p.o) / 1e6;
  if (spent > BUDGET) throw new Error(`Teto de custo atingido (US$ ${spent.toFixed(3)} > ${BUDGET}). Parei.`);
}
const client = DRY ? (null as unknown as Anthropic) : new Anthropic();

/* ---------- o mundo simulado (o que o banco teria) ---------- */
type World = { about: string; publicos: { id: string; name: string; tagline: string }[]; assuntos: { id: string; name: string }[]; ideias: { id: string; pain: string }[]; criados: string[] };
const world = (): World => ({ about: '', publicos: [], assuntos: [], ideias: [], criados: [] });
const state = (w: World, brand: string) => [
  `MARCA: ${brand}`, `O que a organização faz: ${w.about || '(NÃO PREENCHIDO)'}`, 'Usuário é administrador.',
  `\nPÚBLICOS CADASTRADOS (${w.publicos.length}):\n${w.publicos.length ? w.publicos.map((p) => `- ${p.id} | ${p.name} — ${p.tagline}`).join('\n') : '(nenhum)'}`,
  `\nTEMAS CADASTRADOS (${w.assuntos.length}):\n${w.assuntos.length ? w.assuntos.map((a) => `- ${a.id} | ${a.name}`).join('\n') : '(nenhum)'}`,
  `\nÚLTIMAS IDEIAS (${w.ideias.length}):\n${w.ideias.length ? w.ideias.map((i) => `- ${i.id} | idea | ${i.pain}`).join('\n') : '(nenhuma)'}`,
  `\nÚLTIMOS ROTEIROS: ${w.criados.filter((c) => c.startsWith('roteiro')).join(' ;; ') || '(nenhum)'}`, 'ÚLTIMOS ARTIGOS: (nenhum)',
].join('\n');
const first = (s: unknown, n = 40) => String(s ?? '').split(/[,.;\n]/)[0].trim().slice(0, n);
type Out = { text: string; card?: string; error?: boolean };
function mock(w: World, name: string, i: Record<string, unknown>): Out {
  const n = (v: unknown, d: number) => Math.max(1, Math.min(6, Math.round(Number(v)) || d));
  switch (name) {
    case 'salvar_sobre_marca': if (String(i.texto ?? '').length < 20) return { text: 'Texto curto demais.', error: true }; w.about = String(i.texto); return { text: 'Guardado.', card: 'Sobre a sua marca guardado' };
    case 'criar_publico': { const k = n(i.quantidade, 1); const rows = Array.from({ length: k }, (_, x) => ({ id: `pub${w.publicos.length + x + 1}`, name: x ? `${first(i.descricao)} (${x + 1})` : first(i.descricao), tagline: String(i.descricao ?? '').slice(0, 80) })); w.publicos.push(...rows); return { text: `Criados ${k} público(s):\n${rows.map((p) => `- ${p.id} | ${p.name} — ${p.tagline}`).join('\n')}`, card: `Público: ${rows.map((r) => r.name).join(', ')}` }; }
    case 'criar_tema': { const k = n(i.quantidade, 4); const rows = Array.from({ length: k }, (_, x) => ({ id: `ass${w.assuntos.length + x + 1}`, name: `${first(i.instrucoes, 30) || 'Assunto'} ${x + 1}` })); w.assuntos.push(...rows); return { text: `Criados ${k} tema(s):\n${rows.map((r) => `- ${r.id} | ${r.name}`).join('\n')}`, card: `Assuntos: ${rows.map((r) => r.name).join(', ')}` }; }
    case 'criar_ideias': { const k = n(i.quantidade, 2); const rows = Array.from({ length: k }, (_, x) => ({ id: `ide${w.ideias.length + x + 1}`, pain: `Ideia ${x + 1}: ${String(i.instrucoes ?? 'conteúdo').slice(0, 60)}` })); w.ideias.push(...rows); return { text: `Criadas ${k} ideia(s):\n${rows.map((r) => `- ${r.id} | dor: ${r.pain}`).join('\n')}`, card: rows.map((r) => `Ideia: ${r.pain}`).join(' | ') }; }
    case 'escrever_roteiro': { if (!w.ideias.some((x) => x.id === i.ideia_id) && String(i.material ?? '').length < 20) return { text: 'Preciso de uma ideia ou de um material para escrever o roteiro.', error: true }; const t = `roteiro ${w.criados.length + 1}`; w.criados.push(t); return { text: `Roteiro criado: "${t}" (${i.segundos ?? 45} s). O texto completo já apareceu para o usuário num cartão, não o repita.`, card: `Roteiro de vídeo pronto (${i.segundos ?? 45}s)` }; }
    case 'criar_post': { if (!w.ideias.some((x) => x.id === i.ideia_id)) return { text: 'Ideia não encontrada.', error: true }; const t = `post ${w.criados.length + 1}`; w.criados.push(t); return { text: `Post criado: "${t}" (${i.formato ?? 'carrossel'}). O texto dos slides já apareceu para o usuário num cartão com o link do editor; não repita.`, card: `Post de imagem pronto (${i.formato ?? 'carrossel'})` }; }
    case 'escrever_artigo': { if (!w.ideias.some((x) => x.id === i.ideia_id) && String(i.tema ?? '').length < 8 && String(i.material ?? '').length < 80) return { text: 'Conte o tema do artigo em uma ou duas frases.', error: true }; const t = `artigo ${w.criados.length + 1}`; w.criados.push(t); return { text: `Artigo criado: "${t}". Ele já apareceu para o usuário num cartão; não repita o texto.`, card: 'Artigo pronto' }; }
    case 'ajustar_roteiro': return { text: 'Nova versão criada (o original ficou intacto).', card: 'Roteiro ajustado (v2)' };
    case 'listar_conteudos': return { text: w.ideias.map((x) => `- ${x.id} | ${x.pain}`).join('\n') || '(nenhum)' };
  }
  return { text: 'Ferramenta desconhecida.', error: true };
}

/* ---------- os clientes ---------- */
type Client = { id: number; who: string; brand: string; opening: string; brief: string };
const CLIENTS: Client[] = [
  { id: 1, who: 'Marta, cabeleireira', brand: 'Studio Marta', opening: 'oi, preciso postar alguma coisa no insta pro meu salão mas não sei o que', brief: 'Você é Marta, 44 anos, dona de um salão de bairro em Campinas (cabelo, coloração e escova), 2 funcionárias. Mexe pouco no computador, usa tudo pelo celular. Seus clientes são mulheres de 25 a 55 anos da vizinhança. Agenda pelo WhatsApp. Quer movimentar a agenda de terça e quarta, que ficam vazias. Fala simples e curto.' },
  { id: 2, who: 'Seu Carlos, eletricista', brand: 'Carlos Elétrica', opening: 'preciso divulgar meu serviço, tem como fazer um video?', brief: 'Você é Carlos, 52 anos, eletricista autônomo em Belo Horizonte, faz instalação, troca de quadro e reparos residenciais. Atende casas e pequenos comércios num raio de 15 km. Pega serviço por indicação e WhatsApp. É direto e impaciente, odeia perder tempo e frase comprida, não entende termos de marketing. Quer um vídeo curto para o Instagram e o WhatsApp.' },
  { id: 3, who: 'Dra. Paula, nutricionista', brand: 'Paula Nutri', opening: 'Olá! Gostaria de um artigo sobre alimentação saudável na rotina corrida, para a minha newsletter.', brief: 'Você é Paula, 36 anos, nutricionista clínica em Porto Alegre, atende online e presencial, foco em mulheres com rotina corrida e emagrecimento sem dieta restritiva. Tem uma newsletter com 800 leitores no Substack. Escreve bem e com educação, mais detalhista; dá respostas completas. Cuidado com promessas: não pode prometer resultado.' },
  { id: 4, who: 'Rita, loja de roupas', brand: 'Rita Modas', opening: 'quero vender mais, me ajuda', brief: 'Você é Rita, 39 anos, dona de uma loja de roupas femininas casuais em Goiânia, vende na loja e pelo Instagram, tem 2.300 seguidores. Não sabe bem o que quer: só quer vender mais. Não conhece termos de marketing. Responde de forma vaga e precisa ser guiada, mas decide rápido quando vê opções.' },
  { id: 5, who: 'Bruno, personal trainer', brand: 'Bruno Treinos', opening: 'faz um carrossel sobre treino em casa', brief: 'Você é Bruno, 29 anos, personal trainer em Recife, atende alunos presenciais e online (R$ 150 por mês no online). Quer atrair alunos novos no Instagram. Pedido específico e objetivo: quer um carrossel sobre treino em casa sem equipamento. Responde curto, usa gírias, quer rapidez.' },
];
const JARGON = /\b(personas?|território|territórios|icp|funil|cta|engajamento|público-alvo|branding|copy|persona|stakeholders?|insights?|leads?)\b/gi;

/* ---------- chamadas ---------- */
async function claraCall(system: Anthropic.Beta.BetaTextBlockParam[], messages: Anthropic.Beta.BetaMessageParam[], dry: number) {
  if (DRY) return { content: dry === 0 ? [{ type: 'text', text: 'Oi! O que você faz no seu negócio?' }] : [{ type: 'text', text: 'Pronto!' }], stop_reason: 'end_turn', usage: {} } as unknown as Anthropic.Beta.BetaMessage;
  const res = await client.beta.messages.create({
    model: CLARA, max_tokens: 2500, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default', output_config: { effort: 'medium' },
    system, tools: TOOLS as unknown as Anthropic.Beta.BetaTool[], tool_choice: { type: 'auto', disable_parallel_tool_use: true }, messages,
  });
  pay('clara', res.usage as U);
  return res;
}
async function clientSays(c: Client, history: { role: 'user' | 'assistant'; content: string }[]) {
  if (DRY) return history.length > 4 ? '[FIM] valeu' : 'sei lá, uns 5 anos de salão';
  const res = await client.messages.create({
    model: SIM, max_tokens: 220, thinking: { type: 'disabled' }, output_config: { effort: 'low' },
    system: `${c.brief}\n\nVocê NÃO entende de marketing e está usando um aplicativo de criação de conteúdo para o seu negócio. Escreva como no WhatsApp: curto, informal, natural (no máximo 2 frases). Responda só o que foi perguntado, sem inventar fatos além dos que você sabe sobre o seu negócio. Quando a assistente der opções para clicar, escolha UMA e responda só com o texto exato da opção (ou, se nenhuma servir, escreva sua resposta curta). Se ela usar uma palavra que você não entende (ex.: persona, território, funil, ICP, CTA, engajamento), diga que não entendeu. Se ela já entregou o que você queria (um cartão pronto), agradeça e termine a mensagem com [FIM]. Se ela enrolar, repetir perguntas ou demorar demais, reclame com educação uma vez; se continuar, termine com [FIM]. Responda SOMENTE com a fala do cliente.`,
    messages: history,
  });
  pay('sim', res.usage as U);
  return res.content.map((b) => (b.type === 'text' ? b.text : '')).join('').trim() || '...';
}

type Turn = { n: number; client: string; clara: string; tools: string[]; asked?: { q: string; opts: string[] }; cards: string[]; ms: number };
async function run(c: Client) {
  const w = world(), convo: Anthropic.Beta.BetaMessageParam[] = [];
  const simHist: { role: 'user' | 'assistant'; content: string }[] = [{ role: 'user', content: 'Comece a conversa.' }, { role: 'assistant', content: c.opening }];
  const turns: Turn[] = [];
  let say = c.opening, finished = false, pendingAsk = '';
  for (let n = 1; n <= MAX_USER_TURNS && !finished; n++) {
    const t0 = Date.now(), tools: string[] = [], cards: string[] = [], texts: string[] = [];
    let asked: Turn['asked'];
    // a fala do cliente entra como texto, ou como a resposta da pergunta com opções (como no app)
    convo.push(pendingAsk ? { role: 'user', content: [{ type: 'tool_result', tool_use_id: pendingAsk, content: `Resposta do usuário: ${say}` }] } : { role: 'user', content: say });
    pendingAsk = '';
    const system: Anthropic.Beta.BetaTextBlockParam[] = [{ type: 'text', text: CHAT_SYSTEM, cache_control: { type: 'ephemeral' } }, { type: 'text', text: `ESTADO DA PLATAFORMA (agora)\n${state(w, c.brand)}` }];
    for (let step = 0; step < MAX_STEPS; step++) {
      const res = await claraCall(system, convo, n === 1 && step === 0 ? 0 : 1);
      const content = res.content.filter((b) => b.type === 'text' || b.type === 'tool_use') as Anthropic.Beta.BetaContentBlockParam[];
      for (const b of res.content) if (b.type === 'text' && b.text.trim()) texts.push(b.text.trim());
      if (!content.length) break;
      convo.push({ role: 'assistant', content });
      const uses = res.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === 'tool_use');
      if (res.stop_reason !== 'tool_use' || !uses.length) break;
      const results: Anthropic.Beta.BetaToolResultBlockParam[] = [];
      for (const u of uses) {
        tools.push(u.name);
        const input = (u.input ?? {}) as Record<string, unknown>;
        if (u.name === 'perguntar') { asked = { q: String(input.pergunta ?? ''), opts: (Array.isArray(input.opcoes) ? input.opcoes : []).map(String) }; pendingAsk = u.id; break; }
        const o = mock(w, u.name, input);
        if (o.card) cards.push(o.card);
        results.push({ type: 'tool_result', tool_use_id: u.id, content: o.text, ...(o.error ? { is_error: true } : {}) });
      }
      if (pendingAsk) break;
      convo.push({ role: 'user', content: results });
    }
    const claraText = texts.join('\n\n');
    turns.push({ n, client: say, clara: claraText, tools, asked, cards, ms: Date.now() - t0 });
    const seen = [claraText && `A assistente escreveu:\n"""${claraText}"""`, asked && `Ela fez uma pergunta com opções para clicar: "${asked.q}" Opções: ${asked.opts.map((o) => `[${o}]`).join(' ')}`, cards.length && `Apareceu na tela: ${cards.join(' | ')}`].filter(Boolean).join('\n\n') || '(a assistente não escreveu nada)';
    simHist.push({ role: 'user', content: seen });
    say = await clientSays(c, simHist);
    simHist.push({ role: 'assistant', content: say });
    if (/\[FIM\]/.test(say)) { finished = true; turns.push({ n: n + 1, client: say, clara: '', tools: [], cards: [], ms: 0 }); }
  }
  return { c, turns, finished, w };
}

async function main() {
  const out = new URL('../eval-out/sim-clara/', import.meta.url).pathname;
  mkdirSync(out, { recursive: true });
  const list = CLIENTS.filter((c) => !ONLY || c.id === ONLY);
  const rows: string[] = [];
  for (const c of list) {
    let r;
    try { r = await run(c); } catch (e) { console.error(`\n[${c.who}] interrompido: ${(e as Error).message}`); break; }
    const md = [`# ${c.who}`, `Início: "${c.opening}"`, '', ...r.turns.flatMap((t) => [
      `**Cliente:** ${t.client}`, t.clara ? `\n**Clara:** ${t.clara}` : '', t.asked ? `\n_Pergunta com opções:_ ${t.asked.q} → ${t.asked.opts.join(' / ')}` : '', t.tools.length ? `\n_ferramentas:_ ${t.tools.join(' → ')}` : '', t.cards.length ? `\n_cartões:_ ${t.cards.join(' | ')}` : '', '\n---\n',
    ])].filter((x) => x !== '').join('\n');
    writeFileSync(`${out}${c.id}-${c.who.split(',')[0].replace(/[^a-z]/gi, '').toLowerCase()}.md`, md);
    const clara = r.turns.filter((t) => t.clara || t.asked);
    const words = clara.map((t) => (t.clara.match(/\S+/g) ?? []).length);
    const jargon = [...new Set(clara.flatMap((t) => (t.clara + ' ' + (t.asked?.q ?? '')).match(JARGON) ?? []).map((x) => x.toLowerCase()))];
    const toolSeq = r.turns.flatMap((t) => t.tools);
    const made = r.w.criados.length;
    rows.push(`${c.who.padEnd(26)} | turnos ${String(clara.length).padStart(2)} | perguntas ${String(toolSeq.filter((x) => x === 'perguntar').length).padStart(2)} | palavras/resp ${String(Math.round(words.reduce((a, b) => a + b, 0) / Math.max(1, words.length))).padStart(3)} | criou ${made} | satisfeito ${r.finished ? 'sim' : 'não'} | jargão ${jargon.join(',') || '-'}\n   ferramentas: ${toolSeq.join(' → ') || '(nenhuma)'}`);
    console.log(`\n[${c.who}] ok · gasto até agora: US$ ${spent.toFixed(3)}`);
  }
  console.log('\n' + rows.join('\n'));
  console.log(`\nGasto estimado: US$ ${spent.toFixed(3)} (teto ${BUDGET}). Transcrições em eval-out/sim-clara/`);
}
main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
