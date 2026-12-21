export const PHONE_MAX_LENGTH = 32;
export const PHONE_PATTERN_SOURCE = '^[0-9+().\\s\\-]*$';
export const PHONE_REGEX = new RegExp(PHONE_PATTERN_SOURCE);

export function sanitizePhoneInput(raw: string | null | undefined): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/\s+/g, ' ').trim().slice(0, PHONE_MAX_LENGTH);
}

export function extractPhoneDigits(phone: string | null | undefined): string {
  if (typeof phone !== 'string') return '';
  return phone.replace(/\D/g, '');
}

export function validatePhoneInput(raw: string | null | undefined): string | null {
  const cleaned = sanitizePhoneInput(raw);
  if (!cleaned) return null;
  if (cleaned.length > PHONE_MAX_LENGTH) {
    return `Le numéro ne peut pas dépasser ${PHONE_MAX_LENGTH} caractères.`;
  }
  if (!PHONE_REGEX.test(cleaned)) {
    return 'Utilisez uniquement des chiffres et les symboles + ( ) - . espace.';
  }
  const digits = extractPhoneDigits(cleaned);
  if (digits.length < 7 || digits.length > 15) {
    return 'Veuillez saisir un numéro valide (7 à 15 chiffres).';
  }
  return null;
}

export function buildTelHref(phone: string | null | undefined): string | null {
  const cleaned = sanitizePhoneInput(phone);
  if (!cleaned || !PHONE_REGEX.test(cleaned)) return null;
  const digits = extractPhoneDigits(cleaned);
  if (digits.length < 7 || digits.length > 15) return null;
  const prefix = cleaned.startsWith('+') ? '+' : '';
  return `tel:${prefix}${digits}`;
}

export function buildWhatsAppHref(
  phone: string | null | undefined,
  text?: string
): string | null {
  const cleaned = sanitizePhoneInput(phone);
  if (!cleaned || !PHONE_REGEX.test(cleaned)) return null;
  let digits = extractPhoneDigits(cleaned);
  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }
  // Convert French 10-digit national numbers (06/07/etc.) to international E.164 digits for wa.me
  if (!cleaned.startsWith('+') && /^0[1-9]\d{8}$/.test(digits)) {
    digits = `33${digits.slice(1)}`;
  }
  if (digits.length < 7 || digits.length > 15) return null;
  const trimmedText = typeof text === 'string' ? text.trim() : '';
  return trimmedText
    ? `https://wa.me/${digits}?text=${encodeURIComponent(trimmedText)}`
    : `https://wa.me/${digits}`;
}
