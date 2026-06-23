#!/usr/bin/env node
/**
 * KB -> public site dataset generator.
 *
 * Reads the PRIVATE career KB (../wiki) and emits a SCRUBBED, public-safe dataset:
 *   - src/generated/site-data.json   (consumed by Astro at build time)
 *   - public/llms.txt                 (short machine-readable profile)
 *   - public/llms-full.txt            (full machine-readable dump of public content)
 *   - public/api/graph.json           (knowledge-graph nodes + edges)
 *
 * The raw KB is NEVER copied into this repo. Only the scrubbed output above is
 * committed, so CI can build the site without access to the KB.
 *
 * Run locally before committing:  npm run gen
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import matter from 'gray-matter';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SITE_ROOT = path.resolve(__dirname, '..');
const KB_DIR = path.resolve(SITE_ROOT, '..', 'wiki');

/* ----------------------------- configuration ----------------------------- */

const CONFIG = {
  // Reale Mutua is a live, contractual IBM-Consulting engagement. Named per user's
  // explicit confirmation. (Amounts/contract terms are still scrubbed below.)
  nameRealeMutua: true,
  // The public contact email (already printed on published papers).
  contactEmail: 'emanuele.dri@linksfoundation.com',
};

// Hand-curated, public-safe profile (single source of truth for site + llms.txt).
const PROFILE = {
  name: 'Emanuele Dri',
  title: 'Quantum Computing Researcher',
  affiliation: 'Fondazione LINKS · Torino, Italy',
  role: 'Senior Researcher',
  tagline: 'Turning industrial problems into running quantum prototypes, end-to-end.',
  bio: [
    "I am a quantum-computing researcher working at the intersection of quantum algorithms and real industrial problems, most of all in finance. Since November 2024 I have been a Senior Researcher at Fondazione LINKS in Turin; I hold a PhD in Computer and Control Engineering from Politecnico di Torino, awarded cum laude (research completed November 2024, thesis defended September 2025), where I also earned a PhD Quality Award.",
    "My work follows one thread across three tracks: engaging with industrial partners to scope problems, contributing to the quantum-algorithms literature, and operating real hardware. On the research side I have worked on quantum credit-risk analysis, derivative pricing, quantum PCA, quantum reservoir computing, and quantum-circuit reliability. On the infrastructure side I help operate Lagrange, an IQM Spark and Italy's first publicly accessible quantum computer, and study hybrid quantum-HPC integration.",
    "Alongside research I teach quantum computing at Politecnico di Torino, deliver corporate training, supervise MSc theses, and speak about quantum computing in finance to technical and non-technical audiences alike.",
  ],
  // Fill these in — left blank rather than guessed. Edit in scripts/generate.mjs.
  links: {
    email: CONFIG.contactEmail,
    scholar: 'https://scholar.google.com/citations?user=4Xb0ikoAAAAJ&hl=en',
    orcid: 'https://orcid.org/0000-0002-5144-1514',
    linkedin: 'https://www.linkedin.com/in/emanuele-dri/',
    github: 'https://github.com/usesnames',
    arxiv: '', // fill in after verifying
  },
};

/* ------------------------------- scrubbing -------------------------------- */

// Slugs (filename without .md) of source/evidence nodes are excluded wholesale;
// `source` category is already excluded, this is for belt-and-suspenders.
const EXCLUDE_SLUGS = new Set([]);

// Universal redactions applied to ALL published text and titles.
const REDACTIONS = [
  // monetary amounts: €30k, € 1,000, CHF 15,000, $850, EUR 10000, 110/110 handled below
  { re: /(?:€|EUR|CHF|\$|USD|£)\s?\d[\d.,]*\s?(?:k|K|thousand|million|m)?/g, to: '[redacted]' },
  { re: /\d[\d.,]*\s?(?:€|EUR|CHF|USD|\$)\b/g, to: '[redacted]' },
  // per-period rates
  { re: /\s?(?:\/|per\s)(?:month|hour|h|week|year|anno|mese|ora)\b/gi, to: '' },
  // student grades like 110/110, 106/110, 105/110
  { re: /\b\d{2,3}\/110\b/g, to: '' },
  // company registration / certificate / confirmation identifiers
  { re: /\bCHE-?\d[\d.\-]*/g, to: '' },
  { re: /\b(?:cert(?:ificate)?\.?\s?(?:no\.?|number)|confirmation)\s*[:#]?\s*[A-Z0-9]{5,}/gi, to: '' },
  { re: /\b[0-9A-F]{8}(?:[0-9A-F]{2,})?\b(?=\s*\))/g, to: '' }, // bare hex codes in parens context
  // internal/non-public emails (keep the public LINKS contact only)
  { re: /\b[\w.+-]+@(?:scenario-x\.ai|studenti\.polito\.it|polito\.it)\b/g, to: '' },
  // internal provenance notes from the private KB
  { re: /\s*\(confirmed directly\)/gi, to: '' },
  { re: /confirmed directly/gi, to: 'confirmed' },
];

// Genericize the insurance client unless explicitly allowed.
if (!CONFIG.nameRealeMutua) {
  REDACTIONS.push(
    { re: /Reale Mutua/g, to: 'a major Italian insurer' },
    { re: /\band its partner ALEF\b/gi, to: '' },
    { re: /\(\+\s?partner ALEF\)/gi, to: '' },
    { re: /\bALEF\b/g, to: '' },
  );
}

const HELD_BACK = []; // human-readable report of what we removed/changed

function scrub(text) {
  if (!text) return text;
  let out = text;
  for (const { re, to } of REDACTIONS) {
    if (re.test(out)) {
      out = out.replace(re, to);
    }
  }
  // no em dashes anywhere on the site (user preference): turn them into commas
  out = out.replace(/\s*—\s*/g, ', ');
  // tidy doubled spaces / dangling punctuation left by removals
  out = out.replace(/[ \t]{2,}/g, ' ').replace(/\(\s*\)/g, '').replace(/\s+([.,;:])/g, '$1').replace(/,\s*,/g, ',');
  return out;
}

/* --------------------------- markdown utilities --------------------------- */

const WIKILINK = /\[\[([^\]]+)\]\]/g;

function parseLinks(body) {
  const links = new Set();
  let m;
  while ((m = WIKILINK.exec(body)) !== null) {
    const target = m[1].split('|')[0].trim();
    links.add(target);
  }
  return [...links];
}

// strip markdown to readable plain text (keep wikilink display text)
function toPlain(md) {
  return md
    .replace(WIKILINK, (_, inner) => inner.split('|').pop().trim())
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1') // links -> text
    .replace(/[*_`>#]/g, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\r/g, '')
    .trim();
}

// first prose paragraph from a preferred section, else first non-meta paragraph
function summaryOf(body) {
  const sections = body.split(/\n(?=## )/);
  const prefer = ['## Impact', '## Executive Summary', '## Context', '## What Was Built', '## What It Involved', '## Scope'];
  const pick = (block) => {
    const paras = block.replace(/^##.*\n/, '').split(/\n\s*\n/);
    for (const p of paras) {
      const t = p.trim();
      if (!t || t.startsWith('**') || t.startsWith('-') || t.startsWith('>') || t.startsWith('|') || t.startsWith('#')) continue;
      return toPlain(t).replace(/\s+/g, ' ').trim();
    }
    return '';
  };
  for (const head of prefer) {
    const sec = sections.find((s) => s.startsWith(head));
    if (sec) {
      const s = pick(sec);
      if (s) return s;
    }
  }
  // fallback: first prose paragraph anywhere
  for (const block of sections) {
    const s = pick(block);
    if (s) return s;
  }
  return '';
}

function field(body, label) {
  const re = new RegExp(`\\*\\*${label}\\*\\*\\s*[:：]\\s*(.+)`);
  const m = body.match(re);
  return m ? toPlain(m[1]).trim() : '';
}

function doiOf(body) {
  const m = body.match(/10\.\d{4,9}\/[^\s)\]]+/);
  return m ? m[0].replace(/[.,]$/, '') : '';
}

function yearOf(...candidates) {
  for (const c of candidates) {
    const m = (c || '').match(/\b(19|20)\d{2}\b/);
    if (m) return parseInt(m[0], 10);
  }
  return null;
}

/* ------------------------------- load KB ---------------------------------- */

function slugify(s) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

if (!fs.existsSync(KB_DIR)) {
  console.error(`\n⚠  KB not found at ${KB_DIR}. Skipping generation (using committed data).`);
  process.exit(0);
}

const CATEGORIES = ['companies', 'projects', 'skills', 'achievements', 'sources'];
const byTitle = new Map(); // title -> node
const nodes = [];

for (const cat of CATEGORIES) {
  const dir = path.join(KB_DIR, cat);
  if (!fs.existsSync(dir)) continue;
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.md'))) {
    const raw = fs.readFileSync(path.join(dir, file), 'utf8');
    const { data, content } = matter(raw);
    const title = (data.title || path.basename(file, '.md')).toString();
    const node = {
      title,
      filename: path.basename(file, '.md'),
      // slug derives from the SCRUBBED title so genericized names never leak via URLs
      slug: slugify(scrub(title)),
      category: (data.category || cat.replace(/s$/, '')).toString(),
      tags: Array.isArray(data.tags) ? data.tags : [],
      created: data.created ? String(data.created) : '',
      updated: data.updated ? String(data.updated) : '',
      body: content,
      links: parseLinks(content),
    };
    nodes.push(node);
    byTitle.set(title, node);
    byTitle.set(node.filename, node); // wikilinks may use filename
  }
}

/* --------------------------- public projection ---------------------------- */

const PUBLIC_CATS = new Set(['company', 'project', 'skill', 'achievement']);
const hasTag = (n, ...t) => t.some((x) => n.tags.includes(x));

function achievementKind(n) {
  if (hasTag(n, 'publication', 'preprint')) return 'publication';
  if (hasTag(n, 'certification', 'credential', 'certificate', 'recognition')) return 'certification';
  if (hasTag(n, 'invited-talk', 'tutorial', 'dissemination')) return 'talk';
  if (hasTag(n, 'award', 'merit') || n.slug === 'phd-quality-award-2024') return 'award';
  if (hasTag(n, 'phd', 'doctorate', 'milestone')) return 'milestone';
  if (hasTag(n, 'supervision', 'mentoring')) return 'supervision';
  if (hasTag(n, 'teaching', 'student-evaluations', 'education')) return 'teaching';
  if (hasTag(n, 'service', 'reviewer', 'program-committee')) return 'service';
  return 'other';
}

const publicNodes = nodes.filter(
  (n) => PUBLIC_CATS.has(n.category) && !EXCLUDE_SLUGS.has(n.slug),
);
const publicTitles = new Set();
for (const n of publicNodes) {
  publicTitles.add(n.title);
  publicTitles.add(n.filename);
}

// track redactions for the held-back report
for (const n of nodes) {
  const before = n.body;
  const after = scrub(before);
  if (after !== before && PUBLIC_CATS.has(n.category)) {
    HELD_BACK.push(`scrubbed text in: ${n.category}/${n.title}`);
  }
}

function publicEntity(n) {
  const titleScrubbed = scrub(n.title);
  return {
    id: n.slug,
    slug: n.slug,
    type: n.category,
    title: titleScrubbed,
    tags: n.tags,
    summary: scrub(summaryOf(n.body)),
    updated: n.updated,
  };
}

/* publications (rich) — enriched from the linked (private) source paper node */
const sourceByTitle = new Map();
for (const n of nodes) if (n.category === 'source') { sourceByTitle.set(n.title, n); sourceByTitle.set(n.filename, n); }

function linkedSource(n) {
  for (const l of n.links) {
    const s = sourceByTitle.get(l);
    if (s && /Full title/i.test(s.body)) return s;
  }
  return null;
}

const publications = publicNodes
  .filter((n) => n.category === 'achievement' && achievementKind(n) === 'publication')
  .map((n) => {
    const src = linkedSource(n);
    const fullTitle = src ? field(src.body, 'Full title').replace(/^\*|\*$/g, '').trim() : '';
    const authors = src ? scrub(field(src.body, 'Authors')) : '';
    const venue = scrub(field(n.body, 'Venue') || (src ? field(src.body, 'Venue') : ''));
    const date = field(n.body, 'Date');
    const type = field(n.body, 'Type');
    const nodeTitle = scrub(n.title.replace(/\s+(Publication|arXiv 2026)$/i, ''));
    return {
      slug: n.slug,
      title: scrub(fullTitle) || nodeTitle,
      displayTitle: scrub(fullTitle) || scrub(n.title),
      authors,
      venue,
      year: yearOf(date, venue, n.title),
      doi: doiOf(n.body) || (src ? doiOf(src.body) : ''),
      role: /first.*correspond/i.test(type) ? 'First & corresponding author'
        : /first author/i.test(type) ? 'First author'
        : /preprint/i.test(type) ? 'Co-author (preprint)'
        : 'Co-author',
      kind: /preprint/i.test(type) ? 'preprint' : /journal/i.test(type) ? 'journal' : /tutorial/i.test(type) ? 'tutorial' : 'conference',
      summary: scrub(summaryOf(n.body)),
    };
  })
  .sort((a, b) => (b.year || 0) - (a.year || 0) || a.title.localeCompare(b.title));

const projects = publicNodes
  .filter((n) => n.category === 'project')
  .map((n) => ({ ...publicEntity(n), scope: scrub(field(n.body, 'Scope')), role: scrub(field(n.body, 'Role') || field(n.body, 'Owner role')) }))
  .sort((a, b) => a.title.localeCompare(b.title));

const skills = publicNodes
  .filter((n) => n.category === 'skill')
  .map((n) => publicEntity(n))
  .sort((a, b) => a.title.localeCompare(b.title));

const companies = publicNodes
  .filter((n) => n.category === 'company')
  .map((n) => ({ ...publicEntity(n), kind: scrub(field(n.body, 'Type')), location: scrub(field(n.body, 'Location')) }))
  .sort((a, b) => a.title.localeCompare(b.title));

const achievementsByKind = (kind) =>
  publicNodes
    .filter((n) => n.category === 'achievement' && achievementKind(n) === kind)
    .map((n) => ({ ...publicEntity(n), date: field(n.body, 'Date'), year: yearOf(field(n.body, 'Date'), n.title) }))
    .sort((a, b) => (b.year || 0) - (a.year || 0));

const awards = [...achievementsByKind('award'), ...achievementsByKind('milestone')];
const certifications = achievementsByKind('certification');
const talks = achievementsByKind('talk');
const supervision = achievementsByKind('supervision');
const teaching = achievementsByKind('teaching');
const service = achievementsByKind('service');

/* graph: public nodes + edges between them (undirected, deduped) */
const graphNodeSet = new Set(publicNodes.map((n) => n.slug));
const typeOfTitle = new Map();
for (const n of publicNodes) {
  typeOfTitle.set(n.title, n.category);
  typeOfTitle.set(n.filename, n.category);
}
const slugOfTitle = new Map();
for (const n of publicNodes) {
  slugOfTitle.set(n.title, n.slug);
  slugOfTitle.set(n.filename, n.slug);
}
const edgeSet = new Set();
const edges = [];
for (const n of publicNodes) {
  for (const l of n.links) {
    const tslug = slugOfTitle.get(l);
    if (!tslug || tslug === n.slug || !graphNodeSet.has(tslug)) continue;
    const key = [n.slug, tslug].sort().join('::');
    if (edgeSet.has(key)) continue;
    edgeSet.add(key);
    edges.push({ source: n.slug, target: tslug });
  }
}
// connection lists per node (for detail pages)
const connections = new Map();
for (const n of publicNodes) connections.set(n.slug, new Set());
for (const e of edges) {
  connections.get(e.source).add(e.target);
  connections.get(e.target).add(e.source);
}
const graphNodes = publicNodes.map((n) => ({
  id: n.slug,
  label: scrub(n.title),
  type: n.category,
  degree: connections.get(n.slug).size,
}));

// entity records (for detail pages) keyed by slug
const entities = {};
for (const n of publicNodes) {
  const e = publicEntity(n);
  e.connections = [...connections.get(n.slug)].map((s) => {
    const gn = graphNodes.find((g) => g.id === s);
    return { slug: s, title: gn.label, type: gn.type };
  });
  e.body = null; // detail pages render summary + connections; full body intentionally omitted
  entities[n.slug] = e;
}

const stats = {
  publications: publications.length,
  projects: projects.length,
  skills: skills.length,
  partners: companies.length,
  awards: awards.length,
  certifications: certifications.length,
  talks: talks.length,
};

const siteData = {
  generatedAt: new Date().toISOString(),
  profile: PROFILE,
  stats,
  publications,
  projects,
  skills,
  companies,
  awards,
  certifications,
  talks,
  supervision,
  teaching,
  service,
  entities,
  graph: { nodes: graphNodes, edges },
};

/* ------------------------------- emit files ------------------------------- */

const GEN_DIR = path.join(SITE_ROOT, 'src', 'generated');
const API_DIR = path.join(SITE_ROOT, 'public', 'api');
fs.mkdirSync(GEN_DIR, { recursive: true });
fs.mkdirSync(API_DIR, { recursive: true });

fs.writeFileSync(path.join(GEN_DIR, 'site-data.json'), JSON.stringify(siteData, null, 2));
fs.writeFileSync(path.join(API_DIR, 'graph.json'), JSON.stringify(siteData.graph, null, 2));

/* llms.txt — short */
const SITE_URL = process.env.SITE || 'https://emanuele-dri.github.io';
const llms = `# ${PROFILE.name}

> ${PROFILE.title}, ${PROFILE.role} at ${PROFILE.affiliation}. ${PROFILE.tagline}

${PROFILE.bio[0]}

## Highlights
- ${stats.publications} peer-reviewed publications & preprints
- ${stats.projects} research/industry projects
- ${stats.partners} institutional partners & clients
- ${stats.awards} awards/milestones, ${stats.certifications} certifications, ${stats.talks} talks/tutorials

## Selected publications
${publications.slice(0, 10).map((p) => `- ${p.title} (${p.venue || p.year || ''})${p.doi ? ` doi:${p.doi}` : ''} · ${p.role}`).join('\n')}

## Resources
- Full machine-readable profile: ${SITE_URL}/llms-full.txt
- Knowledge graph (JSON): ${SITE_URL}/api/graph.json
- Human site: ${SITE_URL}/
`;
fs.writeFileSync(path.join(SITE_ROOT, 'public', 'llms.txt'), llms);

/* llms-full.txt — full public dump */
const section = (title, items, fmt) =>
  items.length ? `\n## ${title}\n${items.map(fmt).join('\n')}\n` : '';
const full = `# ${PROFILE.name}: full profile

${PROFILE.bio.join('\n\n')}

Contact: ${PROFILE.links.email}
${section('Publications', publications, (p) => `- [${p.kind}] ${p.title}. ${p.venue || ''}${p.doi ? ` DOI: ${p.doi}` : ''}. (${p.role})`)}
${section('Projects', projects, (p) => `- ${p.title}: ${p.summary}`)}
${section('Skills', skills, (s) => `- ${s.title}: ${s.summary}`)}
${section('Partners & affiliations', companies, (c) => `- ${c.title}${c.kind ? ` · ${c.kind}` : ''}`)}
${section('Awards & milestones', awards, (a) => `- ${a.title}${a.date ? ` (${a.date})` : ''}`)}
${section('Certifications', certifications, (c) => `- ${c.title}${c.date ? ` (${c.date})` : ''}`)}
${section('Talks & tutorials', talks, (t) => `- ${t.title}${t.date ? ` (${t.date})` : ''}`)}
${section('Teaching & supervision', [...teaching, ...supervision], (t) => `- ${t.title}`)}
${section('Community service', service, (s) => `- ${s.title}${s.date ? ` (${s.date})` : ''}`)}
`;
fs.writeFileSync(path.join(SITE_ROOT, 'public', 'llms-full.txt'), full);

/* --------------------------- report to console ---------------------------- */

console.log(`\n✓ Generated public dataset from ${nodes.length} KB nodes.`);
console.log(`  public nodes: ${publicNodes.length}  | edges: ${edges.length}`);
console.log(`  publications:${stats.publications} projects:${stats.projects} skills:${stats.skills} partners:${stats.partners} awards:${stats.awards} certs:${stats.certifications} talks:${stats.talks}`);
console.log(`\nCuration / scrub report:`);
console.log(`  • source/evidence nodes excluded from the site: ${nodes.filter((n) => n.category === 'source').length}`);
console.log(`  • Reale Mutua client name: ${CONFIG.nameRealeMutua ? 'NAMED' : 'genericized -> "a major Italian insurer"'}`);
console.log(`  • redactions applied (money/fees/ids/grades/internal-notes) in ${HELD_BACK.length} public nodes:`);
for (const h of HELD_BACK) console.log(`      - ${h}`);
const orphanAch = publicNodes.filter((n) => n.category === 'achievement' && achievementKind(n) === 'other');
if (orphanAch.length) {
  console.log(`  • ⚠ achievements not classified (NOT shown on site): ${orphanAch.map((n) => n.title).join(', ')}`);
}
console.log('');
