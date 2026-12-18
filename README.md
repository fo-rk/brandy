# Brandy

Brandy is a small social canvas studio. Pick a format and palette, add text and images, then export a PNG. It runs on Cloudflare Workers, keeps images, templates and studio settings in Cloudflare R2, and has a setup page for the studio's brand, grid, formats, palettes and type.

Use this repo as the starting point for a client. Clone it, deploy it to your own Cloudflare account, then set it up for the client at `/edit` and `/config`.

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/fo-rk/brandy)

The button needs a **GitHub or GitLab account connected to Cloudflare**. Cloudflare copies this repo into that account and builds it there with Workers Builds. If you do not want to connect another account, skip the button and use the agent/CLI route below — it only needs a Cloudflare account.

## Deploy it

You need:

- A Cloudflare account
- Node.js 20.19+ or 22.12+ (built on Node 24)
- A terminal, and either a logged-in `cf` CLI or an agent that can run one
- For the Deploy to Cloudflare button only: a GitHub or GitLab account connected to Cloudflare

There are two ways to deploy. Both create a Worker and an R2 bucket in your Cloudflare account. You do not need to create the bucket yourself.

### Option 1: Ask an agent (or use the cf CLI)

This deploys straight from your computer to Cloudflare. It does not need a GitHub or GitLab account; `git clone` works on this public repo without signing in.

Paste this to your agent:

```text
Clone https://github.com/fo-rk/brandy into a new folder for this client and deploy it to my Cloudflare account with cf.

1. Check `node --version` is 20.19+ or 22.12+. Run `npm install` and `npm run build`.
2. Check `cf auth login` has been run (or `CLOUDFLARE_API_TOKEN` is set) and run `cf whoami`. If I have more than one Cloudflare account, ask me which one to use.
3. Change `worker.name` in `cloudflare.config.ts` from `brandy` to `brandy-<client>` so it does not clash with other clients.
4. Run `npx cf deploy --dry-run` to check the build.
5. Run `npm run deploy` and give me the `*.workers.dev` URL it prints. Open it to check it loads.
```

Prefer doing it yourself in the terminal? Same steps:

```bash
git clone https://github.com/fo-rk/brandy.git brandy-client
cd brandy-client
npm install
npm run build

cf auth login          # first time only
npx cf deploy --dry-run
npm run deploy         # this runs: cf deploy
```

`cf deploy` uploads the Worker and the static app, and creates the R2 bucket for the image library and studio data in the account you are logged in to.

### Option 2: Click the Deploy to Cloudflare button

Click **Deploy to Cloudflare** at the top of this page. Sign in to Cloudflare, connect GitHub or GitLab if you have not already, choose the account Cloudflare should copy the repo into, give the Worker a name, and deploy.

Cloudflare builds and deploys it with `npx cf build` and `npx cf deploy --prebuilt`. When it finishes, it gives you a `*.workers.dev` link. The button only works while this repo is public, and it does need that GitHub or GitLab connection because Workers Builds deploys from a git repo.

### Using one Cloudflare account for several clients

Each deployment needs its own Worker name. Open `cloudflare.config.ts` and change:

```ts
name: 'brandy',
```

to something like:

```ts
name: 'brandy-acme',
```

The Worker name becomes part of the URL, usually `brandy-acme.<your-subdomain>.workers.dev`. If you want a custom domain, add it to the Worker in the Cloudflare dashboard after the first deploy.

If you use several Cloudflare accounts, select the right one with `cf auth login` or set `CLOUDFLARE_ACCOUNT_ID` for that deploy. This repo does not have an account ID or a bucket name hard-coded, so it works in whichever account you choose.

## Set it up for the client

Once the site is live, the designer sets it up in the browser:

- **`/edit` — Studio setup.** Change the studio name and upload an icon. Set the snapping grid, which social formats editors can use, and add custom sizes. Edit the palettes and the default canvas background. For Title, Subtitle and Label, choose a Fontsource font, allowed weights, default weight, size range and leading range.
- **`/config` — Color rules.** For each background color, tick which text colors editors are allowed to use. The tiles show the real background and text colors together.
- **`/` — Editor.** Upload images, place and resize them on the canvas, add text, choose a background color, and export a PNG at 1× to 4×.
- **Templates.** Save a project as a template from the top bar or the export dialog. Templates show up in the template picker for the next person who opens the editor.

Settings and content live in R2 and are shared by everyone who can open the site. There is no login. That is handy for one studio team, but it means anyone with the URL can edit the image library, templates and studio settings. If a client needs it private, put Cloudflare Access in front of the Worker.

## What's in the editor

- Social formats, including Instagram Post, Portrait and Story, X, LinkedIn, YouTube, Pinterest and Facebook Cover
- A snapping grid that can be resized in Studio setup (3–24 columns and rows)
- Six-color palettes with a separate choice of canvas background color, and color choices for text that follow the rules in `/config`
- Three text styles: Title, Subtitle and Label, with per-style Fontsource font, allowed weights, size range, leading range and default leading
- Fontsource font picker with live previews that load as you scroll
- Image library stored in R2: upload by button or drop files on the canvas, then move, scale from corner handles, rotate, crop and round corners up to a circle
- Templates with live previews, undo and redo, light and dark interface
- PNG export at 1×, 2×, 3× or 4×, without the editor grid or handles
- Keyboard shortcuts: `⌘/Ctrl + E` export, `⌘/Ctrl + Z` undo, `⇧⌘/Ctrl + Z` redo, `⌘/Ctrl + D` duplicate, arrow keys nudge, `Delete` / `Backspace` delete, `Esc` deselect or close

## Run it locally

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # type-check the app and Worker, then build
npm run preview    # preview the built Worker locally
```

`npm run dev` runs the app and the Worker together and simulates R2 on disk, so `/api/*` works locally. Uploaded assets, templates and studio settings you create locally stay in `.cloudflare/` and are not deployed.

Fontsource families that are not bundled are loaded from jsDelivr, so the font picker and non-default fonts need internet access.

## What gets stored where

- **Images** go in the R2 bucket under `assets/`.
- **Studio settings** go in `config/studio.json` in the bucket. If there is no saved config yet, the app uses the defaults in `src/data/studio.ts`.
- **Templates** go in `templates/<id>.json` in the bucket.
- **The current project and interface theme** stay in the browser's `localStorage`. They are not shared between devices.
- **The Worker name and R2 binding** are in `cloudflare.config.ts`. The R2 binding has no hard-coded bucket name, so `cf deploy` creates one in the target account.

No API keys, passwords, account IDs or other secrets are needed in the repo or in environment variables. `cf` uses the logged-in session on your machine, or `CLOUDFLARE_API_TOKEN` if you set it yourself. Do not commit `.env`, `.dev.vars` or token files.

## Project map

```text
brandy/
├─ cloudflare.config.ts      Worker name, R2 binding, static app routing
├─ vite.config.ts            React + Cloudflare Vite plugin
├─ index.html                Theme bootstrap and favicon link
├─ public/                   Favicon and cache headers
├─ worker/
│  ├─ index.ts               API for assets, studio config and templates (R2)
│  └─ tsconfig.json          Worker TypeScript config
└─ src/
   ├─ App.tsx                Routing, editor state, shortcuts, config lifecycle
   ├─ types.ts               Document, asset, studio config and typography types
   ├─ data/
   │  ├─ formats.ts          Default social formats
   │  ├─ palettes.ts         Default palettes
   │  ├─ fonts.ts            Bundled fonts and Fontsource loader
   │  └─ studio.ts           Studio defaults, validation and color rules
   ├─ lib/
   │  ├─ assets.ts           R2 asset client and image cache
   │  ├─ templates.ts        R2 template client
   │  ├─ studioApi.ts        Studio config read/write
   │  ├─ layout.ts           Text wrapping, image boxes, hit testing
   │  ├─ render.ts           Canvas artwork, overlays and export paint
   │  ├─ export.ts           Off-screen PNG export
   │  ├─ model.ts            Project defaults, migration and helpers
   │  ├─ useHistory.ts       Undo/redo
   │  └─ color.ts            Color helpers
   ├─ components/            Sidebar, canvas, dialogs, designer pages, font picker
   └─ styles.css             Light/dark tokens and layout
```

Built with Vite, React 19, TypeScript, the Canvas 2D API, Fontsource, [`cf`](https://developers.cloudflare.com/cf/) and Cloudflare Workers + R2.

## API (useful for agents and checks)

| Method and path | What it does |
| --- | --- |
| `GET /api/health` | Returns `{ ok: true }` when the Worker is up. |
| `GET /api/assets` | Lists images in the R2 library. |
| `POST /api/assets` | Uploads an image (`multipart/form-data` with `file`, optional `width` / `height`). |
| `GET /api/assets/:id` | Serves an uploaded image. |
| `DELETE /api/assets/:id` | Deletes an uploaded image. |
| `GET /api/config` | Returns `{ config }` — the saved studio settings, or `null` before the first save. |
| `PUT /api/config` | Saves studio settings (JSON, up to 900 KB). |
| `DELETE /api/config` | Removes saved studio settings so defaults are used again. |
| `GET /api/templates` | Lists saved templates, newest first. |
| `POST /api/templates` | Saves a template (`{ name, doc }`, up to 400 KB). |
| `DELETE /api/templates/:id` | Deletes a template. |

## If something goes wrong

- **`cf` is not logged in:** run `cf auth login`, or set `CLOUDFLARE_API_TOKEN`.
- **Wrong Cloudflare account:** run `cf whoami`; log in to the right account or set `CLOUDFLARE_ACCOUNT_ID` for the deploy.
- **Worker name already taken in your account:** change `worker.name` in `cloudflare.config.ts` to another name and deploy again.
- **Deploy button asks for GitHub or GitLab:** that is how the button works — it copies the repo into a git account and builds it with Workers Builds. Use the agent/CLI route if you only have a Cloudflare account.
- **Deploy button says the repo is not accessible:** the repo needs to be public for the button to work.
- **A custom font does not show in a preview:** it streams from the Fontsource CDN; check the browser can reach `cdn.jsdelivr.net`.
- **Uploads fail in local development:** make sure you opened the app through `npm run dev` (not a static file server), so the Worker and local R2 simulation are running.

## Older saved projects

Projects saved in the browser by the earlier Framely name are read once under the old local storage keys and continue to work. Old backdrop settings are ignored (the canvas background is a flat palette color), old shape layers are dropped, and old images are kept. Text layers without the newer leading and size settings are filled in from the current studio config. Templates saved with older data are cleaned up the same way when picked.
