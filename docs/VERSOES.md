# Versões e como voltar atrás (rollback)

Cada etapa da rodada de simplificação é publicada na `main` em commits separados. Antes de começar, o ponto de retorno foi guardado como branch no GitHub.

## Pontos de retorno

| Marca (branch no GitHub) | O que é | Commit |
|---|---|---|
| `rollback/antes-simplificacao-2026-12-03` | A `main` exatamente como estava antes da rodada de simplificação | `b585ab9` |

As etapas seguintes (cada uma com o commit em que terminou) ficam na tabela abaixo.

| Etapa | O que mudou | Commit |
|---|---|---|
| 1. Editores | Desfazer e Refazer em todos os editores de post (botões à vista, Ctrl+Z, vale para texto, slides, cores e imagens); cor em trechos do texto (barra que aparece ao selecionar); o servidor passou a guardar a cor do texto | `15fa421` |
| 2. Clara cria posts | A Clara cria posts de imagem (carrossel, capa de notícia e tweet card) a partir de uma ideia, espera ficar pronto e mostra o texto com o link do editor | `ed946c2` |
| 3. Vocabulário | Assuntos (era Territórios), Públicos, Estilos de post, Minhas imagens; Esteira sai do menu; campos da ideia com nomes comuns | `a049988` |
| 4. Início e configurações | Início vira conversa com a Clara (campo e 4 botões grandes), chat abre com o pedido, primeira conversa guiada, Configurações com 'Ajustes avançados' recolhidos | `721b744` |
| 5. Clara entrega primeiro | Ajustes do prompt depois da simulação com 5 clientes (no máximo 1 pergunta antes de entregar, sem botões após entregar, sem emojis); chat com effort medium; simulador `scripts/sim-clara.ts` | `f2edc31` |
| 6. Cartões só das entregas | Clara não mostra mais cartões de bastidores (marca, público, assunto, ideias); simulador fiel ao app. Validação: zero perguntas antes de entregar | `5609d0a` |
| 7. Clara na janelinha | O menu e os botões do Início abrem o chat na janelinha do canto (sem trocar de página); balão "Pergunte à Clara" com a bolinha da inicial | `a0589b4` |

## Como voltar

**Voltar o app inteiro para antes da rodada** (o mais simples: refazer o deploy a partir da branch de retorno)

```bash
git fetch origin
git checkout main
git reset --hard origin/rollback/antes-simplificacao-2026-12-03   # só se for mesmo descartar tudo depois dele
git push --force-with-lease origin main
```

**Desfazer só uma etapa, mantendo as outras** (preferível: não apaga nada do histórico)

```bash
git revert <commit-da-etapa>        # cria um commit novo que desfaz aquela etapa
git push origin main
```

## O que não volta sozinho

- **Migrações do banco** (`0029_platform_updates`, `0030_platform_settings`): só criam tabelas novas. Voltar o código não as remove, e deixá-las não faz mal.
- **Dados que as pessoas já salvaram** (por exemplo, texto colorido nos posts): ficam no banco. Um editor antigo ignora a cor e mostra o texto normal, sem perder o conteúdo.
