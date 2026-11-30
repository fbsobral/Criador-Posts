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
    title: 'Converse com a Clara e escreva roteiros como num documento',
    summary: 'Chegou um chat que faz o trabalho de estratégia por você, o roteiro de vídeo ficou muito mais fácil de editar e agora dá para falar em vez de digitar.',
    slides: [
      { icon: 'spark', title: 'Conheça a Clara', body: 'A Clara é a assistente de conteúdo da plataforma. Conte o que você precisa em uma frase, como "quero um vídeo sobre o nosso programa", e ela cuida do resto: pergunta só o que falta, organiza o seu público e os seus temas por baixo dos panos e entrega a ideia, o roteiro ou o artigo pronto para editar.' },
      { icon: 'users', title: 'Ela está sempre à mão', body: 'Em qualquer tela, o balão no canto inferior direito abre o chat sem tirar você da página. O menu "Chat" mostra a mesma conversa em tela cheia.' },
      { icon: 'video', title: 'Roteiro como um documento', body: 'O roteiro agora é um texto único e contínuo: clique em qualquer ponto, selecione entre parágrafos, use as setas, Enter e Backspace como num editor de texto. Desfazer e Refazer valem para tudo, com Ctrl+Z.' },
      { icon: 'bulb', title: 'Refine só o que você quer', body: 'Selecione um trecho e peça um ajuste só nele, ou refine o roteiro inteiro. A sugestão volta como num controle de alterações: o que entra aparece em verde e o que sai, riscado. Você também escolhe a duração total do vídeo.' },
      { icon: 'settings', title: 'Fale em vez de digitar', body: 'Todos os campos de texto têm um microfone no canto. Clique, permita o microfone no navegador na primeira vez e fale: o texto aparece onde está o cursor. Funciona no Chrome, no Edge e no Safari.' },
    ],
  },
];
