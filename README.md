# Gestão Multiloja (PDV + ERP)

Sistema completo de gestão comercial desenvolvido para lojas de varejo e atacado com múltiplas unidades. Centraliza vendas, controle de estoque entre filiais, fechamento de caixa, ordens de serviço e relatórios em uma única interface web.

## O que o sistema resolve na prática

- **Operação Multiloja:** alterne entre unidades no mesmo painel e acompanhe estoque e vendas por filial.
- **PDV e Vendas:** registro rápido de vendas, seleção de produtos, devoluções e emissão de comprovantes.
- **Caixa e Fiado:** controle de abertura/fechamento de gaveta, formas de pagamento e acompanhamento de contas a receber.
- **Estoque e Consertos:** gestão de catálogo, peças, reposição e acompanhamento de ordens de serviço.
- **Relatórios e Indicadores:** visão gerencial de faturamento, desempenho por loja e movimentação diária.
- **Assistente Operacional:** atalhos rápidos (`Ctrl/⌘ + K`) e assistente integrado para consultas do dia a dia.

## Arquitetura (para avaliação técnica)

Projeto estruturado em **monorepo** com separação clara entre front-end, API e biblioteca de componentes:

- `apps/web` — Aplicação web em **Next.js** e **React** com modo claro/escuro e interface responsiva.
- `apps/api` — API em **TypeScript / Node.js** para catálogo, busca, precificação e persistência.
- `packages/ui` — Biblioteca própria de componentes reutilizáveis e tokens visuais.

## Como executar localmente

Pré-requisitos: **Node.js 20.19+** e **pnpm 10**.

```bash
pnpm install
pnpm dev
```

Após iniciar, acesse `http://localhost:3000` (ambiente de demonstração com dados simulados em memória).
