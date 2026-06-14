# emanuele-dri-site

Personal website **and** machine-queryable knowledge graph for Emanuele Dri, generated
from a private career knowledge base (KB). Built with [Astro](https://astro.build),
deployed as a static site to GitHub Pages.

Inspired by the human + AI dual-access model of [aleberti.com](https://aleberti.com).

## How it works

```
  ../wiki  (PRIVATE KB, never committed)
     │
     │  scripts/generate.mjs   ← reads KB, SCRUBS sensitive data, projects a public graph
     ▼
  src/generated/site-data.json     committed  ─┐
  public/llms.txt                  committed   │  the only things published
  public/llms-full.txt             committed   │
  public/api/graph.json            committed  ─┘
     │
     │  astro build
     ▼
  dist/  →  GitHub Pages
```

### Privacy model — read before publishing
- The **private KB (`../wiki`, `../raw`) is never part of this repo** and is never pushed.
- `scripts/generate.mjs` runs **locally** and applies a scrub layer that removes:
  monetary amounts & fees, contract/registration/confirmation IDs, internal emails,
  student grades, and internal provenance notes; it also **genericizes the insurance
  client** ("a major Italian insurer") unless `CONFIG.nameRealeMutua` is set to `true`.
- Only the **scrubbed** `src/generated/`, `public/llms*.txt`, and `public/api/graph.json`
  are committed, so CI can build without ever seeing the KB.
- After running `npm run gen`, **review the console scrub report** and the generated
  files before committing.

## Commands

| Command          | Action                                                         |
| ---------------- | -------------------------------------------------------------- |
| `npm install`    | install dependencies                                           |
| `npm run gen`    | regenerate the scrubbed dataset from the KB (local only)       |
| `npm run dev`    | start the dev server (uses the committed dataset)              |
| `npm run rebuild`| `gen` + `build`                                                |
| `npm run build`  | build the static site to `dist/` (used by CI)                  |
| `npm run preview`| preview the production build                                   |

Typical local flow: `npm run gen` → review report → `npm run dev` → commit → push.

## Deploying to GitHub Pages

1. Create a **public** GitHub repo and push this `site/` directory to it (`main`).
2. In the repo: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. The workflow in `.github/workflows/deploy.yml` builds and deploys on every push to `main`.
   - **Project site** (`<owner>.github.io/<repo>/`): works out of the box.
   - **User site** (`<owner>.github.io`) or **custom domain**: set repo **Variables**
     `SITE=https://your-domain` and `BASE=/`.

## Editing content
- The bio, title, tagline and social links live in `PROFILE` at the top of
  `scripts/generate.mjs`. Edit there, then `npm run gen`.
- Everything else (publications, projects, skills, partners, achievements, graph)
  is derived from the KB. To change it, edit the KB and re-run `npm run gen`.
