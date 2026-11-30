<img src="/src/lib/assets/icon.png" height=72>

# Gift Exchange

![GitHub package.json version](https://img.shields.io/github/package-json/v/khui0/gift-exchange?color=%230c4a6e)
![GitHub code size in bytes](https://img.shields.io/github/languages/code-size/khui0/gift-exchange?color=%230c4a6e)
![Website](https://img.shields.io/website?url=https%3A%2F%2Fgifts.kennyhui.dev%2F&color=%230c4a6e)

### Try it here: [gifts.kennyhui.dev](https://gifts.kennyhui.dev/)

Platform for organizing Secret Santa and other gift exchange events. Users can set private messages, as well as post to the entire group. Group owners can configure restrictions to prevent certain users from being matched with others.

## Development

### Setup

Install dependencies using `npm`

```bash
npm ci
```

Copy `.env.example` into `.env`. These variables are required for the app to start.

```
DATABASE_URL="postgres://root:mysecretpassword@localhost:5432/local"
APP_URL="http://localhost:5173"
BETTER_AUTH_URL="http://localhost:5173"
# Generate a secret with: openssl rand -base64 32
BETTER_AUTH_SECRET=""
SMTP_HOST=""
SMTP_FROM=""
SMTP_USER=""
SMTP_PASSWORD=""
```

Start the development PostgreSQL database using

```bash
npm run db:start
```

Start the development server. This project uses [vite-plugin-mkcert](https://github.com/liuweiGL/vite-plugin-mkcert) to generate a localhost SSL certificate. The development server is accessed at `https://localhost:5173`.

```bash
npm run dev
```

Run tests using

```bash
npm run test
```

### Updating the database schema

Schema is stored in [schema.ts](/src/lib/server/db/schema.ts).

Generate a migration file using

```bash
npm run db:generate
```

and migrate your database using

```bash
npm run db:migrate
```

### Building

Build the project to `.vercel`. The currently configured adapter is `adapter-vercel`, switch this in `vite.config.ts` to target a different platform.

```bash
npm run build
```

Start a preview server using

```bash
npm run preview
```

Check for SvelteKit errors

```bash
npm run check
```

Check for linting issues

```bash
npm run lint
```

Format the project using Prettier

```bash
npm run format
```
