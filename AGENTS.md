# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
pnpm dev        # Start dev server (Vite + HMR)
pnpm build      # Type-check (tsc -b) then bundle (vite build)
pnpm lint       # Run ESLint
pnpm preview    # Preview production build locally
pnpm test:e2e          # Playwright e2e (sobe API própria na 3100 + Vite na 5391)
pnpm test:e2e:ui       # Idem, no modo UI do Playwright
pnpm test:e2e:real     # Smoke opcional com sessão real salva à mão (ver "E2E")
pnpm test:bypass-guard # Prova que o bypass de auth do e2e não entra num build
```

> This project uses **pnpm** as the package manager.

## Stack

- **React 19** + **TypeScript 5** (strict mode)
- **Vite 8** with `@vitejs/plugin-react` (Oxc transformer)
- **react-router-dom v7** — BrowserRouter, rotas em `src/App.tsx`
- **@tanstack/react-query v5** — QueryClient configurado em `src/main.tsx`
- **axios** — cliente HTTP em `src/api/client.ts`
- **zod v4** — schemas em `src/schemas/`
- **react-hook-form** + **@hookform/resolvers** — formulários (ainda não implementados nas páginas)

## TypeScript Configuration

Two tsconfig files via project references:

- `tsconfig.app.json` — app source code (target ES2023, strict, `noUnusedLocals`, `noUnusedParameters`)
- `tsconfig.node.json` — Vite config only

## Environment Variables

- `VITE_API_URL` — base URL do backend (default: `https://localhost:54732`; a API NestJS roda em `http://localhost:3000`)
- `VITE_NEON_AUTH_URL` — Auth URL do Neon Auth (Neon Console → Auth → Configuration; uma por branch — use a branch `dev` localmente)
- Criar `.env.local` para sobrescrever localmente (ver `.env.example`).

## Auth (Neon Auth)

- **Cliente:** `src/lib/auth.ts` — `@neon/auth` com `BetterAuthVanillaAdapter`. A sessão fica num cookie HttpOnly no domínio do Neon.
  - O JWT para a API vem de `getSession().data.session.token`, guardado em cache até ~60 s antes de expirar (15 min).
  - Não usar `getJWTToken()`, que chama `/get-jwt-token` e dá 404, nem `token()`, que devolve a sessão.
  - O SDK lança `AuthApiError` com um `code` no estilo Supabase. O código original do Better Auth (ex.: `INVALID_OTP`) fica em `error.error.code`; o `attempt()` normaliza isso.
- **Contexto:** `useAuth()` (`src/context/AuthContext.tsx`) é a única superfície de auth para componentes. Os tipos são do app (`AuthUser`), não do SDK.
  - Ações: `signIn`, `signUp`, `signOut`, `signInWithGoogle`, `verifyEmail`, `resendVerificationCode`, `requestPasswordReset`, `resetPassword`.
  - Mensagens de erro pt-BR em `mapAuthError` (`AuthProvider.tsx`).
- **API:** `src/api/client.ts` manda `Authorization: Bearer <jwt>`.
  - Num 401, renova o token e tenta de novo **uma** vez.
  - O 403 de união de contas insegura vira toast e redireciona para `/esqueci-senha`.
- **Códigos:** 6 dígitos, valem **~5 min** (o e-mail diz 10). O login com e-mail não confirmado **não** reenvia código, então o `signIn` chama `sendVerificationOtp` antes de ir para `/verificar-email`.
- **Google:** `signIn.social` com `errorCallbackURL: /login`. A tela de login traduz `?error=` (ex.: `account_not_linked`).

## E2E (Playwright)

- **Specs** em `e2e/*.spec.ts`; fixtures em `e2e/fixtures.ts`. Projetos `mobile` (375×812, touch) e `desktop` (1440×900): todo spec roda nos dois.
- **Servidores próprios** (`playwright.config.ts`), sem tocar nos de dev (3000/5173) nem no Neon:
  - API na **3100** via `e2e/start-api.mjs`: banco Postgres **local** `ordin_e2e` (host/credenciais de `ordin-backend-node/env/test.env`), cria o banco, roda `prisma migrate deploy` + `test/sql/neon-auth.sql` e **trunca as tabelas a cada run**. `NODE_ENV=test`, `AUTH_USE_NEON=false` (todo request = master user). Recusa rodar se o host não for local. Compila em `ordin-backend-node/node_modules/.cache/ordin-e2e-ui` — nunca no `dist/` do backend.
  - Vite na **5391** com `VITE_AUTH_BYPASS=true` (sempre novo; 5174 é o fallback do Vite quando a 5173 está ocupada).
  - Localmente reaproveita uma API já de pé na 3100 (`reuseExistingServer`), sem migrar nem truncar de novo; se mudou o backend, derrube-a.
- **Bypass de auth (só e2e):** `src/lib/authBypass.ts`. Ativo só com `import.meta.env.DEV && VITE_AUTH_BYPASS === 'true'`. A sessão vem de `localStorage['ordin.e2e.session']` (sem chave = deslogado); `getAccessToken` manda um token fixo; `signOut`/`updateName` mexem só nessa chave.
  - **Nunca em produção:** `vite.config.ts` aborta `vite build` com a flag ligada, e `pnpm test:bypass-guard` verifica isso e que o bundle de produção não contém o código do bypass.
- **Escrever um spec:** importe `test`/`expect` de `./fixtures`. Começa logado (fixture `signedIn`); para deslogado, `test.use({ signedIn: false })`. Use `uniqueName(testInfo, 'Prefixo')` para dados (mobile e desktop rodam em paralelo no mesmo usuário) e `createCategoryViaApi` para setup. Seletores por papel/label/texto pt-BR; botões só com ícone precisam de `aria-label`.
- **Bug conhecido:** no mobile o sheet de categoria (`zIndex: 30`) fica sob a `BottomNav` (`z-index: 50`) e cobre "Salvar"; os specs de categoria estão em `test.fixme` no mobile até corrigir.
- **Smoke com login real (opcional):** com os servidores de dev de pé (5173 + API 3000 com Neon), salve a sessão logando **à mão** na janela que abrir:
  ```bash
  pnpm exec playwright codegen --save-storage=e2e/.auth/real-user.json http://localhost:5173/login
  ```
  Depois `pnpm test:e2e:real` (só leitura; pula se o arquivo não existe). `e2e/.auth/` é gitignored. Agentes nunca rodam o passo que digita a senha.

## Architecture

```text
src/
├── types/          # DTOs e tipos TypeScript (transaction.ts, category.ts)
├── api/            # client.ts (axios) + transactions.ts + categories.ts
├── schemas/        # Zod schemas para validação de formulários
├── hooks/          # TanStack Query hooks (useTransactions, useCategories, etc.)
├── components/
│   ├── ui/         # Primitivos reutilizáveis (Button, Input, Badge) — a criar
│   └── shared/     # Sidebar, TopBar, StatCard, BarChart, DonutChart,
│                   # TransactionTable, CategoryPanel
├── pages/
│   ├── Dashboard/  # index.tsx — cards de saldo, gráficos, últimas transações
│   └── Transactions/ # index.tsx — tabela filtrável por tipo
└── theme.ts        # Tokens de cor, radius e spacing (usar sempre, nunca hardcodar)
```

### Rotas

| Path            | Componente                        |
|-----------------|-----------------------------------|
| `/`             | `DashboardPage`                   |
| `/transacoes`   | `TransactionsPage`                |
| `/categorias`   | `TransactionsPage` (placeholder)  |
| `/receitas`     | `TransactionsPage` (placeholder)  |
| `/configuracoes`| `PlaceholderPage`                 |
| `/usuarios`     | `UsersPage` — só `master`         |
| `/login`, `/signup` | públicas (Google + e-mail/senha) |
| `/verificar-email` | pública — código de 6 dígitos (email no `location.state`) |
| `/esqueci-senha`, `/redefinir-senha` | públicas — reset de senha por código |

### Permissões

- `basic` = Dashboard, Transações e Categorias; `services` = Serviços; `master` = tudo + `/usuarios`. A API é quem garante (403); o front só acompanha.
- `useAccess()` (`src/hooks/useAccess.ts`) lê `GET /v1/me`: `can(permissao)`, `home`. O `AppShell` só desenha depois que as permissões chegam.
- Tela nova: envolva a rota em `<RequirePermission permission="…">` (`App.tsx`) e declare `permission` no item de menu em `Sidebar` **e** `BottomNav`.
- **Antes de criar tela ou permissão nova**, leia `docs/pendencias.md`: há débitos de escalabilidade a resolver nesse momento.
- Um 403 de permissão (`PERMISSION_DENIED_MESSAGE`, igual ao texto da API) recarrega `/v1/me`, e a tela aberta vira "Sem acesso".
- No e2e a API responde sempre como master; para simular outro usuário, intercepte `/v1/me` (ver `e2e/permissions.spec.ts`).

### API contract

Todos os endpoints retornam `{ data: T, requestId: string }`.
O interceptor de resposta em `client.ts` extrai `{ message, requestId }` nos erros.

### Estilização

- **Sem Tailwind instalado como plugin** — usar inline styles + tokens de `src/theme.ts`.
- Gráficos feitos com SVG puro (sem biblioteca de charts).
- Mock data dentro dos próprios componentes `BarChart` e `DonutChart` — substituir quando o backend estiver pronto.

## Screenshot Workflow

- `pnpm dev` sobe na porta padrão do Vite (normalmente 5173).
- Puppeteer instalado globalmente: `C:/nvm4w/nodejs/node_modules/puppeteer`
- Para tirar screenshot manualmente:

  ```js
  const puppeteer = require('C:/nvm4w/nodejs/node_modules/puppeteer');
  // ... launch, goto, screenshot
  ```

- Salvar em `./temporary screenshots/screenshot-N-label.png`
- `serve.mjs` e `screenshot.mjs` **não existem** neste projeto — usar o dev server do Vite diretamente.

## API Inspection

- Antes de escrever código que dependa do contrato de um endpoint, use `curl` via Bash para inspecionar a resposta real.
- O backend corre em `https://localhost:54732` (ou o valor de `VITE_API_URL`).
- Exemplo: `curl -sk https://localhost:54732/v1/transactions`
- Isso evita erros de tipo como enums numéricos vs strings, wrappers de resposta inesperados, etc.

## Always Do First

- **Invoke the `frontend-design` skill** before writing any frontend code, every session, no exceptions.

## Reference Images

- If a reference image is provided: match layout, spacing, typography, and color exactly. Swap in placeholder content (images via `https://placehold.co/`, generic copy). Do not improve or add to the design.
- If no reference image: design from scratch with high craft (see guardrails below).
- Screenshot your output, compare against reference, fix mismatches, re-screenshot. Do at least 2 comparison rounds. Stop only when no visible differences remain or user says so.

## Brand Assets

- Always check the `brand_assets/` folder before designing.
- Logo: `brand_assets/ordin-logo.png` (hexagonal dots + texto "ORDIN")
- Paleta: tons de verde escuro — ver `src/theme.ts` para valores exatos.

## Anti-Generic Guardrails

- **Colors:** Nunca usar paleta default do Tailwind. Usar tokens de `src/theme.ts`.
- **Shadows:** Never use flat `shadow-md`. Use layered, color-tinted shadows with low opacity.
- **Typography:** Never use the same font for headings and body. Pair a display/serif with a clean sans. Apply tight tracking (`-0.03em`) on large headings, generous line-height (`1.7`) on body.
- **Animations:** Only animate `transform` and `opacity`. Never `transition-all`.
- **Interactive states:** Every clickable element needs hover, focus-visible, and active states. No exceptions.
- **Spacing:** Usar tokens de `src/theme.ts` — não inventar valores.

## Theme Support

- Todo componente novo deve suportar os temas dark e light por padrão.
- Nunca importar `colors` diretamente de `src/theme.ts` dentro de componentes — sempre usar `const { colors } = useTheme()` de `src/context/ThemeContext.tsx`.
- Se o componente precisar de `isDark` para variações visuais (ex.: gradientes diferentes por tema), usar `const { colors, isDark } = useTheme()`.
- Quando nenhuma instrução de estilo for fornecida, aplicar as cores via `useTheme()` automaticamente — nunca hardcodar valores hexadecimais nem usar paletas externas.

## Mobile-First

**Este aplicativo é mobile-first.** Todo design, layout e componente novo deve ser concebido primeiro para telas pequenas (≥ 375 px) e escalado progressivamente para tablet e desktop. Violar esse princípio é inaceitável.

### Breakpoints oficiais

| Token | Largura | Descrição |
|-------|---------|-----------|
| `isMobile` | `< 768 px` | Smartphones — layout de prioridade máxima |
| `isTablet` | `768–1023 px` | Tablets — layout intermediário |
| _(desktop)_ | `≥ 1024 px` | Desktops — layout completo |

### Como aplicar breakpoints

- **Sempre use o hook `useBreakpoint()`** de `src/hooks/useBreakpoint.ts` para obter `isMobile` e `isTablet`.
- Nunca usar `window.innerWidth` diretamente ou condicionais manuais de `matchMedia` — use o hook.
- Estilos inline: calcule valores com base nas flags do hook:
  ```tsx
  const { isMobile } = useBreakpoint()
  padding: isMobile ? '16px' : '30px'
  ```

### Regras de layout mobile

- **Sidebars laterais** (`Sidebar`, `CategoryPanel`) **não aparecem em mobile** — a navegação migra para a `BottomNav` fixa no rodapé.
- **Grids multi-coluna** colapsam para 1 coluna em mobile.
- **Tabelas** (`TransactionTable`) viram listas de cards em mobile — não usar scroll horizontal em telas pequenas.
- **Painéis laterais** (ex.: `CategoryPanel`) viram bottom sheets (`position: fixed`, deslizam de baixo) em mobile.
- **Padding de páginas**: `16px` em mobile, `24px` em tablet, `30px` em desktop.
- **Tipografia de valores**: `font-size` de cards stat reduz de `36px` para `28px` em mobile.
- Todo elemento clicável deve ter `min-height: 44px` (alvo de toque mínimo recomendado pela Apple HIG/WCAG).

### Componentes de navegação mobile

- `BottomNav` (`src/components/shared/BottomNav.tsx`): barra fixa no rodapé, height `60px`, `z-index: 50`. Visível apenas em mobile.
- Quando `BottomNav` estiver visível, o `<main>` deve ter `paddingBottom: '76px'` para não sobrepor conteúdo.

### Checklist ao criar/editar qualquer componente

1. Comece pelo layout mobile (375 px).
2. Adapte para tablet (768 px).
3. Expanda para desktop (1024 px+).
4. Teste alvos de toque (botões ≥ 44 px de altura).
5. Teste scroll vertical — nunca depender de scroll horizontal em mobile.

---

## Hard Rules

- Do not add sections, features, or content not in the reference
- Do not "improve" a reference design — match it unless specified
- Do not stop after one screenshot pass
- Do not use `transition-all`
- Do not use default Tailwind blue/indigo as primary color
- In dashboard layouts, cards that share the same row must keep the same visual height; avoid any row-level misalignment between cards such as the bar chart and donut card.
- Standardize card title typography across comparable dashboard cards; chart and summary card titles should not drift in size or hierarchy unless explicitly requested.
- **Mobile-first always:** never design a layout for desktop first and add a mobile fallback — start from the smallest screen.
