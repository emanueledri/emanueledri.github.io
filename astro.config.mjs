// @ts-check
import { defineConfig } from 'astro/config';

// For GitHub Pages:
//  - User/org site (emanuele-dri.github.io) or a custom domain  -> SITE='https://your-domain', BASE='/'
//  - Project site (github.io/<repo>)                            -> SITE='https://<user>.github.io', BASE='/<repo>/'
// Override at build time with env vars, e.g.  SITE=... BASE=/site/ npm run build
const SITE = process.env.SITE ?? 'https://emanueledri.github.io';
const BASE = process.env.BASE ?? '/';

export default defineConfig({
  site: SITE,
  base: BASE,
  trailingSlash: 'ignore',
  build: { format: 'directory' },
});
