<img src="https://github.com/user-attachments/assets/02bc3f2b-4605-4b3d-8f2a-eca9592a1914" height=128>

# Gift Exchange

![GitHub package.json version](https://img.shields.io/github/package-json/v/khui0/gift-exchange?color=%230c4a6e)
![GitHub code size in bytes](https://img.shields.io/github/languages/code-size/khui0/gift-exchange?color=%230c4a6e)
![Website](https://img.shields.io/website?url=https%3A%2F%2Fswap.kennyhui.dev%2F&color=%230c4a6e)

### Try it here: [swap.kennyhui.dev](https://swap.kennyhui.dev/)

General purpose gift exchange matcher

## Development

Requires Node.js 22.17 or newer. This project uses SvelteKit 3, Svelte 5, Vite 8, and TypeScript 6.
Configuration lives in `vite.config.ts`; `#lib/*` imports are declared in `package.json`.
See the [SvelteKit 3 migration guide](https://svelte.dev/docs/kit/migrating-to-sveltekit-3).

Copy `.env.example` to `.env` and fill in the authentication secret and SMTP settings.
`APP_URL` is included at build time. Set it to the public URL for production builds.

Install dependencies

```bash
npm ci
```

Run dev server

```bash
npm run dev
```

## Building

The Vercel adapter writes deployment files to `.vercel/output`.

```bash
npm run build
```

Check types, formatting, lint rules, and dependency advisories:

```bash
npm run check
npm run lint
npm audit
```

The scoped `@esbuild-kit/core-utils` override in `package.json` updates the vulnerable esbuild
dependency still shipped by Drizzle Kit. Remove it when Drizzle Kit drops the legacy loader or
updates that dependency.
