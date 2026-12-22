import { AccessPermission, Group, UserRole } from '../types';

export const ALL_ACCESSES: AccessPermission[] = [
  'admin',
  'membre',
  'regie'
];

export const ACCESS_ORDER: AccessPermission[] = [
  'admin',
  'membre',
  'regie'
];

/** Accesses a user may self-select when joining an existing library (admin can only be granted by an admin). */
export const JOINABLE_ACCESSES: AccessPermission[] = [
  'membre',
  'regie'
];

const LEGACY_MEMBRE_ACCESSES = new Set<string>(['membre', 'setlists', 'chants', 'pupitre']);

export interface AccessMeta {
  key: AccessPermission;
  label: string;
  shortLabel: string;
  description: string;
  permissions: string[];
  badgeStyle: string;
  iconBoxStyle: string;
  dotColor: string;
}

export const ACCESS_DEFINITIONS: Record<AccessPermission, AccessMeta> = {
  admin: {
    key: 'admin',
    label: 'Admin',
    shortLabel: 'Admin',
    description: 'Accès complet automatique : gestion de la bibliothèque, attribution des accès aux membres et contrôle de tous les modules.',
    permissions: [
      'Inclut automatiquement Membre et Régie',
      'Création, modification et suppression des bibliothèques',
      'Attribution des accès et gestion des membres'
    ],
    badgeStyle: 'bg-blue-600/20 text-blue-300 border-blue-500/40',
    iconBoxStyle: 'bg-blue-500/20 text-blue-400 border border-blue-500/30',
    dotColor: 'bg-blue-400'
  },
  membre: {
    key: 'membre',
    label: 'Membre',
    shortLabel: 'Membre',
    description: 'Accès complet musique & coordination : chants, setlists, planning, Mode Scène, transposition/capo perso et outils musiciens.',
    permissions: [
      'Créer, importer, modifier et supprimer les chants et catégories',
      'Créer, organiser et supprimer les setlists et le planning des équipes',
      'Mode Scène, transposition/capodastre personnels, outils musiciens et réglages'
    ],
    badgeStyle: 'bg-emerald-600/20 text-emerald-300 border-emerald-500/40',
    iconBoxStyle: 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30',
    dotColor: 'bg-emerald-400'
  },
  regie: {
    key: 'regie',
    label: 'Régie',
    shortLabel: 'Régie',
    description: 'Module Projections : affichage et pilotage de la projection grand écran (et consultation planning/annuaire si utilisé seul).',
    permissions: [
      'Accès au module Projections et à l’écran de diffusion',
      'Consultation du planning (disponibilités & affectations) et de l’annuaire',
      'Cumulable à tout moment avec Membre'
    ],
    badgeStyle: 'bg-cyan-600/20 text-cyan-300 border-cyan-500/40',
    iconBoxStyle: 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/30',
    dotColor: 'bg-cyan-400'
  }
};

export function isValidAccessPermission(val: unknown): val is AccessPermission {
  return typeof val === 'string' && (ALL_ACCESSES as string[]).includes(val);
}

export function legacyRoleToAccesses(role?: UserRole | string | null): AccessPermission[] {
  switch (role) {
    case 'admin':
      return [...ALL_ACCESSES];
    case 'viewer':
      return ['regie'];
    case 'leader':
      return ['membre', 'regie'];
    case 'editor':
    case 'member':
    default:
      return ['membre'];
  }
}

export function normalizeAccessList(
  input?: Array<AccessPermission | string> | null,
  fallbackRole?: UserRole | string | null
): AccessPermission[] {
  if (!Array.isArray(input)) {
    return legacyRoleToAccesses(fallbackRole);
  }
  const unique = new Set<AccessPermission>();
  for (const item of input) {
    if (typeof item !== 'string') continue;
    if (item === 'admin') {
      unique.add('admin');
    } else if (LEGACY_MEMBRE_ACCESSES.has(item)) {
      unique.add('membre');
    } else if (item === 'regie') {
      unique.add('regie');
    }
  }
  if (unique.has('admin')) {
    return [...ALL_ACCESSES];
  }
  return ACCESS_ORDER.filter(acc => unique.has(acc));
}

export function normalizeJoinableAccessList(
  input?: Array<AccessPermission | string> | null
): AccessPermission[] {
  const normalized = normalizeAccessList(input ?? ['membre']).filter(
    (acc): acc is 'membre' | 'regie' => acc === 'membre' || acc === 'regie'
  );
  const result = ACCESS_ORDER.filter(acc => acc !== 'admin' && normalized.includes(acc));
  return result.length > 0 ? result : ['membre'];
}

export function toggleAccessInList(
  current: AccessPermission[],
  target: AccessPermission,
  isOwner = false
): AccessPermission[] {
  const normalized = normalizeAccessList(current);
  if (isOwner) {
    return [...ALL_ACCESSES];
  }

  if (target === 'admin') {
    if (normalized.includes('admin')) {
      // Uncheck Admin only, keep Membre and Régie enabled
      return ['membre', 'regie'];
    }
    return [...ALL_ACCESSES];
  }

  const next = new Set<AccessPermission>(normalized);
  if (next.has(target)) {
    // Removing a sub-access also removes 'admin' because Admin includes all accesses
    next.delete('admin');
    next.delete(target);
  } else {
    next.add(target);
  }
  return ACCESS_ORDER.filter(acc => next.has(acc));
}

export function resolveMemberAccesses(
  group: Group | null | undefined,
  uid: string | undefined,
  userFallbackRole?: UserRole | null,
  userFallbackAccesses?: Array<AccessPermission | string> | null
): AccessPermission[] {
  if (!uid) return [];
  if (group?.ownerId === uid) {
    return [...ALL_ACCESSES];
  }
  const groupAccesses = group?.memberAccesses?.[uid];
  if (Array.isArray(groupAccesses)) {
    return normalizeAccessList(groupAccesses);
  }
  const groupRole = group?.memberRoles?.[uid];
  if (groupRole) {
    return legacyRoleToAccesses(groupRole);
  }
  if (Array.isArray(userFallbackAccesses)) {
    return normalizeAccessList(userFallbackAccesses);
  }
  if (userFallbackRole) {
    return legacyRoleToAccesses(userFallbackRole);
  }
  return ['membre'];
}

export function accessesToLegacyRole(accesses: AccessPermission[]): UserRole {
  const normalized = normalizeAccessList(accesses);
  if (normalized.includes('admin')) return 'admin';
  if (normalized.includes('membre')) return 'member';
  return 'viewer';
}

export function isRegieOnlyAccesses(accesses: AccessPermission[]): boolean {
  const normalized = normalizeAccessList(accesses);
  return (
    normalized.includes('regie') &&
    !normalized.includes('admin') &&
    !normalized.includes('membre')
  );
}

export function formatAccessSummary(accesses: AccessPermission[]): string {
  const normalized = normalizeAccessList(accesses);
  if (normalized.length === 0) return 'Aucun accès';
  if (normalized.includes('admin')) return 'Admin (Accès complet)';
  return normalized.map(a => ACCESS_DEFINITIONS[a].label).join(' · ');
}
