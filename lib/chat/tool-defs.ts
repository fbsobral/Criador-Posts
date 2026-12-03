/** Definições das ferramentas da assistente (o que o modelo enxerga). Sem banco, para serem usadas também no simulador de conversas. */

const S = { type: 'string' } as const;
const UUID_LIST = { type: 'array', items: S } as const;

export const TOOLS = [
  {
    name: 'perguntar',
    description: 'Faz uma pergunta ao usuário com opções para clicar. A conversa para aqui até ele responder. Use só para o que apenas o usuário sabe (por exemplo, qual dos públicos cadastrados, o tom da marca, ou o que o negócio faz quando dá para listar opções). Nunca para escolher formato, ideia ou assunto: isso você decide. 2 a 8 opções curtas.',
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
