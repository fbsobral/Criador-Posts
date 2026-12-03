import { and, desc, eq, inArray, isNull, or } from 'drizzle-orm';
import { db } from '@/db';
import { contentIdeas, generationItems, personas, posts, substackPosts, templates, territories, videoScripts } from '@/db/schema';
import type { Ctx } from '@/lib/ctx';
import { loadIdeaPersonas } from '@/lib/idea-server';
import { personaIdsOf } from '@/lib/idea';
import { ideaBlockFor } from '@/lib/ai/carousel';
import { refineVideoScript } from '@/lib/ai/video';
import { AiError } from '@/lib/ai/generate';
import { addSuggested } from '@/lib/persona-actions';
import { addSuggestedIdeas, startPostFromIdea } from '@/lib/idea-actions';
import { addSuggestedNodes, saveOrgAbout } from '@/lib/territory-actions';
import { PUBLICO_ID } from '@/lib/territory';
import { speechToText, totalSeconds, withTotalSeconds, wordsFor } from '@/lib/video';
import { cleanPlatform, loadBrandProfile } from '@/lib/video-server';
import { POST as suggestPersonasRoute } from '@/app/api/personas/suggest/route';
import { POST as suggestTerritoriesRoute } from '@/app/api/territories/suggest/route';
import { POST as suggestIdeasRoute } from '@/app/api/ideas/suggest/route';
import { POST as writeVideoRoute } from '@/app/api/videos/generate/route';
import { POST as writeArticleRoute } from '@/app/api/substack/write/route';
import type { Ask, Card } from './types';

/**
 * As ferramentas da assistente. Cada uma chama o que o app já tem (as mesmas rotas e ações das telas), com a mesma validação, os mesmos limites
 * diários e a mesma proteção por marca. Nada aqui reescreve a lógica de geração: o chat só decide quando e com que dados acioná-la.
 */

export type ToolOut = { text: string; cards?: Card[]; ask?: Ask };

const S = { type: 'string' } as const;
const UUID_LIST = { type: 'array', items: S } as const;

export const TOOLS = [
  {
    name: 'perguntar',
    description: 'Faz uma pergunta ao usuário com opções para clicar. A conversa para aqui até ele responder. Use para escolher o público, o formato, a duração, ou confirmar um caminho. 2 a 8 opções curtas.',
    input_schema: { type: 'object', properties: { pergunta: S, opcoes: { type: 'array', items: S, minItems: 2, maxItems: 8 }, varias: { type: 'boolean', description: 'true se o usuário pode marcar mais de uma opção' } }, required: ['pergunta', 'opcoes'] },
  },
  {
    name: 'salvar_sobre_marca',
    description: 'Guarda (substitui) o texto sobre o que a organização faz, para quem e como fala. Escreva um texto corrido, só com o que o usuário contou.',
    input_schema: { type: 'object', properties: { texto: S }, required: ['texto'] },
  },
  {
    name: 'criar_publico',
    description: 'Cria um ou mais públicos (perfis de pessoas que a marca quer alcançar) a partir de uma descrição. Devolve os ids para usar em ideias e roteiros.',
    input_schema: { type: 'object', properties: { descricao: { ...S, description: 'Quem são essas pessoas, o que fazem, o que buscam e o que as incomoda (mín. 20 caracteres), com as palavras do usuário' }, quantidade: { type: 'integer', minimum: 1, maximum: 3 } }, required: ['descricao'] },
  },
  {
    name: 'criar_tema',
    description: 'Cria temas (assuntos sobre os quais a marca quer falar) no mapa da marca. Sem tema_pai_id, cria temas de topo; com tema_pai_id, cria subtemas dentro dele.',
    input_schema: { type: 'object', properties: { publico_id: { ...S, description: 'id do público a que o tema serve; omita para tema geral' }, tema_pai_id: S, instrucoes: { ...S, description: 'o que o usuário quer cobrir' }, quantidade: { type: 'integer', minimum: 1, maximum: 6 } } },
  },
  {
    name: 'criar_ideias',
    description: 'Cria e guarda ideias de conteúdo (cada uma com dor, argumento e convite final) para um público e/ou tema. Devolve as ideias com ids.',
    input_schema: { type: 'object', properties: { publico_ids: { ...UUID_LIST, description: 'ids dos públicos (vários = público amplo); omita para público geral' }, tema_id: S, instrucoes: { ...S, description: 'o que o usuário quer: assunto, ângulo, material' }, quantidade: { type: 'integer', minimum: 1, maximum: 5 } } },
  },
  {
    name: 'escrever_roteiro',
    description: 'Escreve um roteiro de vídeo curto e guarda no app. Use ideia_id (uma ideia existente) OU material (texto trazido pelo usuário).',
    input_schema: { type: 'object', properties: { ideia_id: S, material: { ...S, description: 'texto-base (mín. 20 caracteres) quando não há ideia' }, publico_ids: UUID_LIST, segundos: { type: 'integer', minimum: 10, maximum: 180 }, plataforma: { type: 'string', enum: ['reels', 'tiktok', 'shorts', 'all'] }, instrucoes: S } },
  },
  {
    name: 'ajustar_roteiro',
    description: 'Pede um ajuste num roteiro existente (tom, tamanho, gancho, duração total…). O resultado é guardado como uma NOVA versão; o original fica intacto.',
    input_schema: { type: 'object', properties: { roteiro_id: S, pedido: { ...S, description: 'o que mudar, com as palavras do usuário' }, segundos: { type: 'integer', minimum: 10, maximum: 180, description: 'nova duração total, se o usuário pediu' } }, required: ['roteiro_id', 'pedido'] },
  },
  {
    name: 'escrever_artigo',
    description: 'Escreve um artigo de newsletter (Substack) e guarda no app. Use ideia_id OU tema (1–2 frases) OU material (texto-fonte).',
    input_schema: { type: 'object', properties: { ideia_id: S, tema: S, material: S, tamanho: { type: 'string', enum: ['curto', 'medio', 'longo'] }, instrucoes: S } },
  },
  {
    name: 'criar_post',
    description: 'Cria um post de imagem (carrossel, capa de notícia ou tweet card) a partir de uma ideia existente e espera ficar pronto (leva cerca de 1 minuto). Carrossel é o padrão para conteúdo que ensina ou conta uma história em vários passos; capa de notícia para um fato ou anúncio; tweet card para uma frase de impacto.',
    input_schema: { type: 'object', properties: { ideia_id: S, formato: { type: 'string', enum: ['carrossel', 'noticia', 'tweet'] }, slides: { type: 'integer', minimum: 3, maximum: 10, description: 'só para carrossel; omita para a IA decidir' }, instrucoes: S }, required: ['ideia_id'] },
  },
  {
    name: 'listar_conteudos',
    description: 'Lista o que já existe, para consultar ou reaproveitar: ideias, roteiros, artigos, públicos ou temas (os 15 mais recentes).',
    input_schema: { type: 'object', properties: { tipo: { type: 'string', enum: ['ideias', 'roteiros', 'artigos', 'publicos', 'temas'] } }, required: ['tipo'] },
  },
] as const;

export const TOOL_NAMES = new Set<string>(TOOLS.map((t) => t.name));

export class ToolError extends Error {}
const str = (v: unknown, n: number) => String(v ?? '').trim().slice(0, n);
const uuid = (v: unknown): string => (typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v) ? v : '');
const uuids = (v: unknown) => (Array.isArray(v) ? [...new Set(v.map(uuid).filter(Boolean))].slice(0, 10) : []);
const num = (v: unknown, min: number, max: number, dflt: number) => Math.min(max, Math.max(min, Math.round(Number(v)) || dflt));
const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** Chama uma rota do app por dentro (mesma sessão, mesmas regras) e devolve o JSON. */
async function call<T = Record<string, unknown>>(handler: (req: Request) => Promise<Response>, body: Record<string, unknown>): Promise<T> {
  const r = await handler(new Request('http://interno.local/', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }));
  const j = (await r.json().catch(() => ({}))) as Record<string, unknown>;
  if (!r.ok) throw new ToolError(typeof j.error === 'string' ? j.error : 'Não foi possível concluir.');
  return j as T;
}

export async function runTool(name: string, input: Record<string, unknown>, c: Ctx): Promise<ToolOut> {
  switch (name) {
    case 'perguntar': {
      const options = (Array.isArray(input.opcoes) ? input.opcoes : []).map((o) => str(o, 90)).filter(Boolean).slice(0, 8);
      if (options.length < 2) throw new ToolError('Informe pelo menos 2 opções.');
      return { text: '', ask: { id: '', question: str(input.pergunta, 300), options, multiple: input.varias === true } };
    }

    case 'salvar_sobre_marca': {
      const text = str(input.texto, 3000);
      if (text.length < 20) throw new ToolError('Texto curto demais.');
      const r = await saveOrgAbout(text);
      if (r.error) throw new ToolError(r.error);
      return { text: 'Guardado.', cards: [{ kind: 'marca', title: 'Sobre a sua marca', subtitle: 'Guardado em Configurações', body: text, href: '/admin/configuracoes' }] };
    }

    case 'criar_publico': {
      const r = await call<{ groups: Parameters<typeof addSuggested>[0] }>(suggestPersonasRoute, { icp: str(input.descricao, 3000), count: num(input.quantidade, 1, 3, 1) });
      const names = r.groups.flatMap((g) => (g.personas ?? []).map((p) => p.name));
      const saved = await addSuggested(r.groups);
      if (saved.error) throw new ToolError(saved.error);
      const rows = names.length ? await db.select({ id: personas.id, name: personas.name, tagline: personas.tagline }).from(personas).where(and(eq(personas.brandId, c.brandId), inArray(personas.name, names))).orderBy(desc(personas.createdAt)).limit(names.length) : [];
      return {
        text: `Criados ${rows.length} público(s):\n${rows.map((p) => `- ${p.id} | ${p.name}${p.tagline ? ` — ${p.tagline}` : ''}`).join('\n')}`,
        cards: rows.map((p) => ({ kind: 'publico' as const, title: p.name, subtitle: p.tagline || undefined, href: '/admin/personas' })),
      };
    }

    case 'criar_tema': {
      const personaId = uuid(input.publico_id) || PUBLICO_ID, parentId = uuid(input.tema_pai_id) || null;
      const r = await call<{ nodes: Parameters<typeof addSuggestedNodes>[2] }>(suggestTerritoriesRoute, {
        personaId, mode: parentId ? 'expand' : 'first', parentId, count: num(input.quantidade, 1, 6, 4), instructions: str(input.instrucoes, 1200),
      });
      const names = r.nodes.map((n) => n.name);
      const saved = await addSuggestedNodes(personaId === PUBLICO_ID ? null : personaId, parentId, r.nodes);
      if (saved.error) throw new ToolError(saved.error);
      const rows = names.length ? await db.select({ id: territories.id, name: territories.name }).from(territories).where(and(eq(territories.brandId, c.brandId), inArray(territories.name, names))).orderBy(desc(territories.createdAt)).limit(names.length) : [];
      return {
        text: `Criados ${saved.added ?? rows.length} tema(s):\n${rows.map((t) => `- ${t.id} | ${t.name}`).join('\n')}`,
        cards: rows.slice(0, 6).map((t) => ({ kind: 'tema' as const, title: t.name, href: '/admin/territorios' })),
      };
    }

    case 'criar_ideias': {
      const personaIds = uuids(input.publico_ids), territoryId = uuid(input.tema_id) || null, count = num(input.quantidade, 1, 5, 2);
      const r = await call<{ ideas: Parameters<typeof addSuggestedIdeas>[2] }>(suggestIdeasRoute, { personaIds, territoryId, count, instructions: str(input.instrucoes, 1200) });
      const saved = await addSuggestedIdeas(personaIds.length ? personaIds : null, territoryId, r.ideas);
      if (saved.error) throw new ToolError(saved.error);
      const rows = await db.select({ id: contentIdeas.id, pain: contentIdeas.pain, guide: contentIdeas.guide, cta: contentIdeas.cta }).from(contentIdeas).where(eq(contentIdeas.brandId, c.brandId)).orderBy(desc(contentIdeas.createdAt)).limit(saved.added ?? count);
      return {
        text: `Criadas ${rows.length} ideia(s):\n${rows.map((i) => `- ${i.id} | dor: ${cut(i.pain, 160)} | guia: ${cut(i.guide, 120)} | convite: ${cut(i.cta, 100)}`).join('\n')}`,
        cards: rows.map((i) => ({ kind: 'ideia' as const, title: cut(i.pain, 140), subtitle: i.cta ? `Convite: ${cut(i.cta, 100)}` : undefined, href: '/admin/ideias' })),
      };
    }

    case 'escrever_roteiro': {
      let content = str(input.material, 12000), personaIds = uuids(input.publico_ids), ideaId = '';
      const ideia = uuid(input.ideia_id);
      if (ideia) {
        const [row] = await db.select().from(contentIdeas).where(and(eq(contentIdeas.id, ideia), eq(contentIdeas.brandId, c.brandId)));
        if (!row) throw new ToolError('Ideia não encontrada.');
        const persons = await loadIdeaPersonas(c.brandId, row);
        content = ideaBlockFor(row, persons, row.personaName, row.territory);
        personaIds = personaIdsOf(row); ideaId = row.id;
      }
      if (content.length < 20) throw new ToolError('Preciso de uma ideia ou de um material para escrever o roteiro.');
      const j = await call<{ id: string; title: string }>(writeVideoRoute, { content, seconds: num(input.segundos, 10, 180, 45), platform: input.plataforma, instructions: str(input.instrucoes, 1500), personaIds, ideaId });
      const [row] = await db.select({ data: videoScripts.data, seconds: videoScripts.seconds }).from(videoScripts).where(and(eq(videoScripts.id, j.id), eq(videoScripts.brandId, c.brandId)));
      const speech = row ? speechToText(row.data) : '';
      return {
        text: `Roteiro criado: "${j.title}" (${row?.seconds ?? ''} s). O texto completo já apareceu para o usuário num cartão, não o repita. Início da fala: ${cut(speech, 400)}`,
        cards: [{ kind: 'roteiro', title: j.title, subtitle: `${row?.seconds ?? ''} segundos · ${row ? speech.split(/\s+/).filter(Boolean).length : 0} palavras`, body: speech, href: `/admin/videos/${j.id}` }],
      };
    }

    case 'ajustar_roteiro': {
      const id = uuid(input.roteiro_id);
      const [row] = id ? await db.select().from(videoScripts).where(and(eq(videoScripts.id, id), eq(videoScripts.brandId, c.brandId))) : [];
      if (!row) throw new ToolError('Roteiro não encontrado.');
      let data = row.data, ask = str(input.pedido, 800);
      if (ask.length < 3) throw new ToolError('Diga o que ajustar.');
      const tot = withTotalSeconds(data, input.segundos);
      if (tot) { data = tot.data; ask = `${ask}\nO vídeo todo passa de ${tot.from} s para ${tot.to} s: ${tot.to > tot.from ? 'desenvolva a fala para ocupar o tempo novo' : 'enxugue a fala para caber no tempo novo'} (no máximo ${wordsFor(tot.to)} palavras no total, respeitando o limite de cada parte).`; }
      try {
        const r = await refineVideoScript({
          title: row.title, data, instructions: data.parts.map(() => ''), formatName: row.formatName, seconds: totalSeconds(data), platform: cleanPlatform(row.platform), angle: row.angle,
          feedback: ask, scope: null, brand: await loadBrandProfile(c.brandId),
        });
        const [made] = await db.insert(videoScripts).values({
          brandId: c.brandId, formatId: null, formatName: row.formatName, batchId: null, title: `${r.title}`.slice(0, 110) + ' (v2)', platform: row.platform, seconds: Math.min(180, totalSeconds(r.data)), angle: row.angle, data: r.data, createdBy: c.userId,
        }).returning({ id: videoScripts.id });
        const speech = speechToText(r.data);
        return {
          text: `Nova versão criada (o original ficou intacto). O texto completo já apareceu para o usuário num cartão. O que mudou: ${r.note}`,
          cards: [{ kind: 'roteiro', title: `${r.title} (v2)`, subtitle: r.note || 'Nova versão', body: speech, href: `/admin/videos/${made.id}` }],
        };
      } catch (e) { throw e instanceof AiError ? new ToolError(e.message) : e; }
    }

    case 'escrever_artigo': {
      const ideia = uuid(input.ideia_id), tema = str(input.tema, 1500), material = str(input.material, 20000);
      const body: Record<string, unknown> = ideia ? { kind: 'idea', ideaId: ideia } : material.length >= 80 ? { kind: 'material', text: material } : { kind: 'tema', text: tema };
      const j = await call<{ id: string; title: string }>(writeArticleRoute, { ...body, length: input.tamanho, instructions: str(input.instrucoes, 1200) });
      const [row] = await db.select({ subtitle: substackPosts.subtitle, body: substackPosts.body }).from(substackPosts).where(and(eq(substackPosts.id, j.id), eq(substackPosts.brandId, c.brandId)));
      return {
        text: `Artigo criado: "${j.title}". Ele já apareceu para o usuário num cartão com o link do editor; não repita o texto.`,
        cards: [{ kind: 'artigo', title: j.title, subtitle: row?.subtitle || undefined, body: row ? cut(row.body, 1500) : undefined, href: `/admin/substack/${j.id}` }],
      };
    }

    case 'criar_post': {
      const ideia = uuid(input.ideia_id);
      if (!ideia) throw new ToolError('Preciso de uma ideia para criar o post. Crie uma antes.');
      const editor = input.formato === 'noticia' || input.formato === 'tweet' ? input.formato : 'carrossel';
      // o formato de cada editor vem de um template: o da marca, ou o padrão da plataforma
      const tpls = await db.select({ id: templates.id, brandId: templates.brandId }).from(templates)
        .where(and(eq(templates.editor, editor), or(isNull(templates.brandId), eq(templates.brandId, c.brandId)))).orderBy(templates.createdAt);
      const tpl = tpls.find((x) => x.brandId === c.brandId) ?? tpls[0];
      if (!tpl) throw new ToolError('Ainda não há um modelo de post para esse formato.');
      const started = await startPostFromIdea(ideia, tpl.id, { slides: input.slides ? num(input.slides, 3, 10, 0) : 0, extra: str(input.instrucoes, 1200) });
      if ('error' in started) throw new ToolError(started.error);
      // o post é escrito em segundo plano: espera ficar pronto (até uns 2 minutos)
      const until = Date.now() + 140_000;
      let item: { status: string; postId: string | null; error: string | null } | undefined;
      while (Date.now() < until) {
        [item] = await db.select({ status: generationItems.status, postId: generationItems.postId, error: generationItems.error }).from(generationItems).where(eq(generationItems.batchId, started.batchId));
        if (item && (item.status === 'done' || item.status === 'failed')) break;
        await new Promise((r) => setTimeout(r, 3000));
      }
      if (item?.status === 'failed') throw new ToolError(item.error || 'Não consegui escrever esse post agora.');
      if (!item || item.status !== 'done' || !item.postId) return { text: 'O post ainda está sendo escrito. Ele aparece em "Posts de imagem" assim que terminar.', cards: [{ kind: 'post', title: 'Post em preparo', subtitle: 'Leva mais um pouco', href: `/admin/gerar/${started.batchId}` }] };
      const [post] = await db.select({ title: posts.title, data: posts.data }).from(posts).where(and(eq(posts.id, item.postId), eq(posts.brandId, c.brandId)));
      const strip = (h: unknown) => String(h ?? '').replace(/<\/(h2|p|li)>/gi, '\n').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\n{2,}/g, '\n').trim();
      const sl = ((post?.data?.slides ?? []) as Record<string, unknown>[]).slice(0, 8);
      const lines = sl.map((s, i) => `${i + 1}. ${strip(s.html ?? ([s.title, s.text].filter(Boolean).join(' — ')))}`.replace(/\n/g, ' / ')).filter((l) => l.length > 4);
      return {
        text: `Post criado: "${post?.title ?? 'Post'}" (${editor}, ${sl.length} slide(s)). O texto dos slides já apareceu para o usuário num cartão com o link do editor; não repita.`,
        cards: [{ kind: 'post', title: post?.title ?? 'Post de imagem', subtitle: `${editor === 'carrossel' ? 'Carrossel' : editor === 'noticia' ? 'Capa de notícia' : 'Tweet card'} · ${sl.length} ${sl.length === 1 ? 'slide' : 'slides'}`, body: lines.join('\n'), href: `/admin/posts/${item.postId}` }],
      };
    }

    case 'listar_conteudos': {
      const b = c.brandId, tipo = input.tipo;
      if (tipo === 'ideias') { const r = await db.select({ id: contentIdeas.id, pain: contentIdeas.pain, status: contentIdeas.status }).from(contentIdeas).where(eq(contentIdeas.brandId, b)).orderBy(desc(contentIdeas.createdAt)).limit(15); return { text: r.map((i) => `- ${i.id} | ${i.status} | ${cut(i.pain, 140)}`).join('\n') || '(nenhuma)' }; }
      if (tipo === 'roteiros') { const r = await db.select({ id: videoScripts.id, title: videoScripts.title, seconds: videoScripts.seconds }).from(videoScripts).where(eq(videoScripts.brandId, b)).orderBy(desc(videoScripts.createdAt)).limit(15); return { text: r.map((i) => `- ${i.id} | ${i.title} | ${i.seconds}s`).join('\n') || '(nenhum)' }; }
      if (tipo === 'artigos') { const r = await db.select({ id: substackPosts.id, title: substackPosts.title }).from(substackPosts).where(eq(substackPosts.brandId, b)).orderBy(desc(substackPosts.createdAt)).limit(15); return { text: r.map((i) => `- ${i.id} | ${i.title}`).join('\n') || '(nenhum)' }; }
      if (tipo === 'publicos') { const r = await db.select({ id: personas.id, name: personas.name, tagline: personas.tagline }).from(personas).where(eq(personas.brandId, b)).orderBy(desc(personas.createdAt)).limit(15); return { text: r.map((i) => `- ${i.id} | ${i.name} — ${i.tagline}`).join('\n') || '(nenhum)' }; }
      if (tipo === 'temas') { const r = await db.select({ id: territories.id, name: territories.name }).from(territories).where(eq(territories.brandId, b)).orderBy(desc(territories.createdAt)).limit(15); return { text: r.map((i) => `- ${i.id} | ${i.name}`).join('\n') || '(nenhum)' }; }
      throw new ToolError('Tipo inválido.');
    }
  }
  throw new ToolError('Ferramenta desconhecida.');
}
