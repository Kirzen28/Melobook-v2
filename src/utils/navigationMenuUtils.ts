import {
  DesktopNavItemId,
  MenuGroupId,
  MenuItemId,
  NavigationMenuConfig,
  NavigationMenuGroup
} from '../types';
import { safeStorageGet, safeStorageSet } from './safeStorage';

export const NAVIGATION_MENU_CACHE_KEY = 'melobook_navigation_menu_config';

export const ALL_MENU_GROUP_IDS: readonly MenuGroupId[] = [
  'navigation',
  'team_admin',
  'tools',
  'app_info'
];

export const ALL_MENU_ITEM_IDS: readonly MenuItemId[] = [
  'dashboard',
  'repertoire',
  'setlists',
  'planning',
  'presentation',
  'library_switcher',
  'members',
  'groups',
  'superadmin',
  'metronome',
  'piano',
  'tuner',
  'settings',
  'roadmap',
  'changelog',
  'install_pwa'
];

export const ALL_DESKTOP_NAV_IDS: readonly DesktopNavItemId[] = [
  'dashboard',
  'repertoire',
  'setlists',
  'planning',
  'presentation',
  'members',
  'groups'
];

export interface MenuItemMetadata {
  id: MenuItemId;
  label: string;
  defaultGroup: MenuGroupId;
  scopeLabel: string;
}

export const MENU_ITEM_CATALOG: Record<MenuItemId, MenuItemMetadata> = {
  dashboard: {
    id: 'dashboard',
    label: 'Mon espace',
    defaultGroup: 'navigation',
    scopeLabel: 'Membres connectés'
  },
  repertoire: {
    id: 'repertoire',
    label: 'Répertoire',
    defaultGroup: 'navigation',
    scopeLabel: 'Tous (selon accès)'
  },
  setlists: {
    id: 'setlists',
    label: 'Setlists',
    defaultGroup: 'navigation',
    scopeLabel: 'Pupitre / Setlists'
  },
  planning: {
    id: 'planning',
    label: 'Planning',
    defaultGroup: 'navigation',
    scopeLabel: 'Membres connectés'
  },
  presentation: {
    id: 'presentation',
    label: 'Mode Projection',
    defaultGroup: 'navigation',
    scopeLabel: 'Projection / Régie'
  },
  library_switcher: {
    id: 'library_switcher',
    label: 'Changer d’espace',
    defaultGroup: 'team_admin',
    scopeLabel: 'Régie / Admin Suprême (multi-esp.)'
  },
  members: {
    id: 'members',
    label: 'Membres',
    defaultGroup: 'team_admin',
    scopeLabel: 'Membres connectés'
  },
  groups: {
    id: 'groups',
    label: 'Espaces',
    defaultGroup: 'team_admin',
    scopeLabel: 'Administrateurs'
  },
  superadmin: {
    id: 'superadmin',
    label: 'Admin Suprême',
    defaultGroup: 'team_admin',
    scopeLabel: 'Admin Suprême'
  },
  metronome: {
    id: 'metronome',
    label: 'Métronome',
    defaultGroup: 'tools',
    scopeLabel: 'Outils musiciens'
  },
  piano: {
    id: 'piano',
    label: 'Mini clavier',
    defaultGroup: 'tools',
    scopeLabel: 'Outils musiciens'
  },
  tuner: {
    id: 'tuner',
    label: 'Accordeur',
    defaultGroup: 'tools',
    scopeLabel: 'Outils musiciens'
  },
  settings: {
    id: 'settings',
    label: 'Réglages',
    defaultGroup: 'app_info',
    scopeLabel: 'Administrateurs'
  },
  roadmap: {
    id: 'roadmap',
    label: 'Roadmap & Bugs',
    defaultGroup: 'app_info',
    scopeLabel: 'Tous'
  },
  changelog: {
    id: 'changelog',
    label: 'Nouveautés & Mises à jour',
    defaultGroup: 'app_info',
    scopeLabel: 'Tous'
  },
  install_pwa: {
    id: 'install_pwa',
    label: "Installer l'application",
    defaultGroup: 'app_info',
    scopeLabel: 'Si installable'
  }
};

export const DESKTOP_NAV_CATALOG: Record<DesktopNavItemId, { id: DesktopNavItemId; label: string; scopeLabel: string }> = {
  dashboard: { id: 'dashboard', label: 'Mon espace', scopeLabel: 'Membres connectés' },
  repertoire: { id: 'repertoire', label: 'Répertoire', scopeLabel: 'Tous (selon accès)' },
  setlists: { id: 'setlists', label: 'Setlists', scopeLabel: 'Pupitre / Setlists' },
  planning: { id: 'planning', label: 'Planning', scopeLabel: 'Membres connectés' },
  presentation: { id: 'presentation', label: 'Projection', scopeLabel: 'Projection / Régie' },
  members: { id: 'members', label: 'Membres', scopeLabel: 'Membres connectés' },
  groups: { id: 'groups', label: 'Espaces', scopeLabel: 'Administrateurs' }
};

export const DEFAULT_GROUP_LABELS: Record<MenuGroupId, string> = {
  navigation: 'Navigation',
  team_admin: 'Équipe & Admin',
  tools: 'Outils',
  app_info: 'Application & Infos'
};

export const DEFAULT_NAVIGATION_MENU_CONFIG: NavigationMenuConfig = {
  id: 'navigation_menu',
  groups: [
    {
      id: 'navigation',
      label: DEFAULT_GROUP_LABELS.navigation,
      items: ['dashboard', 'repertoire', 'setlists', 'planning', 'presentation']
    },
    {
      id: 'team_admin',
      label: DEFAULT_GROUP_LABELS.team_admin,
      items: ['library_switcher', 'members', 'groups', 'superadmin']
    },
    {
      id: 'tools',
      label: DEFAULT_GROUP_LABELS.tools,
      items: ['metronome', 'piano', 'tuner']
    },
    {
      id: 'app_info',
      label: DEFAULT_GROUP_LABELS.app_info,
      items: ['settings', 'roadmap', 'changelog', 'install_pwa']
    }
  ],
  desktopNavOrder: ['dashboard', 'repertoire', 'setlists', 'planning', 'presentation', 'members', 'groups']
};

const VALID_GROUP_SET = new Set<MenuGroupId>(ALL_MENU_GROUP_IDS);
const VALID_ITEM_SET = new Set<MenuItemId>(ALL_MENU_ITEM_IDS);
const VALID_DESKTOP_SET = new Set<DesktopNavItemId>(ALL_DESKTOP_NAV_IDS);

function sanitizeGroupLabel(groupId: MenuGroupId, rawLabel: unknown): string {
  if (typeof rawLabel !== 'string') return DEFAULT_GROUP_LABELS[groupId];
  const trimmed = rawLabel.trim().slice(0, 40);
  return trimmed.length > 0 ? trimmed : DEFAULT_GROUP_LABELS[groupId];
}

export function sanitizeNavigationMenuConfig(raw: unknown): NavigationMenuConfig {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Partial<NavigationMenuConfig>;
  const rawGroups = Array.isArray(input.groups) ? input.groups : [];

  const seenGroups = new Set<MenuGroupId>();
  const seenItems = new Set<MenuItemId>();
  const normalizedGroups: NavigationMenuGroup[] = [];

  for (const rawGroup of rawGroups) {
    if (!rawGroup || typeof rawGroup !== 'object') continue;
    const gId = (rawGroup as Partial<NavigationMenuGroup>).id;
    if (!gId || !VALID_GROUP_SET.has(gId) || seenGroups.has(gId)) continue;
    seenGroups.add(gId);

    const rawItems = Array.isArray((rawGroup as Partial<NavigationMenuGroup>).items)
      ? (rawGroup as Partial<NavigationMenuGroup>).items!
      : [];
    const items: MenuItemId[] = [];
    for (const itemId of rawItems) {
      if (typeof itemId === 'string' && VALID_ITEM_SET.has(itemId as MenuItemId) && !seenItems.has(itemId as MenuItemId)) {
        seenItems.add(itemId as MenuItemId);
        items.push(itemId as MenuItemId);
      }
    }

    normalizedGroups.push({
      id: gId,
      label: sanitizeGroupLabel(gId, (rawGroup as Partial<NavigationMenuGroup>).label),
      items
    });
  }

  for (const defaultGroup of DEFAULT_NAVIGATION_MENU_CONFIG.groups) {
    if (!seenGroups.has(defaultGroup.id)) {
      seenGroups.add(defaultGroup.id);
      normalizedGroups.push({
        id: defaultGroup.id,
        label: defaultGroup.label,
        items: []
      });
    }
  }

  // Ensure every item appears in exactly one group
  for (const itemId of ALL_MENU_ITEM_IDS) {
    if (!seenItems.has(itemId)) {
      const targetGroupId = MENU_ITEM_CATALOG[itemId].defaultGroup;
      const targetGroup = normalizedGroups.find(g => g.id === targetGroupId) || normalizedGroups[0];
      targetGroup.items.push(itemId);
      seenItems.add(itemId);
    }
  }

  // Enforce "Navigation" strictly first
  const navIdx = normalizedGroups.findIndex(g => g.id === 'navigation');
  if (navIdx > 0) {
    const [navGroup] = normalizedGroups.splice(navIdx, 1);
    normalizedGroups.unshift(navGroup);
  }

  const rawDesktop = Array.isArray(input.desktopNavOrder) ? input.desktopNavOrder : [];
  const seenDesktop = new Set<DesktopNavItemId>();
  const desktopNavOrder: DesktopNavItemId[] = [];
  for (const id of rawDesktop) {
    if (typeof id === 'string' && VALID_DESKTOP_SET.has(id as DesktopNavItemId) && !seenDesktop.has(id as DesktopNavItemId)) {
      seenDesktop.add(id as DesktopNavItemId);
      desktopNavOrder.push(id as DesktopNavItemId);
    }
  }
  for (const id of ALL_DESKTOP_NAV_IDS) {
    if (!seenDesktop.has(id)) {
      desktopNavOrder.push(id);
    }
  }

  return {
    id: 'navigation_menu',
    groups: normalizedGroups,
    desktopNavOrder
  };
}

export function moveGroupInConfig(
  config: NavigationMenuConfig,
  groupId: MenuGroupId,
  direction: -1 | 1
): NavigationMenuConfig {
  // Navigation is pinned first
  if (groupId === 'navigation') return config;
  const idx = config.groups.findIndex(g => g.id === groupId);
  if (idx <= 0) return config;
  const nextIdx = idx + direction;
  if (nextIdx <= 0 || nextIdx >= config.groups.length) return config;

  const groups = config.groups.map(g => ({ ...g, items: [...g.items] }));
  const [moved] = groups.splice(idx, 1);
  groups.splice(nextIdx, 0, moved);
  return { ...config, groups };
}

export function moveItemWithinGroup(
  config: NavigationMenuConfig,
  groupId: MenuGroupId,
  itemId: MenuItemId,
  direction: -1 | 1
): NavigationMenuConfig {
  const groupIdx = config.groups.findIndex(g => g.id === groupId);
  if (groupIdx < 0) return config;
  const currentItems = config.groups[groupIdx].items;
  const itemIdx = currentItems.indexOf(itemId);
  if (itemIdx < 0) return config;
  const nextIdx = itemIdx + direction;
  if (nextIdx < 0 || nextIdx >= currentItems.length) return config;

  const nextItems = [...currentItems];
  const [moved] = nextItems.splice(itemIdx, 1);
  nextItems.splice(nextIdx, 0, moved);

  const groups = config.groups.map((g, i) =>
    i === groupIdx ? { ...g, items: nextItems } : { ...g, items: [...g.items] }
  );
  return { ...config, groups };
}

export function moveItemToGroup(
  config: NavigationMenuConfig,
  itemId: MenuItemId,
  targetGroupId: MenuGroupId
): NavigationMenuConfig {
  if (!VALID_ITEM_SET.has(itemId) || !VALID_GROUP_SET.has(targetGroupId)) return config;
  const currentGroup = config.groups.find(g => g.items.includes(itemId));
  if (currentGroup?.id === targetGroupId) return config;

  const groups = config.groups.map(g => {
    const filtered = g.items.filter(id => id !== itemId);
    if (g.id === targetGroupId) {
      return { ...g, items: [...filtered, itemId] };
    }
    return { ...g, items: filtered };
  });

  return { ...config, groups };
}

export function renameGroupInConfig(
  config: NavigationMenuConfig,
  groupId: MenuGroupId,
  nextLabel: string
): NavigationMenuConfig {
  const clean = nextLabel.slice(0, 40);
  return {
    ...config,
    groups: config.groups.map(g => (g.id === groupId ? { ...g, label: clean } : { ...g, items: [...g.items] }))
  };
}

export function moveDesktopNavItem(
  config: NavigationMenuConfig,
  itemId: DesktopNavItemId,
  direction: -1 | 1
): NavigationMenuConfig {
  const idx = config.desktopNavOrder.indexOf(itemId);
  if (idx < 0) return config;
  const nextIdx = idx + direction;
  if (nextIdx < 0 || nextIdx >= config.desktopNavOrder.length) return config;

  const nextOrder = [...config.desktopNavOrder];
  const [moved] = nextOrder.splice(idx, 1);
  nextOrder.splice(nextIdx, 0, moved);
  return { ...config, desktopNavOrder: nextOrder };
}

export function areNavigationMenuConfigsEqual(a: NavigationMenuConfig, b: NavigationMenuConfig): boolean {
  const ca = sanitizeNavigationMenuConfig(a);
  const cb = sanitizeNavigationMenuConfig(b);
  if (ca.groups.length !== cb.groups.length) return false;
  for (let i = 0; i < ca.groups.length; i++) {
    if (ca.groups[i].id !== cb.groups[i].id) return false;
    if (ca.groups[i].label !== cb.groups[i].label) return false;
    if (ca.groups[i].items.length !== cb.groups[i].items.length) return false;
    for (let j = 0; j < ca.groups[i].items.length; j++) {
      if (ca.groups[i].items[j] !== cb.groups[i].items[j]) return false;
    }
  }
  if (ca.desktopNavOrder.length !== cb.desktopNavOrder.length) return false;
  for (let i = 0; i < ca.desktopNavOrder.length; i++) {
    if (ca.desktopNavOrder[i] !== cb.desktopNavOrder[i]) return false;
  }
  return true;
}

export function readCachedNavigationMenuConfig(): NavigationMenuConfig {
  if (typeof window === 'undefined') return DEFAULT_NAVIGATION_MENU_CONFIG;
  try {
    const raw = safeStorageGet(NAVIGATION_MENU_CACHE_KEY);
    if (!raw) return DEFAULT_NAVIGATION_MENU_CONFIG;
    return sanitizeNavigationMenuConfig(JSON.parse(raw));
  } catch {
    return DEFAULT_NAVIGATION_MENU_CONFIG;
  }
}

export function writeCachedNavigationMenuConfig(config: NavigationMenuConfig): void {
  if (typeof window === 'undefined') return;
  try {
    safeStorageSet(NAVIGATION_MENU_CACHE_KEY, JSON.stringify(sanitizeNavigationMenuConfig(config)));
  } catch {
    // Ignore storage quota issues
  }
}
