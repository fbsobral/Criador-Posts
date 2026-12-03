import { desc, eq } from 'drizzle-orm';
import { db } from '@/db';
import { brandSettings, contentIdeas, personas, substackPosts, videoScripts } from '@/db/schema';
import type { Ctx } from '@/lib/ctx';
import { pathOf } from '@/lib/territory';
import { loadTerritoryNodes } from '@/lib/territory-server';
import { loadBrandProfile } from '@/lib/video-server';

export { CHAT_NAME, CHAT_SYSTEM } from './system';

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
