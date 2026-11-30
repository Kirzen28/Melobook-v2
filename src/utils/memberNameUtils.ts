export interface MemberNameLike {
  firstName?: string | null;
  lastName?: string | null;
  displayName?: string | null;
  email?: string | null;
}

const SYSTEM_PLACEHOLDER_EXACT = new Set([
  'musicien',
  'membre',
  'utilisateur',
  'invité (aperçu)',
  'invite (apercu)',
  'visiteur (lecture seule)',
  'non connecté',
  'non connecte'
]);

const LETTERS_RE = /[A-Za-zÀ-ÖØ-öø-ÿ]{2,}/;

function isAllUppercaseToken(token: string): boolean {
  const cleaned = token.trim();
  if (!LETTERS_RE.test(cleaned)) return false;
  return (
    cleaned === cleaned.toLocaleUpperCase('fr-FR') &&
    cleaned !== cleaned.toLocaleLowerCase('fr-FR')
  );
}

export function isSystemMemberPlaceholder(value?: string | null): boolean {
  const trimmed = (value || '').trim();
  if (!trimmed) return true;
  if (SYSTEM_PLACEHOLDER_EXACT.has(trimmed.toLowerCase())) return true;
  if (/^Membre\s*\([a-zA-Z0-9_-]+\)$/i.test(trimmed)) return true;
  return false;
}

export function formatFirstLastDisplayName(
  firstName?: string | null,
  lastName?: string | null
): string {
  const first = (firstName || '').trim().slice(0, 80);
  const last = (lastName || '').trim().slice(0, 80);
  const upperLast = last ? last.toLocaleUpperCase('fr-FR') : '';

  if (first && upperLast) {
    return `${first} ${upperLast}`.trim().slice(0, 120);
  }
  if (first) return first.slice(0, 120);
  if (upperLast) return upperLast.slice(0, 120);
  return '';
}

export function splitMemberNameParts(
  input: MemberNameLike | string | null | undefined
): { firstName: string; lastName: string } {
  if (input && typeof input === 'object') {
    const explicitFirst = (input.firstName || '').trim().slice(0, 80);
    const explicitLast = (input.lastName || '').trim().slice(0, 80);
    if (explicitFirst || explicitLast) {
      return { firstName: explicitFirst, lastName: explicitLast };
    }
  }

  const raw = (typeof input === 'string' ? input : input?.displayName || '').trim();
  if (!raw || isSystemMemberPlaceholder(raw) || raw.includes('@')) {
    return { firstName: raw, lastName: '' };
  }

  const parts = raw.split(/\s+/).filter(Boolean);
  if (parts.length <= 1) {
    return { firstName: raw, lastName: '' };
  }

  const firstToken = parts[0];
  const lastToken = parts[parts.length - 1];

  // Already formatted as "Prénom NOM" (e.g. "Kevin RIVERA" or "Jean-Luc DE LA FONTAINE" -> single uppercase surname)
  if (isAllUppercaseToken(lastToken) && !isAllUppercaseToken(firstToken)) {
    return {
      firstName: parts.slice(0, -1).join(' ').slice(0, 80),
      lastName: lastToken.slice(0, 80)
    };
  }

  // Legacy email signup format stored as "Nom Prénom" -> invert to "Prénom NOM"
  return {
    firstName: parts.slice(1).join(' ').slice(0, 80),
    lastName: firstToken.slice(0, 80)
  };
}

export function formatMemberDisplayName(
  input: MemberNameLike | string | null | undefined,
  fallback = 'Membre'
): string {
  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (!trimmed) return fallback;
    if (isSystemMemberPlaceholder(trimmed) || trimmed.includes('@')) {
      return trimmed.slice(0, 120);
    }
    const { firstName, lastName } = splitMemberNameParts(trimmed);
    return formatFirstLastDisplayName(firstName, lastName) || fallback;
  }

  if (input && typeof input === 'object') {
    const explicitFirst = (input.firstName || '').trim();
    const explicitLast = (input.lastName || '').trim();
    if (explicitFirst || explicitLast) {
      return formatFirstLastDisplayName(explicitFirst, explicitLast) || fallback;
    }

    const raw = (input.displayName || '').trim();
    if (raw) {
      if (isSystemMemberPlaceholder(raw) || raw.includes('@')) {
        return raw.slice(0, 120);
      }
      const { firstName, lastName } = splitMemberNameParts(raw);
      return formatFirstLastDisplayName(firstName, lastName) || fallback;
    }

    const email = (input.email || '').trim();
    if (email) return email.slice(0, 120);
  }

  return fallback;
}

export function resolveMemberDisplayNameByUid(
  uid: string | null | undefined,
  usersByUid: Map<string, MemberNameLike> | undefined,
  storedName?: string | null,
  fallback = 'Membre'
): string {
  if (uid) {
    const user = usersByUid?.get(uid);
    if (user) {
      return formatMemberDisplayName(user, fallback);
    }
    return formatMemberDisplayName(storedName, fallback);
  }
  const cleanStored = (storedName || '').trim();
  return cleanStored ? cleanStored.slice(0, 120) : fallback;
}

export function compareMembersByFirstName(
  a: MemberNameLike,
  b: MemberNameLike
): number {
  const nameA = formatMemberDisplayName(a, a.email || '');
  const nameB = formatMemberDisplayName(b, b.email || '');
  return nameA.localeCompare(nameB, 'fr', { sensitivity: 'base' });
}
