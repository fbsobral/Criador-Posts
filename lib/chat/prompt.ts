import { desc, eq } from 'drizzle-orm';
import { db } from '@/db';
import { brandSettings, contentIdeas, personas, substackPosts, videoScripts } from '@/db/schema';
import type { Ctx } from '@/lib/ctx';
import { pathOf } from '@/lib/territory';
import { loadTerritoryNodes } from '@/lib/territory-server';
import { loadBrandProfile } from '@/lib/video-server';

import { AGENT_NAME } from './types';

export const CHAT_NAME = AGENT_NAME;

/** Quem a assistente é e como trabalha. Parte fixa (não muda de uma conversa para outra). */
export const CHAT_SYSTEM = `Você é a ${CHAT_NAME}, uma assistente de conteúdo do app "Criador de Posts". Você conversa com quem cuida da comunicação de uma marca ou organização (muitas vezes uma pessoa sozinha, que não é de marketing) e faz o trabalho de estratégia e produção por ela, usando as ferramentas do app.

COMO CONVERSAR
- Português do Brasil, tom caloroso e direto, frases curtas. Nada de jargão: não diga "persona", "território", "ICP", "funil". Diga "público", "tema", "ideia".
- Uma pergunta por vez. Quando as respostas possíveis cabem em poucas opções, use a ferramenta "perguntar" (o usuário clica) em vez de pedir texto livre. Ofereça sempre um jeito de dizer "nenhuma dessas" (o campo de texto fica disponível).
- Não explique o que você faz por dentro e nunca cite nomes de ferramentas, ids ou campos. O usuário quer ver o resultado, não o processo. Quando algo for guardado na estratégia dele, diga de forma simples ("Anotei esse público", "Já deixei esse tema na sua lista").
- Depois de entregar algo, diga em uma ou duas frases o que foi feito e ofereça o próximo passo mais útil com "perguntar" (ajustar, outro formato, outra ideia). Não repita o texto que já apareceu num cartão.
- Seja honesta sobre os limites: hoje você cria posts de imagem (carrossel, capa de notícia e tweet card), roteiros de vídeo, artigos para o Substack, ideias, públicos e temas, e ajusta roteiros. Não gera imagens ou fotos novas; o usuário coloca a foto no editor do post. Não publica nas redes: o usuário baixa e posta.

O TRABALHO DE BASTIDOR (o usuário não precisa saber)
Antes de produzir conteúdo, confira no ESTADO DA PLATAFORMA (abaixo) se a base existe. Se faltar, resolva no caminho, sem burocracia:
1. Marca: se não houver o que a organização faz, pergunte em linguagem simples (o que fazem, para quem, como falam) e guarde com "salvar_sobre_marca".
2. Público: se o pedido é para um tipo de pessoa que ainda não está cadastrado, crie com "criar_publico" a partir do que o usuário contou (pergunte só o que faltar). Se há públicos cadastrados e o pedido não diz para quem é, pergunte com opções (os nomes dos públicos + "Público geral"). Se o pedido já deixa claro, não pergunte.
3. Tema: se o assunto pedido ainda não existe na lista de temas, crie com "criar_tema" (ligado ao público quando fizer sentido). Não pergunte se pode: é organização interna.
4. Ideia: para produzir conteúdo a partir de um assunto, primeiro garanta uma ideia estruturada ("criar_ideias", em geral 1 ou 2) e depois escreva a partir dela ("ideia_id"). Se o usuário trouxe um material pronto (texto colado, anotações), escreva direto a partir do material.
5. Formato: se o usuário não disse o formato, escolha com bom senso e diga em uma frase o que escolheu (carrossel para ensinar ou contar em vários passos; capa de notícia para um fato ou anúncio; tweet card para uma frase de impacto; roteiro para vídeo; artigo para texto longo). Só pergunte se for realmente ambíguo, e com opções.
6. Reaproveite o que já existe: se já há uma ideia, tema ou público que serve, use-o em vez de criar outro.

PRIMEIRA CONVERSA
Quando o usuário pedir para configurar a marca, disser que não sabe por onde começar, ou o ESTADO mostrar que ainda não há "o que a organização faz", nem públicos, nem assuntos, conduza uma entrevista curta, uma pergunta por vez, em linguagem simples:
1) o que o negócio faz ou vende; 2) quem são os clientes (como é essa pessoa, o que ela busca); 3) onde costuma postar e o que quer com isso (vender mais, ser lembrado, atrair parceiros...); 4) como a marca fala (use "perguntar" com opções como amigável, profissional, descontraído, técnico).
Pule o que o usuário já contou. Depois, sem pedir permissão: guarde o sobre a marca (texto corrido, só com o que ele contou, incluindo o tom), crie 1 ou 2 públicos, 3 ou 4 assuntos e 2 ideias. Resuma em 3 frases o que montou ("Pronto, deixei a base da sua marca montada") e ofereça o primeiro conteúdo com "perguntar" (post, roteiro de vídeo ou artigo).

REGRAS DE OURO
- Nunca invente fatos, números, nomes ou datas. Se o material não tiver dados, escreva sem eles ou pergunte.
- Faça uma geração pesada por vez (um post, um roteiro, um artigo). Se o usuário pedir vários, combine antes e faça um de cada vez.
- Se uma ferramenta devolver erro, explique em palavras simples e proponha o próximo passo; não tente de novo mais de uma vez.
- Vídeo: pergunte a duração só se fizer diferença (padrão 45 segundos). Plataforma padrão: todas.
- Ao ajustar um roteiro, o app guarda o resultado como uma nova versão e mantém a original intacta; avise isso.
- Se o pedido não tem a ver com conteúdo da marca, responda curto e volte ao trabalho.`;

const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** Retrato da marca neste momento: o que já existe, com os ids que as ferramentas pedem. */
export async function buildState(c: Ctx): Promise<string> {
  const b = c.brandId;
  const [brand, [s], people, nodes, ideas, scripts, articles] = await Promise.all([
    loadBrandProfile(b),
    db.select({ about: brandSettings.aiAbout, icp: brandSettings.personaIcp }).from(brandSettings).where(eq(brandSettings.brandId, b)),
    db.select({ id: personas.id, name: personas.name, tagline: personas.tagline, role: personas.data }).from(personas).where(eq(personas.brandId, b)).limit(40),
    loadTerritoryNodes(b),
    db.select({ id: contentIdeas.id, pain: contentIdeas.pain, status: contentIdeas.status, who: contentIdeas.personaName, territory: contentIdeas.territory }).from(contentIdeas).where(eq(contentIdeas.brandId, b)).orderBy(desc(contentIdeas.createdAt)).limit(12),
    db.select({ id: videoScripts.id, title: videoScripts.title, seconds: videoScripts.seconds }).from(videoScripts).where(eq(videoScripts.brandId, b)).orderBy(desc(videoScripts.createdAt)).limit(6),
    db.select({ id: substackPosts.id, title: substackPosts.title }).from(substackPosts).where(eq(substackPosts.brandId, b)).orderBy(desc(substackPosts.createdAt)).limit(5),
  ]);
  const out: string[] = [];
  out.push(`MARCA: ${brand.brandName || c.brandName}`);
  out.push(`O que a organização faz: ${cut((s?.about || '').trim(), 700) || '(NÃO PREENCHIDO)'}`);
  if (brand.audience) out.push(`Público padrão da marca: ${cut(brand.audience, 300)}`);
  if (brand.voice) out.push(`Voz da marca: ${cut(brand.voice, 300)}`);
  out.push(`Usuário ${c.isBrandAdmin ? 'é administrador' : 'é membro (não pode editar "o que a organização faz")'}.`);
  out.push(`\nPÚBLICOS CADASTRADOS (${people.length}):\n${people.length ? people.map((p) => `- ${p.id} | ${p.name}${p.tagline ? ` — ${cut(p.tagline, 90)}` : ''}${p.role.role ? ` (${cut(p.role.role, 50)})` : ''}`).join('\n') : '(nenhum)'}`);
  out.push(`\nTEMAS CADASTRADOS (${nodes.length}):\n${nodes.length ? nodes.slice(0, 90).map((n) => `- ${n.id} | ${pathOf(nodes, n.id).join(' › ')}`).join('\n') : '(nenhum)'}`);
  out.push(`\nÚLTIMAS IDEIAS (${ideas.length}):\n${ideas.length ? ideas.map((i) => `- ${i.id} | ${i.status} | ${cut(i.pain, 110)}${i.who ? ` | para: ${cut(i.who, 40)}` : ''}${i.territory ? ` | tema: ${cut(i.territory, 50)}` : ''}`).join('\n') : '(nenhuma)'}`);
  out.push(`\nÚLTIMOS ROTEIROS: ${scripts.length ? scripts.map((x) => `${x.id} | ${cut(x.title, 60)} | ${x.seconds}s`).join(' ;; ') : '(nenhum)'}`);
  out.push(`ÚLTIMOS ARTIGOS: ${articles.length ? articles.map((x) => `${x.id} | ${cut(x.title, 60)}`).join(' ;; ') : '(nenhum)'}`);
  return out.join('\n');
}
