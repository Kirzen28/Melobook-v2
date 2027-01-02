import { ChangelogEntry, RoadmapItem } from '../types';
import { toDateSafe } from './roadmapUtils';

// Synced with firebase-blueprint.json & firestore.rules
export const CHANGELOG_VERSION_MAX = 40;
export const CHANGELOG_TITLE_MAX = 160;
export const CHANGELOG_SUMMARY_MAX = 1000;
export const CHANGELOG_LINE_MAX = 300;
export const CHANGELOG_MAX_ITEMS_PER_CATEGORY = 30;

export const INITIAL_CHANGELOG_ENTRIES: ChangelogEntry[] = [
  {
    id: 'seed_v2_4_0',
    version: 'v2.4.0',
    releaseDate: '2026-12-01',
    title: 'Planning unifié, horaires par lieu & page Nouveautés',
    summary:
      'Simplification de la planification des services et répétitions avec pré-remplissage intelligent des horaires par lieu.',
    features: [
      'Horaires par défaut de balance, service et répétition configurables pour chaque lieu enregistré.',
      'Bouton unique « + Planifier » regroupant la planification de date et la création de setlist associée.',
      'Nouvelle page « Nouveautés & Mises à jour » accessible depuis le menu pour suivre les versions et gérer les mises à jour.'
    ],
    improvements: [
      'Champ Lieu remonté au-dessus des horaires et élargi sur les formulaires de répétition pour une lecture complète.',
      'Édition isolée d’un lieu dans la bibliothèque des lieux sans superposition avec le formulaire d’ajout.'
    ],
    fixes: [
      'Application immédiate des horaires par défaut lors du changement de lieu pendant la création ou l’édition d’un planning.'
    ],
    isSeed: true
  },
  {
    id: 'seed_v2_3_0',
    version: 'v2.3.0',
    releaseDate: '2026-11-24',
    title: 'Projection bilingue, Roadmap collaborative & Bibliothèque',
    summary:
      'Améliorations majeures pour la régie de projection et suivi participatif des idées et anomalies.',
    features: [
      'Projection bilingue simultanée des chants et des passages bibliques (2 versions côte à côte).',
      'Espace « Roadmap & Bugs » avec votes, commentaires et captures d’écran.'
    ],
    improvements: [
      'Affichage optimisé des répétitions liées directement dans le tiroir de détails d’une Louange.',
      'Indicateur d’état de mise à jour directement dans la barre supérieure et le menu.'
    ],
    fixes: [
      'Synchronisation plus fiable du cache hors-ligne et détection automatique des nouveaux builds.'
    ],
    isSeed: true
  },
  {
    id: 'seed_v2_2_0',
    version: 'v2.2.0',
    releaseDate: '2026-11-12',
    title: 'Audio Pads personnalisés, Setlists & Mode scène',
    summary:
      'Outils de jeu en direct et préparation hors-ligne renforcés pour les musiciens et chantres.',
    features: [
      'Import de pads audio personnalisés isolés par bibliothèque.',
      'Lecteur de setlist en direct avec enchaînement des chants, tonalités et métronome.'
    ],
    improvements: [
      'Transposition rapide des accords et sauvegarde locale des setlists pour l’accès hors-ligne.'
    ],
    fixes: [
      'Correction du maintien de l’écran actif et de la stabilité audio sur mobile en mode scène.'
    ],
    isSeed: true
  }
];

export const normalizeChangelogVersionKey = (version: string): string =>
  version.trim().toLowerCase().replace(/^v/, '');

export interface ParsedSemver {
  major: number;
  minor: number;
  patch: number;
}

export const parseSemver = (version: string): ParsedSemver | null => {
  const match = /^\s*v?(\d+)\.(\d+)(?:\.(\d+))?(?:[-+].*)?\s*$/i.exec(version || '');
  if (!match) return null;
  const major = Number(match[1]);
  const minor = Number(match[2]);
  const patch = match[3] !== undefined ? Number(match[3]) : 0;
  if (!Number.isFinite(major) || !Number.isFinite(minor) || !Number.isFinite(patch)) return null;
  return { major, minor, patch };
};

export const compareSemver = (a: ParsedSemver, b: ParsedSemver): number => {
  if (a.major !== b.major) return a.major - b.major;
  if (a.minor !== b.minor) return a.minor - b.minor;
  return a.patch - b.patch;
};

export const getLatestChangelogEntry = (
  entries: ReadonlyArray<ChangelogEntry>
): ChangelogEntry | null => {
  if (entries.length === 0) return null;
  let best = entries[0];
  let bestSemver = parseSemver(best.version);

  for (let i = 1; i < entries.length; i++) {
    const candidate = entries[i];
    const candidateSemver = parseSemver(candidate.version);
    if (candidateSemver && bestSemver) {
      if (compareSemver(candidateSemver, bestSemver) > 0) {
        best = candidate;
        bestSemver = candidateSemver;
      }
    } else if (candidateSemver && !bestSemver) {
      best = candidate;
      bestSemver = candidateSemver;
    } else if (!candidateSemver && !bestSemver) {
      if ((candidate.releaseDate || '').localeCompare(best.releaseDate || '') > 0) {
        best = candidate;
      }
    }
  }
  return best;
};

export const computeNextSemverVersion = (
  latestVersion: string | null | undefined,
  content: {
    features: ReadonlyArray<string>;
    improvements: ReadonlyArray<string>;
    fixes: ReadonlyArray<string>;
  },
  bumpOverride: 'auto' | 'major' = 'auto'
): string => {
  const parsed = latestVersion ? parseSemver(latestVersion) : null;
  if (!parsed) {
    return bumpOverride === 'major' ? 'v1.0.0' : 'v1.0.0';
  }
  if (bumpOverride === 'major') {
    return `v${parsed.major + 1}.0.0`;
  }
  if (content.features.length > 0 || content.improvements.length > 0) {
    return `v${parsed.major}.${parsed.minor + 1}.0`;
  }
  return `v${parsed.major}.${parsed.minor}.${parsed.patch + 1}`;
};

export const selectDefaultRoadmapItemsForRelease = (
  liveItems: ReadonlyArray<RoadmapItem>,
  latestEntry: ChangelogEntry | null
): string[] => {
  if (liveItems.length === 0) return [];
  if (!latestEntry) return liveItems.map((item) => item.id);

  const entryUpdatedDate = toDateSafe(latestEntry.updatedAt) || toDateSafe(latestEntry.createdAt);
  const cutoffMs = entryUpdatedDate ? entryUpdatedDate.getTime() : null;
  const lastReleaseDate = latestEntry.releaseDate || '';

  return liveItems
    .filter((item) => {
      const itemDate = toDateSafe(item.updatedAt) || toDateSafe(item.createdAt);
      if (!itemDate) return false;
      if (cutoffMs !== null && !latestEntry.isSeed) {
        return itemDate.getTime() > cutoffMs;
      }
      if (/^\d{4}-\d{2}-\d{2}$/.test(lastReleaseDate)) {
        return itemDate.toISOString().slice(0, 10) > lastReleaseDate;
      }
      return true;
    })
    .map((item) => item.id);
};

export interface ChangelogDraft {
  title: string;
  summary: string;
  features: string[];
  improvements: string[];
  fixes: string[];
}

export const buildDeterministicChangelogDraft = (
  roadmapItems: ReadonlyArray<Pick<RoadmapItem, 'category' | 'title' | 'description' | 'featureName'>>,
  notes = ''
): ChangelogDraft => {
  const features: string[] = [];
  const improvements: string[] = [];
  const fixes: string[] = [];
  const seen = new Set<string>();

  const pushUnique = (list: string[], raw: string) => {
    const clean = raw.replace(/^\s*[-•*]\s*/, '').trim().slice(0, CHANGELOG_LINE_MAX);
    if (!clean) return;
    const key = clean.toLowerCase();
    if (seen.has(key) || list.length >= CHANGELOG_MAX_ITEMS_PER_CATEGORY) return;
    seen.add(key);
    list.push(clean);
  };

  for (const item of roadmapItems) {
    const title = (item.title || '').trim();
    const feature = (item.featureName || '').trim();
    const fallback = (item.description || '').trim();
    const label = title ? (feature ? `${feature} : ${title}` : title) : fallback;
    if (item.category === 'bug') {
      pushUnique(fixes, label);
    } else {
      pushUnique(features, label);
    }
  }

  const noteLines = notes
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*[-•*]\s*/, '').trim())
    .filter(Boolean);

  for (const line of noteLines) {
    if (/^(fix|corrig|bug|répar|resol)/i.test(line)) {
      pushUnique(fixes, line);
    } else if (/^(ajout|nouve|new|feat)/i.test(line)) {
      pushUnique(features, line);
    } else {
      pushUnique(improvements, line);
    }
  }

  const parts: string[] = [];
  if (features.length > 0) parts.push(`${features.length} nouveauté${features.length > 1 ? 's' : ''}`);
  if (improvements.length > 0) parts.push(`${improvements.length} amélioration${improvements.length > 1 ? 's' : ''}`);
  if (fixes.length > 0) parts.push(`${fixes.length} correction${fixes.length > 1 ? 's' : ''}`);

  const summary = parts.length > 0
    ? `Cette mise à jour regroupe ${parts.join(', ')}.`.slice(0, CHANGELOG_SUMMARY_MAX)
    : '';

  const title = (features[0] || improvements[0] || fixes[0] || 'Mise à jour Melobook').slice(0, CHANGELOG_TITLE_MAX);

  return { title, summary, features, improvements, fixes };
};

export const buildChangelogEntryId = (version: string): string => {
  const slug = version
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  const suffix = Date.now().toString(36);
  return `rel_${slug || 'entry'}_${suffix}`;
};

const parseCategoryLines = (lines: string[] | string): string[] => {
  const raw = Array.isArray(lines) ? lines : lines.split(/\r?\n/);
  return raw
    .map((line) => line.replace(/^\s*[-•*]\s*/, '').trim().slice(0, CHANGELOG_LINE_MAX))
    .filter((line) => line.length > 0)
    .slice(0, CHANGELOG_MAX_ITEMS_PER_CATEGORY);
};

export interface SanitizedChangelogPayload {
  version: string;
  releaseDate: string;
  title: string;
  summary?: string;
  features: string[];
  improvements: string[];
  fixes: string[];
}

export const sanitizeChangelogInput = (input: {
  version: string;
  releaseDate: string;
  title: string;
  summary?: string;
  features: string[] | string;
  improvements: string[] | string;
  fixes: string[] | string;
}): SanitizedChangelogPayload => {
  const version = input.version.trim().slice(0, CHANGELOG_VERSION_MAX);
  const releaseDate = input.releaseDate.trim();
  const title = input.title.trim().slice(0, CHANGELOG_TITLE_MAX);
  const summary = (input.summary || '').trim().slice(0, CHANGELOG_SUMMARY_MAX);

  if (!version) {
    throw new Error('Le numéro de version est obligatoire.');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(releaseDate)) {
    throw new Error('La date de publication doit être au format AAAA-MM-JJ.');
  }
  if (!title) {
    throw new Error('Le titre de la version est obligatoire.');
  }

  const features = parseCategoryLines(input.features);
  const improvements = parseCategoryLines(input.improvements);
  const fixes = parseCategoryLines(input.fixes);

  if (features.length + improvements.length + fixes.length === 0) {
    throw new Error('Ajoutez au moins une nouveauté, amélioration ou correction.');
  }

  return {
    version,
    releaseDate,
    title,
    ...(summary ? { summary } : {}),
    features,
    improvements,
    fixes
  };
};

export const mergeChangelogEntries = (
  remoteEntries: ChangelogEntry[],
  seedEntries: ChangelogEntry[] = INITIAL_CHANGELOG_ENTRIES
): ChangelogEntry[] => {
  const byVersion = new Map<string, ChangelogEntry>();

  for (const seed of seedEntries) {
    byVersion.set(normalizeChangelogVersionKey(seed.version), {
      ...seed,
      isSeed: true
    });
  }

  for (const remote of remoteEntries) {
    byVersion.set(normalizeChangelogVersionKey(remote.version), {
      ...remote,
      isSeed: false
    });
  }

  return Array.from(byVersion.values()).sort((a, b) => {
    const dateCmp = (b.releaseDate || '').localeCompare(a.releaseDate || '');
    if (dateCmp !== 0) return dateCmp;
    return normalizeChangelogVersionKey(b.version).localeCompare(
      normalizeChangelogVersionKey(a.version),
      undefined,
      { numeric: true }
    );
  });
};

export const formatChangelogDate = (isoDate: string): string => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (Number.isNaN(dt.getTime())) return isoDate;
  return dt.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC'
  });
};
