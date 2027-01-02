import { Group, MemberSkillsConfig, MemberSkillsMutation, VocalProfile } from '../types';
import { STANDARD_TESSITURAS, isStandardTessitura } from './vocalRangeUtils';
import { safeStorageGet, safeStorageSet } from './safeStorage';

export const MEMBER_SKILLS_CACHE_KEY = 'melobook_member_skills_config';
export const MAX_DEFAULT_INSTRUMENTS = 50;
export const MAX_DEFAULT_VOCAL_ROLES = 30;
export const MAX_DEFAULT_VOICE_TYPES = 20;
export const MAX_DEFAULT_REGIE_ROLES = 30;
export const MAX_VOICE_TYPE_LENGTH = 40;
export const MAX_MEMBER_INSTRUMENTS = 20;
export const MAX_MEMBER_VOCAL_ROLES = 10;
export const MAX_MEMBER_REGIE_ROLES = 15;

export const DEFAULT_INSTRUMENTS: string[] = [
  'Piano / Clavier',
  'Guitare acoustique',
  'Guitare électrique',
  'Basse',
  'Batterie',
  'Percussions',
  'Violon',
  'Violoncelle',
  'Cuivres / Sax'
];

export const DEFAULT_VOCAL_ROLES: string[] = [
  'Direction / Lead',
  'Chant Lead',
  'Chœur'
];

export const DEFAULT_VOICE_TYPES: string[] = [...STANDARD_TESSITURAS];

export const DEFAULT_REGIE_ROLES: string[] = [
  'Projection',
  'Ingénieur du son',
  'Responsable lumières',
  'Responsable Live',
  'Caméra / Vidéo',
  'Retours / In-Ear'
];

export const DEFAULT_MEMBER_SKILLS_CONFIG: MemberSkillsConfig = {
  id: 'member_skills',
  instruments: [...DEFAULT_INSTRUMENTS],
  vocalRoles: [...DEFAULT_VOCAL_ROLES],
  voiceTypes: [...DEFAULT_VOICE_TYPES],
  regieRoles: [...DEFAULT_REGIE_ROLES]
};

export const sanitizeSkillList = (
  raw: unknown,
  fallback: string[],
  maxItems: number,
  maxItemLength = 80
): string[] => {
  if (!Array.isArray(raw)) return [...fallback].slice(0, maxItems);
  const seen = new Set<string>();
  const result: string[] = [];
  for (const entry of raw) {
    if (typeof entry !== 'string') continue;
    const trimmed = entry.trim().slice(0, maxItemLength);
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
    if (result.length >= maxItems) break;
  }
  return result;
};

export const sanitizeMemberSkillsConfig = (raw: unknown): MemberSkillsConfig => {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const rawVocalRoles = Array.isArray(obj.vocalRoles) ? obj.vocalRoles : null;
  const filteredVocalRoles = rawVocalRoles
    ? rawVocalRoles.filter(entry => typeof entry === 'string' && !isStandardTessitura(entry))
    : null;
  const sanitizedVocalRoles = sanitizeSkillList(
    filteredVocalRoles,
    DEFAULT_VOCAL_ROLES,
    MAX_DEFAULT_VOCAL_ROLES
  );
  // If stored config only had legacy tessituras and no functional vocal roles, restore functional defaults
  const finalVocalRoles =
    rawVocalRoles !== null && rawVocalRoles.length > 0 && sanitizedVocalRoles.length === 0
      ? [...DEFAULT_VOCAL_ROLES]
      : sanitizedVocalRoles;

  return {
    id: 'member_skills',
    instruments: sanitizeSkillList(obj.instruments, DEFAULT_INSTRUMENTS, MAX_DEFAULT_INSTRUMENTS),
    vocalRoles: finalVocalRoles,
    voiceTypes: sanitizeSkillList(
      obj.voiceTypes,
      DEFAULT_VOICE_TYPES,
      MAX_DEFAULT_VOICE_TYPES,
      MAX_VOICE_TYPE_LENGTH
    ),
    regieRoles: sanitizeSkillList(obj.regieRoles, DEFAULT_REGIE_ROLES, MAX_DEFAULT_REGIE_ROLES),
    updatedBy: typeof obj.updatedBy === 'string' ? obj.updatedBy : undefined,
    updatedAt: obj.updatedAt
  };
};

export const resolveEffectiveRegieRoles = (
  skillsConfig?: MemberSkillsConfig | null,
  group?: Pick<Group, 'regieRoles'> | null
): string[] => {
  if (Array.isArray(group?.regieRoles)) {
    return sanitizeSkillList(group.regieRoles, [], MAX_DEFAULT_REGIE_ROLES);
  }
  if (Array.isArray(skillsConfig?.regieRoles)) {
    return sanitizeSkillList(skillsConfig.regieRoles, DEFAULT_REGIE_ROLES, MAX_DEFAULT_REGIE_ROLES);
  }
  return [...DEFAULT_REGIE_ROLES];
};

export const readCachedMemberSkillsConfig = (): MemberSkillsConfig => {
  if (typeof window === 'undefined') return DEFAULT_MEMBER_SKILLS_CONFIG;
  try {
    const raw = safeStorageGet(MEMBER_SKILLS_CACHE_KEY);
    if (!raw) return DEFAULT_MEMBER_SKILLS_CONFIG;
    return sanitizeMemberSkillsConfig(JSON.parse(raw));
  } catch {
    return DEFAULT_MEMBER_SKILLS_CONFIG;
  }
};

export const writeCachedMemberSkillsConfig = (config: MemberSkillsConfig): void => {
  if (typeof window === 'undefined') return;
  try {
    safeStorageSet(
      MEMBER_SKILLS_CACHE_KEY,
      JSON.stringify({
        id: 'member_skills',
        instruments: config.instruments,
        vocalRoles: config.vocalRoles,
        voiceTypes: config.voiceTypes,
        regieRoles: config.regieRoles
      })
    );
  } catch {}
};

export const applySkillMutationsToList = (
  currentList: string[] | undefined,
  renames: Array<{ from: string; to: string }> = [],
  deletions: string[] = [],
  maxItems = MAX_MEMBER_INSTRUMENTS,
  maxItemLength = 80
): { next: string[]; changed: boolean } => {
  if (!Array.isArray(currentList) || currentList.length === 0) {
    return { next: [], changed: false };
  }

  const renameMap = new Map<string, string>();
  for (const r of renames) {
    const fromKey = r.from.trim().toLowerCase();
    const toVal = r.to.trim().slice(0, maxItemLength);
    if (fromKey && toVal) renameMap.set(fromKey, toVal);
  }

  const deleteSet = new Set<string>(
    deletions.map(d => d.trim().toLowerCase()).filter(Boolean)
  );

  const seen = new Set<string>();
  const next: string[] = [];

  for (const rawItem of currentList) {
    if (typeof rawItem !== 'string') continue;
    const trimmed = rawItem.trim().slice(0, maxItemLength);
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();

    if (deleteSet.has(key)) continue;

    const finalVal = renameMap.get(key) ?? trimmed;
    const finalKey = finalVal.toLowerCase();
    if (seen.has(finalKey)) continue;
    seen.add(finalKey);
    next.push(finalVal);
    if (next.length >= maxItems) break;
  }

  const changed =
    next.length !== currentList.length ||
    next.some((val, idx) => val !== currentList[idx]);

  return { next, changed };
};

export const applyVoiceTypeMutationToVocalProfile = (
  vocalProfile: VocalProfile | null | undefined,
  renames: Array<{ from: string; to: string }> = [],
  deletions: string[] = []
): { next: VocalProfile | null; changed: boolean } => {
  if (!vocalProfile || typeof vocalProfile.voiceType !== 'string') {
    return { next: vocalProfile ?? null, changed: false };
  }
  const currentTrimmed = vocalProfile.voiceType.trim().slice(0, MAX_VOICE_TYPE_LENGTH);
  if (!currentTrimmed) {
    return { next: vocalProfile, changed: false };
  }
  const currentKey = currentTrimmed.toLowerCase();

  const deleteSet = new Set<string>(
    deletions.map(d => d.trim().toLowerCase()).filter(Boolean)
  );
  if (deleteSet.has(currentKey)) {
    return { next: null, changed: true };
  }

  for (const r of renames) {
    const fromKey = r.from.trim().toLowerCase();
    const toVal = r.to.trim().slice(0, MAX_VOICE_TYPE_LENGTH);
    if (fromKey && toVal && fromKey === currentKey && toVal !== vocalProfile.voiceType) {
      return {
        next: {
          ...vocalProfile,
          voiceType: toVal
        },
        changed: true
      };
    }
  }

  return { next: vocalProfile, changed: false };
};

export const applySkillsMutationToProfile = (
  instruments: string[] | undefined,
  vocalRoles: string[] | undefined,
  mutation?: MemberSkillsMutation,
  vocalProfile?: VocalProfile | null,
  regieRoles?: string[]
): {
  instruments: string[];
  vocalRoles: string[];
  regieRoles: string[];
  vocalProfile: VocalProfile | null;
  vocalProfileChanged: boolean;
  changed: boolean;
} => {
  const instRes = applySkillMutationsToList(
    instruments,
    mutation?.instrumentRenames,
    mutation?.instrumentDeletions,
    MAX_MEMBER_INSTRUMENTS
  );
  const vocRes = applySkillMutationsToList(
    vocalRoles,
    mutation?.vocalRoleRenames,
    mutation?.vocalRoleDeletions,
    MAX_MEMBER_VOCAL_ROLES
  );
  const regieRes = applySkillMutationsToList(
    regieRoles,
    mutation?.regieRoleRenames,
    mutation?.regieRoleDeletions,
    MAX_MEMBER_REGIE_ROLES
  );
  const voiceTypeRes = applyVoiceTypeMutationToVocalProfile(
    vocalProfile,
    mutation?.voiceTypeRenames,
    mutation?.voiceTypeDeletions
  );
  return {
    instruments: instRes.next,
    vocalRoles: vocRes.next,
    regieRoles: regieRes.next,
    vocalProfile: voiceTypeRes.next,
    vocalProfileChanged: voiceTypeRes.changed,
    changed: instRes.changed || vocRes.changed || regieRes.changed || voiceTypeRes.changed
  };
};
