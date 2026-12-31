# Regras de layout e design

Regras para criar ou alterar telas do Ordin. Valem para celular, tablet e laptop. O teste `e2e/responsive.spec.ts` confere as que dá para medir.

## Princípios

1. **Nada rola para o lado.** Se não cabe, quebra a linha, empilha ou vira cartão. Única exceção: o gráfico por dia, em mês com muitos dias (ver [Gráficos](#gráficos)).
2. **O conteúdo decide o layout, não a janela.** O menu lateral vai de 64 a 320 px, então a mesma janela pode ter larguras úteis bem diferentes.
3. **Dedo não é mouse.** Um tablet deitado costuma passar de 1024 px e continua precisando de alvos de 44 px.
4. **A ação principal fica sempre à vista.** Em formulários, só os campos rolam.
5. **Uma peça para cada função.** Use os componentes comuns antes de criar outro.

## Tamanhos suportados

| Aparelho | Área útil testada (px) |
| --- | --- |
| Celular | 360×640, 375×812 e deitado 812×375 |
| Tablet comum | 768×1024 |
| TCL TAB A1, 11" (2112×1320) | 660×960, 1056×560, 880×1300 e 1408×780 |
| Laptop 1366×768 | 1366×625, com o menu em 200 e em 320 px |
| Janela pequena | 1024×625, com o menu em 320 px |

A altura de 625 px é o que sobra em 1366×768 depois das barras do navegador. O TAB A1 aparece com duas densidades porque o tamanho em CSS depende da configuração de exibição do aparelho.

## Faixas e toque

`useBreakpoint()` informa:

| Valor | Quando | Uso |
| --- | --- | --- |
| `isMobile` | Até 767 px, ou celular deitado (toque e até 480 px de altura) | `BottomNav`, formulário em folha, ações em largura total |
| `isTablet` | De 768 a 1023 px | Padding de 24 px, menu recolhido por padrão |
| `isTouch` | Abaixo de 1024 px, ou qualquer tela usada com o dedo | Alvos de 44 px |

Não use `window.innerWidth` nem `matchMedia` direto em componentes.

Para colunas dentro do conteúdo, prefira nesta ordem:

1. `grid` com `repeat(auto-fit, minmax(min(100%, Npx), 1fr))`, ou `flex-wrap`.
2. `useElementWidth()`, quando a estrutura muda (tabela ou cartões).
3. `useBreakpoint()`, somente para o que depende do aparelho.

| Lista | Vira cartões abaixo de |
| --- | --- |
| Transações | 820 px |
| Serviços | 1040 px |
| Usuários | 600 px |

Esses limites são da largura **da lista**. Ao acrescentar uma coluna, revise o valor.

## Estrutura da tela

Toda tela com login usa `Page`:

```tsx
<Page title="Categorias" actions={<Button variant="primary">+ Nova categoria</Button>}>
  …
</Page>
```

`Page` cuida da rolagem, do título, do espaço da `BottomNav` e do padding: 16 px no celular, 24 px no tablet, 30 px no computador. No celular, as ações descem para baixo do título e ocupam a largura toda.

- Use `100dvh`, nunca `100vh`: no celular, `100vh` conta a área escondida pela barra do navegador.
- Some `env(safe-area-inset-*)` ao que encosta na borda da tela.
- Itens de `flex` e `grid` com texto precisam de `minWidth: 0`.

## Componentes comuns

| Componente | Função |
| --- | --- |
| `Page` | Moldura da tela |
| `Button` | Ação com texto: `primary`, `secondary` ou `danger`; `busy` durante a execução |
| `IconButton` | Ação só com ícone. `label` é obrigatório |
| `EditDeleteActions` | Editar e excluir no fim de uma linha |
| `FilterBar` | Linha de filtros acima de uma lista. O período vem primeiro, à esquerda |
| `FilterPills` | Filtro de uma opção entre várias |
| `MonthPicker` | Nome do mês que abre a escolha de mês e ano |
| `PeriodFilter` e `usePeriodFilter()` | Período pronto ou personalizado, e o intervalo a enviar para a API |
| `Switch` | Liga/desliga ao lado de um texto ou em coluna de tabela |
| `SwitchPill` | Liga/desliga com o nome dentro, para vários na mesma linha no celular |
| `FormDialog` | Criar e editar |
| `useConfirm()` | Pedir confirmação antes de uma ação |
| `Dialog` | Base dos dois anteriores. Use para outros tipos de modal |
| `FormField` e `useInputStyle()` | Rótulo e aparência dos campos |
| `CardTitle` | Título de cartão, com dica opcional |
| `InfoTip` | Dica do botão "i". Uma frase curta, em linguagem comum |
| `MoneyInput` | Campo de dinheiro, com máscara a partir dos centavos |
| `StatCard` | Indicador numérico |
| `SplitBar` | Barra que divide um valor em partes. O texto ao lado diz o mesmo |
| `StatusMessage` | Mensagem de tela inteira com uma saída |

### Formulários (`FormDialog`)

- Diálogo centralizado; no celular, folha que sobe do rodapé.
- Título, erro e botões ficam fixos. Só os campos rolam.
- **Enter** em um campo salva: `FormDialog` é um `<form>`. Em anotações, cria uma linha.
- O botão de sair é **Cancelar**. Em Serviços é **Fechar**, porque lá "Cancelar" é uma ação sobre o serviço.
- É desenhado direto no `<body>`. Um ancestral com `transform`, como `.animate-fade`, prenderia o `position: fixed`.

### Confirmações (`useConfirm`)

**Nunca use `confirm()`, `alert()` ou `prompt()` do navegador.** Eles fogem do visual do app. O lint recusa os três.

```tsx
const { confirm, confirmDialog } = useConfirm()

const yes = await confirm({
  title: 'Excluir transação?',
  text: '"Mercado" sairá da lista e dos totais. Não é possível desfazer.',
  confirmLabel: 'Excluir',
  danger: true,
})
if (!yes) return
```

- Inclua `{confirmDialog}` no JSX da tela.
- O título é a pergunta. O texto diz o que acontece e com qual item.
- O botão diz a ação: "Excluir", "Tornar master". Nunca "OK" ou "Sim".
- `danger` é para excluir ou cancelar.
- Se a ação já se chama "Cancelar", o botão de sair é **Voltar**.
- O foco começa no botão de sair, para um Enter sem querer não mudar nada.
- Para avisar que algo deu certo ou errado, use `toast`.

### Camadas (`zIndex`)

| Valor | Elemento |
| --- | --- |
| 20 | Dica (`InfoTip`) |
| 50 | `BottomNav` |
| 100 | `Dialog` (formulários e confirmações) |
| 9999 | Toast. Fica acima da `BottomNav` e nunca cobre o menu nem recebe toques fora dele |

## Cor

As cores vêm de `useTheme()`. Não fixe hexadecimais em componentes novos. Confira sempre os temas claro e escuro.

| Token | Uso | Contraste no escuro | Contraste no claro |
| --- | --- | --- | --- |
| `textPrimary` | Texto principal e valores | 14,0 ou mais | 16,0 ou mais |
| `textSecondary` | Rótulos, datas, cabeçalhos, ícones | 5,3 ou mais | 5,6 ou mais |
| `textMuted` | **Só decoração** e estado desativado | 2,7 a 3,0 | 2,8 a 3,0 |
| `accentGreenBright` | Item ativo, foco, destaque | 6,0 ou mais | 7,8 ou mais |
| `income` | Receita | 6,0 ou mais | 4,5 ou mais |
| `expense` | Despesa, erro, exclusão | 4,7 ou mais | 4,3 a 4,5 |

Os valores foram calculados sobre `bgApp` e `bgCard` das paletas sólidas. O mínimo para texto é 4,5, por isso `textMuted` não serve para informação. No tema claro, `expense` fica no limite: evite-o em texto pequeno direto sobre o fundo da página.

Cor nunca é o único sinal: receita e despesa também levam "+" ou "-" e o nome do tipo.

## Tipografia

IBM Plex Sans em tudo, títulos incluídos. A hierarquia vem de tamanho e peso.

| Uso | Tamanho | Peso |
| --- | --- | --- |
| Valor de destaque | 36 px (28 a 30 px no celular) | 600 a 700 |
| Título da tela e do formulário | 18 px | 600 |
| Título de cartão | 16 px | 600 |
| Texto e campos | 14 px | 400 a 500 |
| Botões e textos de apoio | 13 px | 400 a 600 |
| Rótulos, cabeçalhos de tabela, etiquetas | 12 px | 500 |
| Barra inferior e eixos de gráfico | 11 px | 400 a 600 |

- Não use caixa alta em rótulos e cabeçalhos.
- Valores em colunas usam `fontVariantNumeric: 'tabular-nums'`.
- Valor em dinheiro não quebra no meio. Em cartão estreito, ele diminui (`cqi`, como em `StatCard`).
- Em telas de toque, os campos têm 16 px. Abaixo disso o iOS dá zoom na página. A regra está em `index.css`.

## Espaço, cantos e superfície

- Espaços: `spacing` de `theme.ts` (4, 8, 12, 16, 24 e 32 px).
- Entre cartões: 20 px; no celular, 14 px. Dentro do cartão: 20 px. Em `StatCard` `compact`: 10 px entre cartões e 14 px dentro.
- Cantos: `radius.lg` em cartões, `radius.md` em botões e campos, `radius.xl` em formulários, `radius.full` em etiquetas e filtros.
- Todo cartão usa `bgCard`, `cardBorder` e `cardShadow`.
- O que flutua sobre conteúdo (dica, toast, caixa do gráfico) usa `floatBg`, que é opaco. As cores de cartão são translúcidas e deixam o texto de baixo aparecer.
- Cartões na mesma linha têm a mesma altura.
- Vários valores em um cartão formam um extrato: nome à esquerda, valor à direita, um por linha. Não repita o mesmo número com dois nomes. Exemplo: `ServiceSummaryCard`.
- Em listas, explicação que vale para todos os itens aparece uma vez no topo, não em cada item. Exemplo: Usuários.
- Em barras, `pendingFill` é o que falta ou sobra; a cor cheia é o que já aconteceu.
- Indicadores não ficam um por linha no celular. Use `StatCard` com `compact`, dois por linha; o que sobrar ocupa a linha toda com `inline` (rótulo à esquerda, valor à direita). Exemplo: Dashboard.

## Interação

- Todo elemento clicável tem estados de passar o mouse, pressionar e foco. A classe `.ui-btn` traz os três.
- Não remova o contorno de foco com `outline: 'none'` sem pôr outro no lugar.
- Enquanto uma ação roda: `Spinner`, texto no gerúndio ("Salvando…") e cursor de seta. Nunca `wait` nem `not-allowed`.
- Anime somente `transform` e `opacity`, e respeite `prefers-reduced-motion`.

## Textos longos

| Conteúdo | Tratamento |
| --- | --- |
| Descrição, nome, e-mail | Quebra a linha (`overflowWrap: 'anywhere'`) |
| Categoria em etiqueta ou legenda | Reticências, com o texto completo em `title` |
| Valor em dinheiro, data | Nunca quebra nem corta |

## Gráficos

- Ocupam a largura disponível, sem largura fixa.
- O eixo usa valores redondos e poucos rótulos. Se as datas não couberem, mostre uma a cada duas ou três.
- Receita e despesa usam `chartIncome` e `chartExpense`, na mesma escala e com a receita sempre à esquerda. Os dois tons têm claridade diferente, para quem não distingue verde de vermelho. Não os troque por `income` e `expense`.
- Fatias por categoria usam `chartCategories`, na ordem, da maior para a menor. São 12 cores, e as seguidas na lista se distinguem também para daltônicos. Não as repita: da 13ª em diante, use `textMuted`. O nome e o valor ficam sempre na legenda.
- O anel por categoria cresce com o cartão, de 184 a 300 px, só com o espaço que sobra da legenda: os nomes têm prioridade. Com o mouse sobre uma fatia, uma caixa mostra nome, valor exato e porcentagem. As fatias finas demais para o mouse dividem um pouco do espaço da anterior.
- Em telas de toque e janelas com menos de 1024 px, o valor fica em cima da barra. Sempre todos, sem precisar tocar. Se o mês tiver mais dias do que cabem (mínimo de 22 px por dia), o gráfico desliza para o lado dentro do cartão e abre nos dias mais recentes. No computador, uma caixa mostra os valores somente com o mouse sobre as barras do dia (uma área única cobre as duas, com no mínimo 24 px de altura): à direita do cursor, ou à esquerda se for sair do gráfico.
- Sem dados, troque os gráficos por **um** cartão curto que diz por que não há gráfico. Não os esconda sem explicar.

## Antes de entregar

1. Rode `pnpm test:e2e --project=responsive`. Para ver as telas, defina `SHOTS` com uma pasta existente: o teste salva uma imagem de cada uma.
2. Tela nova: inclua-a em `SCREENS`, no `responsive.spec.ts`, com dados longos.
3. Confira os dois temas.
4. Confira com o menu recolhido e com 320 px.
