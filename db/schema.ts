import { sql } from 'drizzle-orm';
import type { ScriptData, VideoPart } from '../lib/video';
import type { PersonaData } from '../lib/persona';
import type { ArticleMeta } from '../lib/substack';
import type { UpdateSlide } from '../lib/updates/types';
import { type AnyPgColumn, boolean, customType, index, integer, jsonb, pgEnum, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';

const bytea = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => 'bytea' });
const tsvector = customType<{ data: string }>({ dataType: () => 'tsvector' });

/** Tema de cores do carrossel (mesmo formato usado pelo editor). */
export type Theme = Record<string, string>;

/** Aparência aplicada a um carrossel: tema, fonte e largura do texto. */
export type Style = { theme: Theme; font: string; width: string };

/** Conteúdo bruto de um post, no formato do editor (`g` globais + `slides`). */
export type PostData = { v: number; g: Record<string, unknown>; slides: unknown[] | null };

/** Espelho dos usuários do Clerk (a fonte de verdade continua sendo o Clerk). */
export const users = pgTable('users', {
  id: text('id').primaryKey(), // clerk user id
  email: text('email'),
  name: text('name'),
  imageUrl: text('image_url'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

/** Marca = tenant. Cada marca corresponde a uma Organization do Clerk. */
export const brands = pgTable(
  'brands',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    clerkOrgId: text('clerk_org_id').notNull(),
    name: text('name').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [uniqueIndex('brands_clerk_org_id_idx').on(t.clerkOrgId)],
);

/** Configurações da marca: perfil e cabeçalho padrão dos posts + estilo padrão. */
export const brandSettings = pgTable('brand_settings', {
  brandId: uuid('brand_id').primaryKey().references(() => brands.id, { onDelete: 'cascade' }),
  displayName: text('display_name').notNull().default(''),
  handle: text('handle').notNull().default(''),
  /** @ de cada rede (o editor exporta uma versão por conta). */
  instagram: text('instagram').notNull().default(''),
  tiktok: text('tiktok').notNull().default(''),
  x: text('x').notNull().default(''),
  topic: text('topic').notNull().default(''),
  year: text('year').notNull().default(''),
  avatarUrl: text('avatar_url'),
  style: jsonb('style').$type<Style | null>(),
  /** Identidade da marca usada pela IA em toda geração. */
  aiNiche: text('ai_niche').notNull().default(''),
  aiAudience: text('ai_audience').notNull().default(''),
  aiVoice: text('ai_voice').notNull().default(''),
  aiRules: text('ai_rules').notNull().default(''),
  aiCta: text('ai_cta').notNull().default(''),
  aiExamples: text('ai_examples').notNull().default(''),
  /** Estilo visual das imagens geradas (ex.: "fotografia realista, tons quentes, sem pessoas"). */
  aiImageStyle: text('ai_image_style').notNull().default(''),
  /** Regras das legendas (hashtags fixas, rodapé, tamanho, emojis…). */
  aiCaptionRules: text('ai_caption_rules').notNull().default(''),
  /** Último ICP (perfil de cliente ideal) usado para gerar personas. */
  personaIcp: text('persona_icp').notNull().default(''),
  /** O que a organização faz (oferta, proposta de valor, temas em que quer ser autoridade). Base para personas, territórios e todo conteúdo gerado. */
  aiAbout: text('ai_about').notNull().default(''),
  /** Critérios e faixas de prioridade dos territórios (nulo = padrão do app). */
  priorityConfig: jsonb('priority_config').$type<import('@/lib/priority').PriorityConfig>(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

/**
 * Templates = formatos de post. Cada um aponta para um editor (`editor`), que define
 * a estrutura dos slides. `brandId` nulo = formato global da plataforma.
 */
export const templates = pgTable(
  'templates',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    brandId: uuid('brand_id').references(() => brands.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    description: text('description').notNull().default(''),
    editor: text('editor').notNull().default('carrossel'),
    createdBy: text('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('templates_brand_idx').on(t.brandId)],
);

/** Conjuntos de cores salvos pela marca (aparecem em "Cores do template" no editor). */
export const colorPalettes = pgTable(
  'color_palettes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    brandId: uuid('brand_id').notNull().references(() => brands.id, { onDelete: 'cascade' }),
    editor: text('editor').notNull().default('carrossel'),
    name: text('name').notNull(),
    theme: jsonb('theme').$type<Theme>().notNull(),
    createdBy: text('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('color_palettes_brand_idx').on(t.brandId)],
);

export const postStatus = pgEnum('post_status', ['draft', 'published']);

export const posts = pgTable(
  'posts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    brandId: uuid('brand_id').notNull().references(() => brands.id, { onDelete: 'cascade' }),
    templateId: uuid('template_id').references(() => templates.id, { onDelete: 'restrict' }),
    /** Post de origem quando este foi criado por conversão de formato. */
    sourcePostId: uuid('source_post_id'),
    /** Legenda do post (para publicar junto com os slides). */
    caption: text('caption').notNull().default(''),
    title: text('title').notNull().default('Sem título'),
    status: postStatus('status').notNull().default('draft'),
    data: jsonb('data').$type<PostData>().notNull(),
    createdBy: text('created_by').references(() => users.id, { onDelete: 'set null' }),
    updatedBy: text('updated_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('posts_brand_idx').on(t.brandId, t.updatedAt)],
);

export const itemStatus = pgEnum('generation_item_status', ['queued', 'running', 'done', 'error']);

/** Lote de geração com IA (vários posts de uma vez). */
export const generationBatches = pgTable(
  'generation_batches',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    brandId: uuid('brand_id').notNull().references(() => brands.id, { onDelete: 'cascade' }),
    templateId: uuid('template_id').references(() => templates.id, { onDelete: 'set null' }),
    /** 'tema' = a IA escreve; 'roteiro' = a IA só estrutura o texto enviado; 'ideia' = nasce de uma ideia de conteúdo estruturada. */
    mode: text('mode').notNull().default('tema'),
    /** Quantidade de slides; 0 = a IA decide pelo conteúdo. */
    slidesTarget: integer('slides_target').notNull().default(7),
    /** Ângulo narrativo do carrossel (id de CAROUSEL_ANGLES); vazio = a IA escolhe. */
    angle: text('angle').notNull().default(''),
    /** Ideia de conteúdo de origem (para o lote que nasce de uma ideia). */
    ideaId: uuid('idea_id'),
    /** Roteiro dos slides aprovado pelo usuário antes da escrita (opcional). */
    plan: jsonb('plan').$type<{ angle?: string; promise?: string; slides: { role: string; message: string }[] } | null>(),
    /** Gerar também as imagens (Nano Banana) dos slides. */
    withImages: boolean('with_images').notNull().default(false),
    /** Briefing de imagens deste lote (somado ao da marca; vai para cada post gerado). */
    imageBrief: text('image_brief').notNull().default(''),
    facts: text('facts').notNull().default(''),
    instructions: text('instructions').notNull().default(''),
    createdBy: text('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('generation_batches_brand_idx').on(t.brandId, t.createdAt)],
);

/** Um post a gerar dentro do lote. */
export const generationItems = pgTable(
  'generation_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    batchId: uuid('batch_id').notNull().references(() => generationBatches.id, { onDelete: 'cascade' }),
    brandId: uuid('brand_id').notNull().references(() => brands.id, { onDelete: 'cascade' }),
    brief: text('brief').notNull(),
    status: itemStatus('status').notNull().default('queued'),
    postId: uuid('post_id').references(() => posts.id, { onDelete: 'set null' }),
    /** Sugestões de imagem por slide (a IA descreve, você insere). */
    notes: jsonb('notes').$type<string[]>(),
    error: text('error'),
    inputTokens: integer('input_tokens').notNull().default(0),
    outputTokens: integer('output_tokens').notNull().default(0),
    imageCount: integer('image_count').notNull().default(0),
    attempts: integer('attempts').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('generation_items_batch_idx').on(t.batchId, t.status), index('generation_items_brand_idx').on(t.brandId, t.createdAt)],
);

/** Registro de cada imagem gerada com IA (auditoria e limite diário por marca). */
export const imageGenerations = pgTable(
  'image_generations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    brandId: uuid('brand_id').notNull().references(() => brands.id, { onDelete: 'cascade' }),
    userId: text('user_id').references(() => users.id, { onDelete: 'set null' }),
    model: text('model').notNull(),
    prompt: text('prompt').notNull(),
    aspectRatio: text('aspect_ratio').notNull().default('1:1'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('image_generations_brand_idx').on(t.brandId, t.createdAt)],
);

/**
 * Galeria de imagens da marca (geradas com IA ou enviadas). Os posts guardam só a referência
 * (`/api/assets/:id`), não os bytes. `search` é uma coluna de busca de texto em português.
 */
export const assets = pgTable(
  'assets',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    brandId: uuid('brand_id').notNull().references(() => brands.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull().default('upload'), // 'ai' | 'upload'
    mime: text('mime').notNull(),
    bytes: bytea('bytes').notNull(),
    thumb: bytea('thumb'),
    size: integer('size').notNull().default(0),
    width: integer('width'),
    height: integer('height'),
    /** Descrição da imagem (para IA: o prompt usado). */
    description: text('description').notNull().default(''),
    /** Palavras-chave separadas por espaço (minúsculas). */
    tags: text('tags').notNull().default(''),
    contentHash: text('content_hash').notNull(),
    usageCount: integer('usage_count').notNull().default(0),
    lastUsedAt: timestamp('last_used_at'),
    createdBy: text('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    search: tsvector('search').generatedAlwaysAs(sql`to_tsvector('portuguese', coalesce(description, '') || ' ' || coalesce(tags, ''))`),
  },
  (t) => [
    index('assets_brand_idx').on(t.brandId, t.createdAt),
    index('assets_search_idx').using('gin', t.search),
    uniqueIndex('assets_brand_hash_idx').on(t.brandId, t.contentHash),
  ],
);

/** Formato de vídeo curto: partes em ordem, cada uma com instruções próprias. `brandId` nulo = global. */
export const videoFormats = pgTable(
  'video_formats',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    brandId: uuid('brand_id').references(() => brands.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    description: text('description').notNull().default(''),
    defaultSeconds: integer('default_seconds').notNull().default(45),
    parts: jsonb('parts').$type<VideoPart[]>().notNull(),
    createdBy: text('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('video_formats_brand_idx').on(t.brandId)],
);

/** Roteiro de vídeo curto gerado (ou escrito) para Reels, TikTok ou Shorts. */
export const videoScripts = pgTable(
  'video_scripts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    brandId: uuid('brand_id').notNull().references(() => brands.id, { onDelete: 'cascade' }),
    formatId: uuid('format_id').references(() => videoFormats.id, { onDelete: 'set null' }),
    /** Nome do formato no momento da geração (o formato pode mudar ou ser excluído depois). */
    formatName: text('format_name').notNull().default(''),
    /** Gerados na mesma rodada compartilham o lote. */
    batchId: uuid('batch_id'),
    title: text('title').notNull().default('Sem título'),
    platform: text('platform').notNull().default('reels'),
    seconds: integer('seconds').notNull().default(45),
    /** Ideia/ângulo que originou o roteiro. */
    angle: text('angle').notNull().default(''),
    status: text('status').notNull().default('draft'), // 'draft' | 'ready'
    data: jsonb('data').$type<ScriptData>().notNull(),
    inputTokens: integer('input_tokens').notNull().default(0),
    outputTokens: integer('output_tokens').notNull().default(0),
    createdBy: text('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('video_scripts_brand_idx').on(t.brandId, t.updatedAt)],
);

/** Agrupamento de personas (uma coluna do quadro). */
export const personaGroups = pgTable(
  'persona_groups',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    brandId: uuid('brand_id').notNull().references(() => brands.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    description: text('description').notNull().default(''),
    position: integer('position').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('persona_groups_brand_idx').on(t.brandId, t.position)],
);

/** Persona (arquétipo de cliente). Ao excluir o grupo, a persona fica "sem grupo". */
export const personas = pgTable(
  'personas',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    brandId: uuid('brand_id').notNull().references(() => brands.id, { onDelete: 'cascade' }),
    groupId: uuid('group_id').references(() => personaGroups.id, { onDelete: 'set null' }),
    name: text('name').notNull(),
    /** Frase curta que resume a persona. */
    tagline: text('tagline').notNull().default(''),
    data: jsonb('data').$type<PersonaData>().notNull(),
    position: integer('position').notNull().default(0),
    source: text('source').notNull().default('manual'), // 'ai' | 'manual'
    createdBy: text('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('personas_brand_idx').on(t.brandId, t.groupId, t.position)],
);

/** Território: nó do mapa mental de conteúdo da marca (árvore com vários níveis). Excluir o pai exclui os filhos. As personas se ligam ao território em `territory_personas`; `persona_id` aqui é só a ORIGEM (quem inspirou o tema), não o dono. */
export const territories = pgTable(
  'territories',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    brandId: uuid('brand_id').notNull().references(() => brands.id, { onDelete: 'cascade' }),
    /** Origem: persona cujas dores geraram o tema. Nulo = tema macro (nasceu sem persona). Não restringe quem pode usar o território. */
    personaId: uuid('persona_id').references(() => personas.id, { onDelete: 'set null' }),
    parentId: uuid('parent_id').references((): AnyPgColumn => territories.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    description: text('description').notNull().default(''),
    position: integer('position').notNull().default(0),
    /** Prioridade da pauta: 1 a 100 (nulo = ainda sem classificação). */
    score: integer('score'),
    scoreReason: text('score_reason').notNull().default(''),
    source: text('source').notNull().default('manual'), // 'ai' | 'manual'
    createdBy: text('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('territories_persona_idx').on(t.brandId, t.personaId, t.parentId, t.position)],
);

/** Guias de ajuda (tour geral e guias por módulo) que cada usuário já viu. Por usuário, não por marca: quem entra em outra marca não vê o tour de novo. */
export const onboardingSeen = pgTable(
  'onboarding_seen',
  {
    userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    /** 'geral' ou a chave do módulo (posts, personas, territorios…). */
    key: text('key').notNull(),
    seenAt: timestamp('seen_at').defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.key] })],
);

/** Ligação território × persona: a persona "enxerga" o tema, e a tradução diz como ele aparece no dia a dia dela. Vale também para os filhos do território (herança). */
export const territoryPersonas = pgTable(
  'territory_personas',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    brandId: uuid('brand_id').notNull().references(() => brands.id, { onDelete: 'cascade' }),
    territoryId: uuid('territory_id').notNull().references(() => territories.id, { onDelete: 'cascade' }),
    personaId: uuid('persona_id').notNull().references(() => personas.id, { onDelete: 'cascade' }),
    /** Como o tema aparece na vida da persona (cena, linguagem, o que ela já sente). Vazio = ligada, ainda sem tradução. */
    translation: text('translation').notNull().default(''),
    source: text('source').notNull().default('manual'), // 'ai' | 'manual'
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [uniqueIndex('territory_personas_pair_idx').on(t.territoryId, t.personaId), index('territory_personas_brand_idx').on(t.brandId, t.personaId)],
);

/** Ideia de conteúdo: pode nascer de um território (ou não). Guarda o nome da persona e o caminho do território como texto, para sobreviver se forem excluídos. */
export const contentIdeas = pgTable(
  'content_ideas',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    brandId: uuid('brand_id').notNull().references(() => brands.id, { onDelete: 'cascade' }),
    /** A persona principal (a primeira da lista). Nulo = público geral. */
    personaId: uuid('persona_id').references(() => personas.id, { onDelete: 'set null' }),
    /** Todas as personas da ideia, na ordem (a primeira é a principal). Duas ou mais = público amplo: o conteúdo fala com o grupo. */
    personaIds: uuid('persona_ids').array().notNull().default(sql`'{}'::uuid[]`),
    /** Nome(s) da(s) persona(s), separados por vírgula. */
    personaName: text('persona_name').notNull().default(''),
    territoryId: uuid('territory_id').references(() => territories.id, { onDelete: 'set null' }),
    /** Caminho do território (ex.: "Moradia › Aluguel"). */
    territory: text('territory').notNull().default(''),
    /** Dor, em linguagem de rua. */
    pain: text('pain').notNull(),
    /** Impacto da dor na vida da pessoa. */
    impact: text('impact').notNull().default(''),
    /** Causa (coletiva, não culpa individual). */
    cause: text('cause').notNull().default(''),
    /** Guia: o enquadramento progressista (Lakoff). */
    guide: text('guide').notNull().default(''),
    /** Argumentos: o que sustenta a solução da dor (itens para considerar na construção do roteiro ou do post; não é passo a passo). */
    args: text('args').notNull().default(''),
    /** Ganho concreto quando o plano funciona. */
    gain: text('gain').notNull().default(''),
    /** Desejo de fundo (o que a pessoa quer ser/sentir). */
    desire: text('desire').notNull().default(''),
    cta: text('cta').notNull().default(''),
    status: text('status').notNull().default('idea'), // 'idea' | 'approved' | 'used'
    source: text('source').notNull().default('manual'), // 'ai' | 'manual'
    createdBy: text('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('content_ideas_brand_idx').on(t.brandId, t.personaId, t.createdAt)],
);

/** Artigo para o Substack (texto em Markdown). Pode nascer de uma ideia de conteúdo. */
export const substackPosts = pgTable(
  'substack_posts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    brandId: uuid('brand_id').notNull().references(() => brands.id, { onDelete: 'cascade' }),
    ideaId: uuid('idea_id').references(() => contentIdeas.id, { onDelete: 'set null' }),
    title: text('title').notNull().default('Sem título'),
    subtitle: text('subtitle').notNull().default(''),
    body: text('body').notNull().default(''),
    status: text('status').notNull().default('draft'), // 'draft' | 'reviewed' | 'published'
    angle: text('angle').notNull().default(''),
    meta: jsonb('meta').$type<ArticleMeta>().notNull(),
    inputTokens: integer('input_tokens').notNull().default(0),
    outputTokens: integer('output_tokens').notNull().default(0),
    createdBy: text('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('substack_posts_brand_idx').on(t.brandId, t.updatedAt)],
);

/** Novidades publicadas da plataforma (valem para todas as marcas). O rascunho nasce em lib/updates/drafts.ts; publicar copia o texto (editável) para cá. */
export const platformUpdates = pgTable(
  'platform_updates',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** Identifica o rascunho de origem (um rascunho só pode ser publicado uma vez). */
    slug: text('slug').notNull(),
    title: text('title').notNull(),
    summary: text('summary').notNull().default(''),
    slides: jsonb('slides').$type<UpdateSlide[]>().notNull().default(sql`'[]'::jsonb`),
    publishedAt: timestamp('published_at').defaultNow().notNull(),
    /** Último envio por e-mail para todos os usuários. */
    emailedAt: timestamp('emailed_at'),
    emailCount: integer('email_count').notNull().default(0),
    createdBy: text('created_by').references(() => users.id, { onDelete: 'set null' }),
  },
  (t) => [uniqueIndex('platform_updates_slug_idx').on(t.slug), index('platform_updates_published_idx').on(t.publishedAt)],
);

/** Configurações da plataforma que o super-admin edita na tela (ex.: o envio de e-mail). Segredos ficam criptografados (ver lib/secrets.ts). */
export const platformSettings = pgTable('platform_settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
  updatedBy: text('updated_by').references(() => users.id, { onDelete: 'set null' }),
});
