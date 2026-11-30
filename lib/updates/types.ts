/** Um passo do slider de novidades. */
export type UpdateSlide = {
  title: string;
  body: string;
  /** Nome de um ícone do app (spark, posts, video, target, map, bulb, settings, users…); sem nome usa o padrão. */
  icon?: string;
};

export type UpdateDraft = { slug: string; date: string; title: string; summary: string; slides: UpdateSlide[] };

export type PublishedUpdate = { id: string; slug: string; title: string; summary: string; slides: UpdateSlide[]; publishedAt: string; emailedAt: string | null; emailCount: number };

/** Chave guardada em onboarding_seen quando o usuário já viu uma novidade. */
export const seenKey = (id: string) => `novidade:${id}`;
