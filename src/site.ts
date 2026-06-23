// Typed access to the generated, scrubbed dataset.
import data from './generated/site-data.json';

export const site = data as SiteData;

export type EntityType = 'company' | 'project' | 'skill' | 'achievement';

export interface Connection { slug: string; title: string; type: EntityType }
export interface Entity {
  id: string; slug: string; type: EntityType; title: string;
  tags: string[]; summary: string; updated: string;
  connections: Connection[]; scope?: string; role?: string;
  kind?: string; location?: string; date?: string; year?: number | null;
}
export interface Publication {
  slug: string; title: string; displayTitle: string; authors: string; venue: string;
  year: number | null; doi: string; role: string;
  kind: 'conference' | 'journal' | 'preprint' | 'tutorial'; summary: string;
}
export interface SiteData {
  generatedAt: string;
  profile: {
    name: string; title: string; affiliation: string; role: string;
    tagline: string; bio: string[]; links: Record<string, string>;
  };
  stats: Record<string, number>;
  publications: Publication[];
  projects: Entity[];
  skills: Entity[];
  companies: Entity[];
  awards: Entity[];
  certifications: Entity[];
  talks: Entity[];
  supervision: Entity[];
  teaching: Entity[];
  service: Entity[];
  entities: Record<string, Entity>;
  graph: { nodes: { id: string; label: string; type: EntityType; degree: number }[]; edges: { source: string; target: string }[] };
}

// BASE_URL-aware link builder (works for GitHub Pages project sites)
const RAW_BASE = import.meta.env.BASE_URL; // '/' or '/<repo>/'
const BASE = RAW_BASE.endsWith('/') ? RAW_BASE.slice(0, -1) : RAW_BASE; // '' or '/<repo>'
export const href = (p: string) => (!p || p === '/' ? `${BASE}/` : `${BASE}/${p.replace(/^\/+/, '')}`);
export const entityUrl = (type: string, slug: string) => href(`${type}/${slug}/`);

export const TYPE_LABEL: Record<string, string> = {
  company: 'Affiliation', project: 'Project', skill: 'Skill', achievement: 'Achievement',
};
