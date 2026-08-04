# SimpleCRM

A small CRM app: leads, opportunities, pipeline stages, custom fields.

## Requirements

- Node.js 20+
- npm 10+

## Install

```sh
npm install
```

## Run

```sh
npm run dev
```

That single command starts both processes:

- **API server** on http://localhost:3000 (Express + TypeORM + SQLite, via `nodemon` + `ts-node`)
- **Web client** on http://localhost:5173 (React + Vite, proxies `/api/*` to the server)

Open http://localhost:5173 in your browser.

## Other scripts

| From the repo root | What it does |
| --- | --- |
| `npm run build` | Builds both packages |
| `npm run typecheck` | Type-checks both packages |
| `npm run lint` | Lints the client |

## Layout

```
code/
  client/   React + Vite frontend
  server/   Express + TypeORM API
  shared/   zod schemas + types shared by client and server
```

`code/shared` is compiled (CJS for the server, ESM for the client) before either
package runs — `npm install` and `npm run dev` both do it for you.
