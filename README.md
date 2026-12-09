# Gestão Multiloja (PDV + ERP)

Sistema completo de gestão comercial desenvolvido para lojas de varejo e atacado com múltiplas unidades. Centraliza vendas, controle de estoque entre filiais, fechamento de caixa, ordens de serviço e relatórios em uma única interface web.

## O que o sistema resolve na prática

- **Operação Multiloja:** alterne entre unidades no mesmo painel e acompanhe estoque e vendas por filial.
- **PDV e Vendas:** registro rápido de vendas, seleção de produtos, devoluções e emissão de comprovantes.
- **Caixa e Fiado:** controle de abertura/fechamento de gaveta, formas de pagamento e acompanhamento de contas a receber.
- **Estoque e Consertos:** gestão de catálogo, peças, reposição e acompanhamento de ordens de serviço.
- **Relatórios e Indicadores:** visão gerencial de faturamento, desempenho por loja e movimentação diária.
- **Assistente Operacional:** atalhos rápidos (`Ctrl/⌘ + K`) e assistente integrado para consultas do dia a dia.

## Arquitetura e Engenharia (Currículo)

Projeto estruturado como **monorepo** gerenciado com **pnpm workspaces** e **Turborepo**, separando aplicação web, API REST e biblioteca de componentes:

- **`apps/web` (Front-end):**
  - **Next.js (App Router) + React + TypeScript** com suporte a tema claro/escuro e interface responsiva.
  - Integração com módulos operacionais, paleta de comandos (`Ctrl/⌘ + K`) e scripts de build para hospedagem.
- **`apps/api` (Back-end):**
  - **Node.js + TypeScript** com arquitetura em camadas (*routes*, *middleware*, *repositories*, *search*, *pricing*).
  - Autenticação via **Bearer Token**, busca e precificação de catálogo, registro de demanda perdida e suporte a **Firebase Realtime Database** com fallback *in-memory* para testes.
  - Suíte de testes automatizados (`apps/api/tests/api.test.ts`) e containerização com **Docker**.
- **`packages/ui` (Design System):**
  - Biblioteca compartilhada de componentes reutilizáveis, tokens visuais e hooks customizados.
- **Qualidade de Código:**
  - Padronização com **ESLint**, **Prettier** e **TypeScript** estrito em todo o monorepo.

## Como executar localmente

Pré-requisitos: **Node.js 20.19+** e **pnpm 10**.

```bash
pnpm install
pnpm dev
```

Após iniciar, acesse `http://localhost:3000` (ambiente de demonstração com dados simulados em memória).
