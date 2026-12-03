import type { UpdateDraft } from './types';

/**
 * Rascunhos de novidades. Quem escreve aqui é a equipe de desenvolvimento (a Claude, combinando antes com o dono da plataforma o que vale contar).
 * Cada rascunho aparece em Novidades > "Para a equipe" e só vai para os usuários quando o super-admin publica (e, se quiser, envia por e-mail).
 * Regras: linguagem simples, o que mudou para quem usa (não como foi feito), sem emojis, sem prometer o que ainda não existe.
 * Ícones disponíveis: spark, posts, image, templates, video, board, target, map, bulb, settings, users.
 */
export const DRAFTS: UpdateDraft[] = [
  {
    slug: '2026-11-clara-e-roteiro',
    date: '2026-11-30',
    title: 'Mais simples de usar: converse com a Clara, crie posts e roteiros sem complicação',
    summary: 'A tela inicial agora é uma conversa: diga o que você precisa e a Clara cuida do resto. Os nomes ficaram mais claros, o editor ganhou desfazer e cor, e dá para falar em vez de digitar.',
    slides: [
      { icon: 'spark', title: 'Conheça a Clara', body: 'A Clara é a assistente de conteúdo da plataforma. Conte o que você precisa em uma frase, como "quero um post sobre o nosso programa", e ela cuida do resto: pergunta só o que falta, organiza o seu público e os seus assuntos por baixo dos panos e entrega o post, o roteiro de vídeo ou o artigo pronto para editar.' },
      { icon: 'users', title: 'Ela está sempre à mão', body: 'Na tela inicial há um campo e botões grandes para pedir o que você quer. Em qualquer tela, o balão no canto inferior direito abre o chat sem tirar você da página.' },
      { icon: 'posts', title: 'Posts de imagem pelo chat', body: 'Peça um carrossel, uma capa de notícia ou um tweet card. A Clara escolhe o formato com bom senso, escreve o texto dos slides e deixa o post pronto para você abrir no editor, trocar a foto e baixar.' },
      { icon: 'video', title: 'Editor: desfazer, refazer e cor', body: 'Errou? O botão Desfazer (e Ctrl+Z) volta atrás em textos, slides, cores e imagens, e o Refazer traz de volta. Selecione qualquer trecho do texto e escolha uma cor para destacar só aquelas palavras.' },
      { icon: 'bulb', title: 'Roteiro como um documento', body: 'O roteiro agora é um texto único e contínuo: clique em qualquer ponto, selecione entre parágrafos e use Enter e Backspace como num editor de texto. Selecione um trecho para pedir um ajuste só nele, e escolha a duração total do vídeo ao refinar o roteiro inteiro.' },
      { icon: 'settings', title: 'Nomes mais claros e fale em vez de digitar', body: 'Territórios agora se chamam Assuntos, Personas viram Públicos, e as configurações mostram só o essencial (o resto fica em Ajustes avançados). Todos os campos de texto têm um microfone no canto: clique, permita o microfone na primeira vez e fale.' },
    ],
  },
];
