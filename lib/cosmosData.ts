// ============================================================
// Transform real Galaxy API data into the shape expected by the
// cosmos galaxy engine (ported from the reference site):
//   { sectors, institutions, edges }
// ============================================================
import type { GalaxyData } from './types';

export interface CosmosSector {
  name: string;
  color: string;
}

export interface CosmosInstitution {
  id: string;
  name: string;
  short: string;
  initial: string;
  sector: string;
  city: string;
  screenActive: boolean;
}

export interface CosmosDataset {
  sectors: Record<string, CosmosSector>;
  institutions: CosmosInstitution[];
  edges: [string, string][];
}

// Reference identity palette (sector colors)
const PALETTE = ['#a798ef', '#71d5cf', '#e4bf75', '#db9fce', '#8cbff1', '#e0a9a9', '#9fd9ad'];

// Arabic labels for known institution types
const TYPE_LABELS_AR: Record<string, string> = {
  educational: 'تعليم',
  education: 'تعليم',
  research: 'بحث ومعرفة',
  cultural: 'ثقافة وإعلام',
  culture: 'ثقافة وإعلام',
  media: 'إعلام',
  charitable: 'خيري',
  developmental: 'تنمية',
  development: 'تنمية',
  waqf: 'أوقاف',
  government: 'حكومي',
  private: 'قطاع خاص',
  default: 'مؤسسة',
};

function firstGrapheme(str: string): string {
  const trimmed = (str || '').trim();
  for (const ch of trimmed) {
    if (ch !== ' ') return ch;
  }
  return '✦';
}

function labelFor(type: string, typeLabels?: Record<string, string>): string {
  if (typeLabels && typeLabels[type]) return typeLabels[type];
  if (TYPE_LABELS_AR[type]) return TYPE_LABELS_AR[type];
  return type && type.trim() ? type : 'مؤسسة';
}

export function toCosmosDataset(
  data: GalaxyData | null,
  typeLabels?: Record<string, string>
): CosmosDataset {
  const stars = data?.stars || [];
  const links = data?.links || [];

  const sectors: Record<string, CosmosSector> = {};
  const institutions: CosmosInstitution[] = [];
  const idSet = new Set<string>();

  for (const s of stars) {
    const id = String(s.id);
    if (idSet.has(id)) continue;
    idSet.add(id);

    const sectorKey = (s.type && String(s.type).trim()) || 'default';
    if (!sectors[sectorKey]) {
      const index = Object.keys(sectors).length;
      sectors[sectorKey] = {
        name: labelFor(sectorKey, typeLabels),
        color: PALETTE[index % PALETTE.length],
      };
    }

    const rawName = (s.name_ar || s.name || 'مؤسسة').trim();
    const short = rawName.length > 26 ? rawName.slice(0, 25).trim() + '…' : rawName;
    const city = [s.city, s.country].filter(Boolean).join('، ');

    institutions.push({
      id,
      name: rawName,
      short,
      initial: firstGrapheme(rawName),
      sector: sectorKey,
      city,
      screenActive: !!s.screen_active,
    });
  }

  // Ensure there is always at least one sector for styling safety
  if (Object.keys(sectors).length === 0) {
    sectors.default = { name: 'مؤسسة', color: PALETTE[0] };
  }

  const seenEdge = new Set<string>();
  const edges: [string, string][] = [];
  for (const l of links) {
    const from = String(l.from);
    const to = String(l.to);
    if (from === to) continue;
    if (!idSet.has(from) || !idSet.has(to)) continue;
    const key = from < to ? `${from}|${to}` : `${to}|${from}`;
    if (seenEdge.has(key)) continue;
    seenEdge.add(key);
    edges.push([from, to]);
  }

  return { sectors, institutions, edges };
}
