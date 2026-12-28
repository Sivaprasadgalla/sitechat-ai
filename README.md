# SiteChat AI

A chatbot for WordPress sites. It answers visitors from the site's own content, and you manage every client from one admin panel.

| Part | Folder | What it does |
| --- | --- | --- |
| Platform | `platform/` | Next.js public site, client portal, admin panel and API. Holds the Gemini key, licences, limits and usage |
| Plugin | `wordpress-plugin/sitechat-ai/` | Reads the site, searches it, shows the chat window |

**How a question travels:** chat window → client's WordPress (visitor limits) → platform (licence, monthly limit) → Gemini turns it into search words → WordPress searches its own index and adds live price and stock → platform → Gemini writes the answer from those sections only → WordPress checks the links → visitor.

The Gemini key never leaves the platform. The platform stores counts, never questions or answers.

## Run it locally

```bash
cd platform && pnpm install && pnpm dev
```

```bash
scripts/local-wordpress.sh start
```

- Public site: http://localhost:3100. People register there and use the client portal at `/portal`.
- Admin panel: http://localhost:3100/admin. The login is `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `platform/.env.local`.
- Test site: http://localhost:8088. The WordPress login is in `.local-wp/login.env`.

`.local-wp/` works only on the machine and folder it was made in. Elsewhere, use any WordPress 6.5+ site and upload `dist/sitechat-ai.zip`.

On a new machine, copy `platform/.env.example` to `platform/.env.local`, fill it in with `LOCAL_DATABASE=true`, then run `pnpm admin:create` while the app is stopped.

## Tests

| Command | Covers |
| --- | --- |
| `cd platform && pnpm test` | Licences, limits under parallel load, encryption, Gemini fallback |
| `cd platform && pnpm typecheck` | Types |
| `scripts/local-wordpress.sh test` | Indexing, privacy, ACF, search, chat endpoint, visitor limits |

## Go live

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).
