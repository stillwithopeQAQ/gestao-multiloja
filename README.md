# Calvin Cell com Aurora

Projeto Next.js com o preset shadcn/ui `b68uAjt5Ky`. O app fica em `apps/web` e os componentes e tokens compartilhados em `packages/ui`. A interface usa DM Sans nos títulos, textos e formulários. A fonte secundária Oxanium identifica datas, atalhos, códigos e indicadores.

## Executar

Na raiz do monorepo, com Node.js 20.19 ou superior e pnpm 10:

```bash
pnpm install
pnpm dev
```

Abra [o login](http://localhost:3000) e entre com o usuário **davi** e a senha **102030**. A página inicial abre o sistema completo após o acesso. A sidebar mostra os módulos permitidos para a loja selecionada. Troque de loja no cabeçalho do sistema e use **Catálogo** na sidebar para consultar os componentes.

Os fluxos multilojas usam o banco simulado da demonstração. A interface Next.js conecta os componentes aos fluxos existentes por meio de `apps/web/public/sistema-demo/aurora-integracao.js`. Os estilos das telas internas ficam em `apps/web/public/sistema-demo/calvin-aurora.css`.

Na [galeria de componentes](http://localhost:3000/componentes), use o botão **Alternar tema** ou a tecla **D** para trocar entre os modos claro e escuro. O formulário de exemplo armazena os dados apenas enquanto a página estiver aberta.

Na aba **Catálogo**, filtre por biblioteca ou busque pelo nome e pelo caso de uso. Abra uma entrada para testar o componente e copiar o exemplo de importação.

## Calvin Cell

O [painel de logística avulso](http://localhost:3000/calvin-cell) usa `CalvinLogistics`. Nessa tela de exemplo, as props `initialOrders` e `initialStock` aceitam os dados de partida e as alterações ficam em memória.

Na aba **beUI**, selecione o período das visitas, explore o gráfico, teste a paleta com **Ctrl/⌘ + K**, envie uma mensagem de exemplo ou alterne o Wallet Card entre Shopping e Atacado. O extrato da galeria usa dados de exemplo. No Painel e no Caixa, o cartão consulta a loja selecionada e abre as operações do sistema.

## Componentes no sistema

| Área | Componentes |
| --- | --- |
| Navegação e conta | Sidebar, Avatar, Breadcrumb, Breadcrumb-01, Button, Command, Command-03, Input Group, Switch-06, Tooltip e Tooltip-04 |
| Painel e Caixa | Wallet Card, Action Swap, Badge, Card, Dialog, Empty, Item no extrato diário, Tabs para gaveta e pagamentos, Input animado, Fluid Tabs, barra de etapas do Onboarding Screen e botão animado para incluir uma peça no carrinho |
| Estoque | Badge-06, Empty, Empty-03, Field, Label, Pagination, paginação de Table-14, Popover, Popover-13, Separator, Switch e Toggle |
| Relatórios | Dashboard-01, Spot-01, Spot-04, Scene-01, Chart, Sparkline, Animated Number, Number Ticker e Popover Morph |
| Caramelo | Magnetic, botão com Motion, Command Palette, Floating Diamonds durante a resposta, Dynamic Island para retomar a conversa e Text Reveal na saudação. |

O ícone do Caramelo está em `apps/web/public/sistema-demo/images/caramelo.png`. Foi gerado com ImageGen a partir de quadros do vídeo do cachorro, usando como referência a pelagem caramelo, as orelhas assimétricas e a mancha clara no peito para criar um ícone transparente e legível em tamanho pequeno.

<details>
<summary>Prompt enviado ao ImageGen integrado</summary>

```text
Logo-brand. Reference photographs are identity references only for Caramelo, the adopted dog. Generate one square transparent-background mascot icon for a dark Aurora retail assistant. Clean flat vector-like contemporary dog head and a tiny visible neck, cropped close, warm caramel two-tone fur, the exact distinctive asymmetric ears with one extended outward and one flopped down, soft brown nose, dark almond eyes and subtle light chest spot. Slightly off-center natural alert gaze toward us. Friendly and recognizable at 36 pixels, broad smooth forms, clean silhouette, restrained highlights, no text, no robot costume, no badge/background, no alpha checkerboard or shadows.
```

</details>

## Componentes para reutilizar

| Componente | Onde encaixar |
| --- | --- |
| Command-07 | Selecionar vários produtos na venda ou na contagem de uma prateleira |
| Command-08 | Buscar categoria e subcategoria no cadastro de peças |
| Command-09 | Escolher o responsável por um conserto ou uma entrega |
| Message e Message Scroller | Dar formato às mensagens e facilitar a navegação em conversas longas do Caramelo |
| Skeleton-12 | Apresentar o carregamento inicial de um histórico de conversa |
| Typing e Blur Up Char | Cursor animado para estados breves e entrada por letra de títulos curtos. Ambos têm prévia no catálogo. |
| Preview Rail | Percorrer anexos de uma ordem de serviço ou artes de campanha |
| Toggle Group | Alternar entre estoque da loja, outra loja e ambas |
| Textarea de shadcn/ui | Campos de observação em consertos e devoluções |
| Onboarding Screen completo | Cadastro guiado do primeiro operador ou da primeira loja. O Caixa já usa a barra de etapas. |

Input e Table de shadcn/ui também podem ser reaproveitados nas telas internas. Eles já aparecem no painel de logística avulso. O estoque do sistema completo usa a tabela da demonstração com a paginação de Table-14, preservando os controles de cada produto.

## Adicionar componentes

```bash
pnpm dlx shadcn@latest add -c apps/web nome-do-componente
```
