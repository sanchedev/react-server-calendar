# React Server Calendar

A full-year calendar (12 months, `/` and `/:year`) built with **streaming SSR** and **selective hydration** in plain React 19 — no Next.js, no Remix, no framework at all.

It is a small demo of how a modern React architecture can be assembled by hand: the server renders the whole page as a stream of HTML, and only the interactive parts (the *islands*) are hydrated on the client, with their props validated by a Zod schema before they ever reach React.

**Live demo:** https://react-server-calendar.vercel.app/

## Features

- **Streaming server-side rendering** with `renderToPipeableStream` — HTML starts flowing to the browser before rendering finishes.
- **Islands architecture** — only interactive components are hydrated; the rest of the page stays static HTML.
- **Typed, validated island props** — props are serialized into `data-props` on the server and validated with **Zod** on the client before hydration.
- **Component registry** — a single source of truth that maps each island name to its component and Zod schema, shared by the server (to render it) and the client (to hydrate it).
- **i18n out of the box** — month and weekday names are localized from the `Accept-Language` header using `Intl.DateTimeFormat`.
- **Year-based routing** — `GET /{:year}` renders any year; invalid years return a 404.
- **Scroll-synced navigation** — the sticky nav tracks which month is in view while you scroll, and the prev/next arrows smooth-scroll between months (crossing year boundaries when needed).
- **Two simple esbuild bundles** — one ESM bundle for the browser, one CJS bundle for the server.

## Tech stack

| Tool | Purpose |
| --- | --- |
| [React 19](https://react.dev/) + `react-dom/server` | UI and streaming SSR |
| [Express 5](https://expressjs.com/) | HTTP server and routing |
| [esbuild](https://esbuild.github.io/) | Bundling (client + server) |
| [Zod 4](https://zod.dev/) | Island props validation |
| [pnpm](https://pnpm.io/) | Package management |

## Project structure

```
.
├── index.js                # Express entry point (exports the app for Vercel)
├── build.js                # esbuild config: client + server bundles, plus the CJS wrapper for /script.js
├── public/
│   ├── style.css           # Styles, served statically
│   └── favicon.svg
└── src/
    ├── client/
    │   └── script.tsx      # Client bootstrap: hydrates islands, marks "today"
    ├── server/
    │   └── server.tsx      # Express router: streaming SSR + locale detection
    └── ui/
        ├── app.tsx         # Root <html> document
        ├── client.tsx      # <Client>: wraps an island with data-island/data-props
        ├── registry.ts     # Island registry (dynamic imports + Zod schemas)
        └── calendar/
            ├── calendar.tsx     # Page composition: nav + 12 months
            ├── calendar-nav.tsx # Island: sticky nav, scroll sync, month/year links
            ├── month.tsx        # One month grid (35 cells)
            ├── day.tsx          # Single day cell
            └── icons/           # Chevron icons
```

## How it works

### 1. Server renders everything

`src/server/server.tsx` handles `GET /{:year}`, picks the locale from the `Accept-Language` header, and renders the app with `renderToPipeableStream`:

```tsx
const { pipe } = renderToPipeableStream(<App lang={lang} year={year} />, {
  bootstrapScripts: ['/script.js'],
  onShellReady() {
    res.setHeader('Content-Type', 'text/html; utf-8')
    pipe(res)
  },
})
```

### 2. Islands are marked in the HTML

Interactive components are wrapped by `<Client>`, which serializes their props into attributes:

```tsx
<div data-island="CalendarNav" data-props='{"months":[...],"weekdays":[...],"year":2026}'>
  <!-- server-rendered nav -->
</div>
```

The same component is also rendered on the server, so the HTML is complete and useful before any JavaScript runs.

### 3. The client hydrates only the islands

`src/client/script.tsx` runs on the browser, finds every `[data-island]` element, resolves the matching component from the registry, **validates the serialized props with its Zod schema**, and hydrates it:

```ts
document.querySelectorAll('[data-island]').forEach(async (el) => {
  const name = el.getAttribute('data-island') as keyof typeof registry
  const module = await registry[name]()            // resolves the island component

  const { data: props } = module.schema.safeParse( // Zod validation
    JSON.parse(el.getAttribute('data-props')!),
  )
  if (props == null) return

  hydrateRoot(el, <module.Component {...props} />)
})
```

If the props don't match the schema, the island simply stays as static HTML instead of hydrating with bad data.

### 4. The registry ties it together

Each island exports a `schema` (Zod) and a `default` component, and registers a lazy loader:

```ts
export const registry = {
  CalendarNav: async () => registerComp(await import('./calendar/calendar-nav')),
}
```

The dynamic `import()` is what esbuild uses to resolve the module at build time; it gets inlined into the same `public/script.js` bundle (no `splitting` is enabled), so the registry ends up being the glue that pairs each island's markup with its component + schema on both sides of the wire.

### Flow

```
Browser request  ──►  Express router (/:year)
                          │
                          ▼
                 renderToPipeableStream(<App />)   ←── locale from Accept-Language
                          │
                          ▼
                 HTML stream  (static markup + data-island / data-props)
                          │
                          ▼
                 script.js hydrates [data-island] elements
                          │
                          ├── registry resolves the component
                          ├── Zod validates the props
                          └── hydrateRoot() → interactive nav
```

## Getting started

**Requirements:** [Node.js](https://nodejs.org/) and [pnpm](https://pnpm.io/).

```bash
pnpm install   # install dependencies
pnpm build     # bundle client (public/script.js) and server (dist/server.js)
pnpm start     # run the Express app
```

> **Note on local development:** `index.js` exports the Express app instead of calling `app.listen()`, so out of the box `pnpm start` / `pnpm dev` load the app but never open a port (the process exits without serving anything). To serve locally, uncomment the `app.listen(3000, ...)` block in `index.js` (or mount the exported app behind a small local server), run `pnpm build`, then `pnpm start`, and open http://localhost:3000.

## Scripts

| Script | Description |
| --- | --- |
| `pnpm build` | Bundles `src/client/script.tsx` → `public/script.js` (ESM, browser) and `src/server/server.tsx` → `dist/server.js` (CJS, Node) with esbuild, then wraps the client bundle in `dist/script-content.js` so the function can serve `/script.js`. |
| `pnpm start` | Runs `index.js` (requires a previous `pnpm build`). |
| `pnpm dev` | Runs `index.js` with Node's `--watch` for automatic restarts. |

## Deployment

The app is deployed on **Vercel**: https://react-server-calendar.vercel.app/

`index.js` exports the Express app (`module.exports = app`) instead of listening on a port, which is what Vercel's Node.js adapter expects. Static assets in `public/` are served by `express.static`, and all other requests fall through to the SSR router.

> **Note on `/script.js`:** `public/script.js` is generated at build time and gitignored, so it never reaches Vercel's *Static Files* (only committed files do). Instead, `build.js` wraps the client bundle in `dist/script-content.js` (a CJS module exporting the code as a string), and `index.js` serves it at `GET /script.js` from inside the function. The `require('./dist/script-content.js')` call is picked up by Vercel's file tracer — the same mechanism that ships `dist/server.js` — so the bundle always travels with the function.

To deploy your own copy:

1. Push the repo to GitHub and import it into Vercel as a **Node.js** project (there is no `vercel.json`; the settings live in the Vercel dashboard).
2. Set the build command to `pnpm build` so `public/script.js` and `dist/server.js` are generated before the function runs, and make sure `index.js` is the entry point.
3. Deploy — every route (`/`, `/2025`, `/2027`, …) is rendered server-side.

## Ideas for contributions

- Render events / holidays on day cells (server-side data + another island for interaction).
- Keyboard navigation and ARIA improvements for the nav.
- Cache rendered years per locale on the server.
- Prefetch the next year's HTML when the nav crosses a year boundary.

## License

[ISC](https://opensource.org/licenses/ISC)
