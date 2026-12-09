# Calvin Aurora (Monorepo)

- **Firebase:** Nunca fazer deploy nem alterar dados/regras do Firebase sem autorização explícita.
- **Stack:** Next.js 16 (App Router) + React 19 + Tailwind CSS 4 + `@workspace/ui` (`packages/ui`).
- **Comandos:** `pnpm --filter web dev` | `pnpm --filter web typecheck` | `pnpm --filter web lint`
- **Arquitetura:** App em `apps/web` (`output: "export"` apenas quando `NEXT_PUBLIC_CALVIN_PRODUCAO=1` via `scripts/build-firebase.mjs`). Sem rotas de backend (`/api`) no momento.
- **Referência de UI (ler só se precisar de lista de componentes):** `README.md`

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
