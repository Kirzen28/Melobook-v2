import { VocalGender, VocalProfile } from '../types';
import { NOTE_NAMES_ANGLO, NOTE_NAMES_LATIN } from './pianoAudio';

export interface VoiceTypeDefinition {
  id: string;
  label: string;
  gender: VocalGender;
  lowMidi: number;
  highMidi: number;
  rangeLabel: string;
  description: string;
  defaultRoleName: string;
}

export const VOICE_TYPE_DEFINITIONS: VoiceTypeDefinition[] = [
  {
    id: 'bass',
    label: 'Basse',
    gender: 'male',
    lowMidi: 40, // E2
    highMidi: 64, // E4
    rangeLabel: 'Mi2 – Mi4',
    description: 'Voix masculine la plus grave, ample et profonde.',
    defaultRoleName: 'Basse'
  },
  {
    id: 'baritone',
    label: 'Baryton',
    gender: 'male',
    lowMidi: 43, // G2
    highMidi: 67, // G4
    rangeLabel: 'Sol2 – Sol4',
    description: 'Voix masculine médium, polyvalente et chaleureuse.',
    defaultRoleName: 'Baryton'
  },
  {
    id: 'tenor',
    label: 'Ténor',
    gender: 'male',
    lowMidi: 48, // C3
    highMidi: 72, // C5
    rangeLabel: 'Do3 – Do5',
    description: 'Voix masculine la plus aiguë et lumineuse.',
    defaultRoleName: 'Ténor'
  },
  {
    id: 'alto',
    label: 'Alto',
    gender: 'female',
    lowMidi: 53, // F3
    highMidi: 77, // F5
    rangeLabel: 'Fa3 – Fa5',
    description: 'Voix féminine grave, riche dans le registre médium-bas.',
    defaultRoleName: 'Alto'
  },
  {
    id: 'mezzo',
    label: 'Mezzo-soprano',
    gender: 'female',
    lowMidi: 57, // A3
    highMidi: 81, // A5
    rangeLabel: 'La3 – La5',
    description: 'Voix féminine intermédiaire, équilibrée sur tout le registre.',
    defaultRoleName: 'Mezzo-soprano'
  },
  {
    id: 'soprano',
    label: 'Soprano',
    gender: 'female',
    lowMidi: 60, // C4
    highMidi: 84, // C6
    rangeLabel: 'Do4 – Do6',
    description: 'Voix féminine la plus aiguë, claire et aérienne.',
    defaultRoleName: 'Soprano'
  }
];

export const DEFAULT_PIANO_OCTAVE_BY_GENDER: Record<VocalGender, number> = {
  male: 2, // C2..B4 (3 octaves cover E2 to B4)
  female: 3 // C3..B5 (3 octaves cover C3 to B5)
};

export const MIN_VOCAL_MIDI = 24; // C1
export const MAX_VOCAL_MIDI = 108; // C8

export function clampMidi(midi: number): number {
  return Math.max(MIN_VOCAL_MIDI, Math.min(MAX_VOCAL_MIDI, Math.round(midi)));
}

export function formatMidiNoteAnglo(midi: number): string {
  const safe = clampMidi(midi);
  const pc = ((safe % 12) + 12) % 12;
  const oct = Math.floor(safe / 12) - 1;
  return `${NOTE_NAMES_ANGLO[pc]}${oct}`;
}

export function formatMidiNoteLatin(midi: number): string {
  const safe = clampMidi(midi);
  const pc = ((safe % 12) + 12) % 12;
  const oct = Math.floor(safe / 12) - 1;
  return `${NOTE_NAMES_LATIN[pc]}${oct}`;
}

export function formatMidiNoteBilingual(midi: number): string {
  return `${formatMidiNoteLatin(midi)} (${formatMidiNoteAnglo(midi)})`;
}

export interface DetectedPitchInfo {
  midi: number;
  cents: number;
  freq: number;
  anglo: string;
  latin: string;
}

export function freqToDetectedPitch(freq: number, a4Reference = 440): DetectedPitchInfo | null {
  if (!Number.isFinite(freq) || freq < 55 || freq > 1200) return null;
  const semitonesFromA4 = 12 * Math.log2(freq / a4Reference);
  const midi = clampMidi(Math.round(semitonesFromA4) + 69);
  const targetFreq = a4Reference * Math.pow(2, (midi - 69) / 12);
  const cents = Math.round(1200 * Math.log2(freq / targetFreq));
  return {
    midi,
    cents: Math.max(-50, Math.min(50, cents)),
    freq: Math.round(freq * 10) / 10,
    anglo: formatMidiNoteAnglo(midi),
    latin: formatMidiNoteLatin(midi)
  };
}

// Autocorrelation pitch detector tuned for human singing voice (60 Hz - 1100 Hz)
export function autoCorrelateVocalPitch(buffer: Float32Array, sampleRate: number): number {
  const size = buffer.length;
  if (size < 64 || !Number.isFinite(sampleRate) || sampleRate <= 0) return -1;

  let sumSq = 0;
  for (let i = 0; i < size; i++) {
    sumSq += buffer[i] * buffer[i];
  }
  const rms = Math.sqrt(sumSq / size);
  if (rms < 0.015) return -1;

  let r1 = 0;
  let r2 = size - 1;
  const threshold = 0.2;
  for (let i = 0; i < size / 2; i++) {
    if (Math.abs(buffer[i]) < threshold) {
      r1 = i;
      break;
    }
  }
  for (let i = 1; i < size / 2; i++) {
    if (Math.abs(buffer[size - i]) < threshold) {
      r2 = size - i;
      break;
    }
  }

  const trimmed = buffer.slice(r1, r2);
  const n = trimmed.length;
  if (n < 32) return -1;

  const c = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let acc = 0;
    for (let j = 0; j < n - i; j++) {
      acc += trimmed[j] * trimmed[j + i];
    }
    c[i] = acc;
  }

  let d = 0;
  while (d < n - 1 && c[d] > c[d + 1]) d++;

  let maxVal = -1;
  let maxPos = -1;
  for (let i = d; i < n; i++) {
    if (c[i] > maxVal) {
      maxVal = c[i];
      maxPos = i;
    }
  }
  if (maxPos <= 0 || maxVal <= 0 || c[0] <= 0 || maxVal / c[0] < 0.35) {
    return -1;
  }

  let t0 = maxPos;
  const x1 = c[t0 - 1] || 0;
  const x2 = c[t0];
  const x3 = c[t0 + 1] || 0;
  const a = (x1 + x3 - 2 * x2) / 2;
  const b = (x3 - x1) / 2;
  if (a !== 0) {
    t0 = t0 - b / (2 * a);
  }

  const freq = sampleRate / t0;
  return freq >= 60 && freq <= 1100 ? freq : -1;
}

export interface VocalClassificationResult {
  voiceType: string;
  matchedRoleLabel: string;
  description: string;
  standardRangeLabel: string;
  spanSemitones: number | null;
  isComplete: boolean;
}

export function classifyVocalRange(
  gender: VocalGender,
  lowestMidi: number | null,
  highestMidi: number | null
): VocalClassificationResult | null {
  const candidates = VOICE_TYPE_DEFINITIONS.filter(v => v.gender === gender);
  const hasLow = typeof lowestMidi === 'number' && Number.isFinite(lowestMidi);
  const hasHigh = typeof highestMidi === 'number' && Number.isFinite(highestMidi);

  if (!hasLow && !hasHigh) return null;

  const low = hasLow ? clampMidi(lowestMidi as number) : null;
  const high = hasHigh ? clampMidi(highestMidi as number) : null;

  let chosen: VoiceTypeDefinition = candidates[1];

  if (low !== null && high !== null) {
    let bestScore = Infinity;
    for (const cand of candidates) {
      // Weight chest-voice lowest note slightly more as a primary tessitura anchor
      const score = Math.abs(low - cand.lowMidi) * 1.15 + Math.abs(high - cand.highMidi);
      if (score < bestScore) {
        bestScore = score;
        chosen = cand;
      }
    }
  } else if (low !== null) {
    if (gender === 'male') {
      chosen = low <= 41 ? candidates[0] : low <= 46 ? candidates[1] : candidates[2];
    } else {
      chosen = low <= 55 ? candidates[0] : low <= 58 ? candidates[1] : candidates[2];
    }
  } else if (high !== null) {
    if (gender === 'male') {
      chosen = high <= 64 ? candidates[0] : high <= 68 ? candidates[1] : candidates[2];
    } else {
      chosen = high <= 76 ? candidates[0] : high <= 80 ? candidates[1] : candidates[2];
    }
  }

  return {
    voiceType: chosen.label,
    matchedRoleLabel: chosen.defaultRoleName,
    description: chosen.description,
    standardRangeLabel: chosen.rangeLabel,
    spanSemitones: low !== null && high !== null && high >= low ? high - low : null,
    isComplete: low !== null && high !== null
  };
}

export function buildVocalProfile(
  gender: VocalGender,
  lowestMidi: number | null,
  highestMidi: number | null
): VocalProfile | null {
  const safeLow = typeof lowestMidi === 'number' && Number.isFinite(lowestMidi) ? clampMidi(lowestMidi) : null;
  const safeHigh = typeof highestMidi === 'number' && Number.isFinite(highestMidi) ? clampMidi(highestMidi) : null;

  if (safeLow === null && safeHigh === null) return null;

  const normalizedLow = safeLow !== null && safeHigh !== null && safeLow > safeHigh ? safeHigh : safeLow;
  const normalizedHigh = safeLow !== null && safeHigh !== null && safeLow > safeHigh ? safeLow : safeHigh;

  const classification = classifyVocalRange(gender, normalizedLow, normalizedHigh);
  if (!classification) return null;

  return {
    gender,
    lowestMidi: normalizedLow,
    lowestNote: normalizedLow !== null ? formatMidiNoteLatin(normalizedLow) : null,
    highestMidi: normalizedHigh,
    highestNote: normalizedHigh !== null ? formatMidiNoteLatin(normalizedHigh) : null,
    voiceType: classification.voiceType.slice(0, 40)
  };
}

export const STANDARD_TESSITURAS: readonly string[] = [
  'Soprano',
  'Mezzo-soprano',
  'Alto',
  'Ténor',
  'Baryton',
  'Basse'
];

const TESSITURA_LOOKUP: Record<string, string> = {
  soprano: 'Soprano',
  'mezzo-soprano': 'Mezzo-soprano',
  'mezzo soprano': 'Mezzo-soprano',
  mezzo: 'Mezzo-soprano',
  alto: 'Alto',
  tenor: 'Ténor',
  baryton: 'Baryton',
  baritone: 'Baryton',
  basse: 'Basse'
};

function normalizeTessituraKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

export function normalizeTessituraName(raw: string): string | null {
  if (typeof raw !== 'string') return null;
  const key = normalizeTessituraKey(raw);
  return TESSITURA_LOOKUP[key] || null;
}

export function isStandardTessitura(raw: string): boolean {
  return normalizeTessituraName(raw) !== null;
}

export function inferGenderFromVoiceType(voiceType: string): VocalGender | null {
  const canonical = normalizeTessituraName(voiceType) || voiceType.trim();
  const def = VOICE_TYPE_DEFINITIONS.find(v => v.label.toLowerCase() === canonical.toLowerCase());
  return def ? def.gender : null;
}

export function buildManualVocalProfile(
  voiceType: string,
  existingProfile?: VocalProfile | null
): VocalProfile | null {
  if (typeof voiceType !== 'string') return null;
  const trimmed = voiceType.trim().slice(0, 40);
  if (!trimmed) return null;
  const canonical = (normalizeTessituraName(trimmed) || trimmed).slice(0, 40);

  const existingCanonical = existingProfile?.voiceType
    ? (normalizeTessituraName(existingProfile.voiceType) || existingProfile.voiceType.trim())
    : '';
  const sameVoiceType = existingCanonical.toLowerCase() === canonical.toLowerCase();

  if (
    sameVoiceType &&
    existingProfile &&
    (existingProfile.lowestMidi !== null || existingProfile.highestMidi !== null)
  ) {
    return {
      gender: existingProfile.gender ?? inferGenderFromVoiceType(canonical),
      lowestMidi: existingProfile.lowestMidi,
      lowestNote: existingProfile.lowestNote,
      highestMidi: existingProfile.highestMidi,
      highestNote: existingProfile.highestNote,
      voiceType: canonical
    };
  }

  return {
    gender: inferGenderFromVoiceType(canonical),
    lowestMidi: null,
    lowestNote: null,
    highestMidi: null,
    highestNote: null,
    voiceType: canonical
  };
}

export function sanitizeVocalProfile(raw: unknown): VocalProfile | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const rawGender: VocalGender | null =
    obj.gender === 'male' || obj.gender === 'female' ? obj.gender : null;

  const lowestMidi =
    typeof obj.lowestMidi === 'number' && Number.isFinite(obj.lowestMidi)
      ? clampMidi(obj.lowestMidi)
      : null;
  const highestMidi =
    typeof obj.highestMidi === 'number' && Number.isFinite(obj.highestMidi)
      ? clampMidi(obj.highestMidi)
      : null;

  if (lowestMidi !== null && highestMidi !== null && highestMidi < lowestMidi) return null;

  const lowestNote =
    lowestMidi !== null
      ? (typeof obj.lowestNote === 'string' && obj.lowestNote.trim()
          ? obj.lowestNote.trim().slice(0, 16)
          : formatMidiNoteLatin(lowestMidi))
      : null;
  const highestNote =
    highestMidi !== null
      ? (typeof obj.highestNote === 'string' && obj.highestNote.trim()
          ? obj.highestNote.trim().slice(0, 16)
          : formatMidiNoteLatin(highestMidi))
      : null;

  const rawVoiceType =
    typeof obj.voiceType === 'string' && obj.voiceType.trim()
      ? obj.voiceType.trim().slice(0, 40)
      : '';
  const canonicalVoiceType = rawVoiceType
    ? (normalizeTessituraName(rawVoiceType) || rawVoiceType).slice(0, 40)
    : '';

  const fallbackClass =
    !canonicalVoiceType && rawGender && (lowestMidi !== null || highestMidi !== null)
      ? classifyVocalRange(rawGender, lowestMidi, highestMidi)
      : null;
  const voiceType = canonicalVoiceType || fallbackClass?.voiceType || '';

  if (!voiceType) return null;

  return {
    gender: rawGender ?? inferGenderFromVoiceType(voiceType),
    lowestMidi,
    lowestNote,
    highestMidi,
    highestNote,
    voiceType
  };
}

export function splitLegacyVocalRolesAndTessitura(
  rawVocalRoles: unknown,
  rawVocalProfile?: unknown
): { vocalRoles: string[]; vocalProfile: VocalProfile | null; migrated: boolean } {
  const existingProfile = sanitizeVocalProfile(rawVocalProfile);
  if (!Array.isArray(rawVocalRoles)) {
    return { vocalRoles: [], vocalProfile: existingProfile, migrated: false };
  }

  const seenRoles = new Set<string>();
  const cleanRoles: string[] = [];
  const extractedTessituras: string[] = [];

  for (const entry of rawVocalRoles) {
    if (typeof entry !== 'string') continue;
    const trimmed = entry.trim().slice(0, 80);
    if (!trimmed) continue;

    const tessitura = normalizeTessituraName(trimmed);
    if (tessitura) {
      extractedTessituras.push(tessitura);
      continue;
    }

    const key = trimmed.toLowerCase();
    if (seenRoles.has(key)) continue;
    seenRoles.add(key);
    cleanRoles.push(trimmed);
    if (cleanRoles.length >= 10) break;
  }

  const migrated = extractedTessituras.length > 0;
  const nextProfile =
    existingProfile ||
    (extractedTessituras.length > 0 ? buildManualVocalProfile(extractedTessituras[0], null) : null);

  return {
    vocalRoles: cleanRoles,
    vocalProfile: nextProfile,
    migrated
  };
}

export function formatVocalRangeSpan(profile: VocalProfile | null | undefined): string {
  if (!profile) return '';
  if (profile.lowestNote && profile.highestNote) {
    return `${profile.lowestNote} – ${profile.highestNote}`;
  }
  if (profile.lowestNote) {
    return `Dès ${profile.lowestNote}`;
  }
  if (profile.highestNote) {
    return `Jusqu'à ${profile.highestNote}`;
  }
  return '';
}

export function formatVocalProfileSummary(profile: VocalProfile | null | undefined): string {
  if (!profile) return '';
  const genderLabel = profile.gender === 'female' ? 'Femme' : profile.gender === 'male' ? 'Homme' : '';
  const rangeSpan = formatVocalRangeSpan(profile);
  return [profile.voiceType, rangeSpan, genderLabel].filter(Boolean).join(' · ');
}
