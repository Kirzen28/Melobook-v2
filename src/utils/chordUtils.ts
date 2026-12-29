import { ChordProParser, Song as ChordSheetSong, Paragraph, Line, ChordLyricsPair } from 'chordsheetjs';
import { NotationSystem } from '../types';

export const CHROMATIC_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const CHROMATIC_FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

export const LATIN_NOTES: Record<string, string> = {
  'C': 'Do',
  'C#': 'Do#',
  'Db': 'Réb',
  'D': 'Ré',
  'D#': 'Ré#',
  'Eb': 'Mib',
  'E': 'Mi',
  'F': 'Fa',
  'F#': 'Fa#',
  'Gb': 'Solb',
  'G': 'Sol',
  'G#': 'Sol#',
  'Ab': 'Lab',
  'A': 'La',
  'A#': 'La#',
  'Bb': 'Sib',
  'B': 'Si',
  'H': 'Si'
};

// Transpose a single note root (e.g. "C#" or "Bb")
export function transposeNote(note: string, semitones: number, preferFlats = false): string {
  if (semitones === 0) return note;

  // Normalize semitones to 0..11
  const shift = ((semitones % 12) + 12) % 12;

  let index = CHROMATIC_SHARP.indexOf(note);
  if (index === -1) {
    index = CHROMATIC_FLAT.indexOf(note);
  }
  if (index === -1) return note;

  const newIndex = (index + shift) % 12;
  return preferFlats ? CHROMATIC_FLAT[newIndex] : CHROMATIC_SHARP[newIndex];
}

// Removes inline ChordPro brackets like [G], [Am7/C], [*cue] and collapses extra horizontal spaces.
export function stripBracketedChords(text: string): string {
  return text.replace(/\[[^\]]*\]/g, '').replace(/[ \t]+/g, ' ').trim();
}

export const NOTATION_SYSTEM_OPTIONS: Array<{ value: NotationSystem; label: string }> = [
  { value: 'standard', label: 'Américain (A B C)' },
  { value: 'latin', label: 'Latin (Do Ré Mi)' },
  { value: 'roman', label: 'Romain (I ii IV V)' },
  { value: 'nashville', label: 'Nashville (1 2m 4 5)' }
];

const ROMAN_UPPER = ['I', 'bII', 'II', 'bIII', 'III', 'IV', '#IV', 'V', 'bVI', 'VI', 'bVII', 'VII'];
const ROMAN_LOWER = ['i', 'bii', 'ii', 'biii', 'iii', 'iv', '#iv', 'v', 'bvi', 'vi', 'bvii', 'vii'];
const NASHVILLE_DEGREES = ['1', 'b2', '2', 'b3', '3', '4', '#4', '5', 'b6', '6', 'b7', '7'];

function getNoteIndex(note: string): number {
  let idx = CHROMATIC_SHARP.indexOf(note);
  if (idx === -1) idx = CHROMATIC_FLAT.indexOf(note);
  return idx;
}

// Resolves a key string (e.g. "G", "Eb", "Am") to its major tonic semitone index (minor keys use relative major)
function resolveMajorTonicIndex(keyContext?: string): number | null {
  if (!keyContext || !keyContext.trim()) return null;
  const match = keyContext.trim().match(/^([A-Ga-g][#b]?)(.*)$/);
  if (!match) return null;
  const root = match[1].charAt(0).toUpperCase() + (match[1].length > 1 ? match[1].charAt(1) : '');
  const idx = getNoteIndex(root);
  if (idx === -1) return null;
  const rest = match[2].trim();
  const isMinorKey = /^(?:m(?!aj)|min|-)/i.test(rest);
  return isMinorKey ? (idx + 3) % 12 : idx;
}

function formatDegreeChord(
  transposedRoot: string,
  extension: string,
  notation: 'roman' | 'nashville',
  tonicIndex: number,
  isBassNote = false
): string {
  const rootIdx = getNoteIndex(transposedRoot);
  if (rootIdx === -1) return `${transposedRoot}${extension}`;
  const interval = ((rootIdx - tonicIndex) % 12 + 12) % 12;

  if (notation === 'nashville') {
    return `${NASHVILLE_DEGREES[interval]}${extension}`;
  }

  if (isBassNote) {
    return `${ROMAN_UPPER[interval]}${extension}`;
  }

  const dimMatch = extension.match(/^(?:dim|°|o(?![a-z]))(.*)$/i);
  if (dimMatch) {
    return `${ROMAN_LOWER[interval]}°${dimMatch[1]}`;
  }

  const halfDimMatch = extension.match(/^ø(.*)$/);
  if (halfDimMatch) {
    return `${ROMAN_LOWER[interval]}ø${halfDimMatch[1]}`;
  }

  const minorMatch = extension.match(/^(?:m(?!aj)|min|-)(.*)$/i);
  if (minorMatch) {
    return `${ROMAN_LOWER[interval]}${minorMatch[1]}`;
  }

  return `${ROMAN_UPPER[interval]}${extension}`;
}

// Transpose a full chord like "F#m7/C#", "Dsus4", "G/B", "Ab(add9)"
// Optional keyContext (key matching the transposed chord) enables Roman & Nashville numeral formatting.
export function transposeChord(
  chordString: string,
  semitones: number,
  notation: NotationSystem = 'standard',
  keyContext?: string,
  isBassNote = false
): string {
  if (!chordString || !chordString.trim()) return '';

  // Handle slash chords like "G/B"
  if (chordString.includes('/')) {
    const parts = chordString.split('/');
    const main = transposeChord(parts[0], semitones, notation, keyContext, false);
    const bass = transposeChord(parts[1], semitones, notation, keyContext, true);
    return `${main}/${bass}`;
  }

  // Regex to match Root note (A-G with optional # or b) + extension
  const match = chordString.match(/^([A-Ga-g][#b]?)(.*)$/);
  if (!match) return chordString;

  const rawRoot = match[1].charAt(0).toUpperCase() + (match[1].length > 1 ? match[1].charAt(1) : '');
  const extension = match[2];

  const preferFlats = rawRoot.includes('b') || rawRoot === 'F';
  const transposedRoot = transposeNote(rawRoot, semitones, preferFlats);

  if (notation === 'latin') {
    const latinRoot = LATIN_NOTES[transposedRoot] || transposedRoot;
    return `${latinRoot}${extension}`;
  }

  if (notation === 'roman' || notation === 'nashville') {
    const tonicIndex = resolveMajorTonicIndex(keyContext);
    if (tonicIndex !== null) {
      return formatDegreeChord(transposedRoot, extension, notation, tonicIndex, isBassNote);
    }
  }

  return `${transposedRoot}${extension}`;
}

// Calculate semitone distance from oldKey to newKey (e.g. from "C" to "D" -> 2 semitones)
export function getSemitoneDifference(fromKey: string, toKey: string): number {
  if (!fromKey || !toKey) return 0;

  // Extract root notes
  const getRoot = (k: string) => {
    const m = k.match(/^([A-Ga-g][#b]?)/);
    return m ? m[1].charAt(0).toUpperCase() + (m[1].length > 1 ? m[1].charAt(1) : '') : 'C';
  };

  const fromRoot = getRoot(fromKey);
  const toRoot = getRoot(toKey);

  const getIdx = (r: string) => {
    let idx = CHROMATIC_SHARP.indexOf(r);
    if (idx === -1) idx = CHROMATIC_FLAT.indexOf(r);
    return idx !== -1 ? idx : 0;
  };

  const fromIdx = getIdx(fromRoot);
  const toIdx = getIdx(toRoot);

  let diff = (toIdx - fromIdx) % 12;
  if (diff < 0) diff += 12;
  return diff;
}

// Transpose all chords and key directive in raw ChordPro text
export function transposeChordProText(
  chordProText: string, 
  semitones: number, 
  notation: NotationSystem = 'standard',
  explicitTargetKey?: string
): string {
  if (!chordProText) return chordProText;
  if (semitones === 0 && !explicitTargetKey) return chordProText;

  let hasHeaderKeyDirective = false;
  let inTabBlock = false;
  let inGridBlock = false;
  const lines = chordProText.split('\n');
  const transposedLines = lines.map(line => {
    const trimmed = line.trim();

    if (trimmed.startsWith('#')) {
      return line;
    }

    // Check for directives {...}
    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      const directive = trimmed.slice(1, -1).trim();
      const colonIndex = directive.indexOf(':');
      const rawTag = (colonIndex !== -1 ? directive.slice(0, colonIndex) : directive).trim();
      const tag = rawTag.toLowerCase();
      const value = colonIndex !== -1 ? directive.slice(colonIndex + 1).trim() : '';

      if (tag === 'start_of_tab' || tag === 'sot') inTabBlock = true;
      else if (tag === 'end_of_tab' || tag === 'eot') inTabBlock = false;
      else if (tag === 'start_of_grid' || tag === 'sog') inGridBlock = true;
      else if (tag === 'end_of_grid' || tag === 'eog') inGridBlock = false;

      if (colonIndex !== -1 && (tag === 'key' || tag === 'k')) {
        if (!hasHeaderKeyDirective && explicitTargetKey) {
          hasHeaderKeyDirective = true;
          return `{${rawTag}: ${explicitTargetKey}}`;
        }
        hasHeaderKeyDirective = true;
        const finalKey = semitones !== 0 ? transposeChord(value, semitones, notation) : value;
        return `{${rawTag}: ${finalKey}}`;
      }
      return line;
    }

    if (semitones === 0 || inTabBlock) return line;

    if (inGridBlock) {
      // Do not transpose strumming pattern rows (e.g. | d . d u | where 'd' is downstroke, not D chord)
      if (isStrumGridRow(line)) return line;
      // Transpose standalone chord tokens inside grid bars while preserving |:, :|, |, ., /, -, %
      return line.replace(/(^|[\s|:\[\]])([A-Ga-g][#b♯♭]?(?:maj|min|m|M|sus|add|dim|aug|[0-9]|\+|\-)*(?:\/[A-Ga-g][#b♯♭]?)?|(?:Do|Dó|Re|Ré|Mi|Fa|Fá|Sol|La|Lá|Si)[#b♯♭]?(?:maj|min|mineur|menor|m|M|sus|add|dim|aug|[0-9]|\+|\-)*(?:\/(?:Do|Dó|Re|Ré|Mi|Fa|Fá|Sol|La|Lá|Si|[A-Ga-g])[#b♯♭]?)?)(?=$|[\s|:\[\]])/g, (full, prefix, tok) => {
        return `${prefix}${transposeChord(tok, semitones, notation)}`;
      });
    }

    // Transpose chords in brackets [Chord], leaving inline annotations [*text] intact
    return line.replace(/\[(.*?)\]/g, (_, chordContent) => {
      const trimmedChord = chordContent.trim();
      if (!trimmedChord) return '[]';
      if (trimmedChord.startsWith('*')) return `[${trimmedChord}]`;
      const transposed = transposeChord(trimmedChord, semitones, notation);
      return `[${transposed}]`;
    });
  });

  // If no {key: ...} existed but we have an explicitTargetKey, insert it
  if (!hasHeaderKeyDirective && explicitTargetKey) {
    let insertIndex = -1;
    for (let i = 0; i < transposedLines.length; i++) {
      const t = transposedLines[i].trim().toLowerCase();
      if (t.startsWith('{title:') || t.startsWith('{t:') || t.startsWith('{artist:') || t.startsWith('{a:') || t.startsWith('{album:')) {
        insertIndex = i + 1;
      }
    }
    if (insertIndex !== -1) {
      transposedLines.splice(insertIndex, 0, `{key: ${explicitTargetKey}}`);
    } else {
      transposedLines.unshift(`{key: ${explicitTargetKey}}`);
    }
  }

  return transposedLines.join('\n');
}

export type StrumStrokeType =
  | 'down'
  | 'down_accent'
  | 'up'
  | 'up_accent'
  | 'mute'
  | 'hold'
  | 'dot'
  | 'slash'
  | 'repeat_measure'
  | 'rest';

export interface StrumStep {
  type: StrumStrokeType;
  raw: string;
}

export interface GridShape {
  raw: string;
  lead?: number;
  barsPerLine?: number;
  beatsPerBar?: number;
  trail?: number;
}

export interface GridBar {
  repeatStart?: boolean;
  repeatEnd?: boolean;
  doubleBarStart?: boolean;
  doubleBarEnd?: boolean;
  beats: string[];
}

export interface ParsedItem {
  chord: string;
  lyrics: string;
  annotation?: string;
}

export interface ParsedLine {
  type: 'lyrics' | 'comment' | 'comment_italic' | 'comment_box' | 'empty' | 'section' | 'grid_row' | 'tab_row';
  sectionType?: string; // verse, chorus, bridge, tag, intro, outro, grid, tab...
  items: ParsedItem[];
  comment?: string;
  gridBars?: GridBar[];
  gridRaw?: string;
  gridPrefix?: string;
  gridSuffix?: string;
  isStrumRow?: boolean;
  tabText?: string;
}

export interface ParsedSection {
  title?: string;
  type: 'verse' | 'chorus' | 'bridge' | 'pre_chorus' | 'intro' | 'outro' | 'solo' | 'interlude' | 'instrumental' | 'tag' | 'finale' | 'grid' | 'tab' | 'general' | string;
  blockKind?: 'lyrics' | 'grid' | 'tab' | 'chorus_recall';
  vocals?: string[];
  vocal?: string;
  repeat?: number;
  key?: string;
  tempo?: number;
  timeSignature?: string;
  transposeOffset?: number;
  isChorusRecall?: boolean;
  isSectionRecall?: boolean;
  recallLabel?: string;
  recallType?: string;
  gridShape?: GridShape;
  hidden?: boolean;
  lines: ParsedLine[];
}

export interface ParsedSongData {
  title: string;
  artist: string;
  album?: string;
  key: string;
  hasExplicitKey?: boolean;
  tempo?: number;
  bpm?: number;
  timeSignature: string;
  duration?: string;
  capo: number;
  ccli?: string;
  copyright?: string;
  youtubeUrl?: string;
  audioUrl?: string;
  spotifyUrl?: string;
  sections: ParsedSection[];
  rawChordPro: string;
}

// Helper to get customized harmonic colors and styling for vocal arrangement badges
export function getVocalBadgeStyle(voc: string) {
  const lower = (voc || '').toLowerCase().trim();
  if (lower.includes('lead') || lower.includes('solo')) {
    return {
      bg: 'bg-amber-500/15 hover:bg-amber-500/25',
      border: 'border-amber-500/50 hover:border-amber-400',
      text: 'text-amber-300 hover:text-amber-200',
      icon: 'text-amber-400',
      badgeBg: '#78350f33',
      badgeBorder: '#f59e0b80',
      textColor: '#fcd34d'
    };
  }
  if (lower.includes('unisson') || lower.includes('unison')) {
    return {
      bg: 'bg-cyan-500/15 hover:bg-cyan-500/25',
      border: 'border-cyan-500/50 hover:border-cyan-400',
      text: 'text-cyan-300 hover:text-cyan-200',
      icon: 'text-cyan-400',
      badgeBg: '#08334433',
      badgeBorder: '#06b6d480',
      textColor: '#67e8f9'
    };
  }
  if (lower.includes('2')) {
    return {
      bg: 'bg-purple-500/15 hover:bg-purple-500/25',
      border: 'border-purple-500/50 hover:border-purple-400',
      text: 'text-purple-300 hover:text-purple-200',
      icon: 'text-purple-400',
      badgeBg: '#3b076433',
      badgeBorder: '#a855f780',
      textColor: '#d8b4fe'
    };
  }
  if (lower.includes('3')) {
    return {
      bg: 'bg-emerald-500/15 hover:bg-emerald-500/25',
      border: 'border-emerald-500/50 hover:border-emerald-400',
      text: 'text-emerald-300 hover:text-emerald-200',
      icon: 'text-emerald-400',
      badgeBg: '#022c2233',
      badgeBorder: '#10b98180',
      textColor: '#6ee7b7'
    };
  }
  if (lower.includes('soprano')) {
    return {
      bg: 'bg-pink-500/15 hover:bg-pink-500/25',
      border: 'border-pink-500/50 hover:border-pink-400',
      text: 'text-pink-300 hover:text-pink-200',
      icon: 'text-pink-400',
      badgeBg: '#50072433',
      badgeBorder: '#ec489980',
      textColor: '#f472b6'
    };
  }
  if (lower.includes('alto')) {
    return {
      bg: 'bg-orange-500/15 hover:bg-orange-500/25',
      border: 'border-orange-500/50 hover:border-orange-400',
      text: 'text-orange-300 hover:text-orange-200',
      icon: 'text-orange-400',
      badgeBg: '#43140733',
      badgeBorder: '#f9731680',
      textColor: '#fdba74'
    };
  }
  if (lower.includes('ténor') || lower.includes('tenor')) {
    return {
      bg: 'bg-sky-500/15 hover:bg-sky-500/25',
      border: 'border-sky-500/50 hover:border-sky-400',
      text: 'text-sky-300 hover:text-sky-200',
      icon: 'text-sky-400',
      badgeBg: '#082f4933',
      badgeBorder: '#0ea5e980',
      textColor: '#7dd3fc'
    };
  }
  if (lower.includes('basse') || lower.includes('bass')) {
    return {
      bg: 'bg-indigo-500/15 hover:bg-indigo-500/25',
      border: 'border-indigo-500/50 hover:border-indigo-400',
      text: 'text-indigo-300 hover:text-indigo-200',
      icon: 'text-indigo-400',
      badgeBg: '#1e1b4b33',
      badgeBorder: '#6366f180',
      textColor: '#a5b4fc'
    };
  }
  if (lower.includes('choeur') || lower.includes('chœur') || lower.includes('tous') || lower.includes('harmonie') || lower.includes('duo')) {
    return {
      bg: 'bg-violet-500/15 hover:bg-violet-500/25',
      border: 'border-violet-500/50 hover:border-violet-400',
      text: 'text-violet-300 hover:text-violet-200',
      icon: 'text-violet-400',
      badgeBg: '#2e106533',
      badgeBorder: '#8b5cf680',
      textColor: '#c4b5fd'
    };
  }
  return {
    bg: 'bg-teal-500/15 hover:bg-teal-500/25',
    border: 'border-teal-500/50 hover:border-teal-400',
    text: 'text-teal-300 hover:text-teal-200',
    icon: 'text-teal-400',
    badgeBg: '#042f2e33',
    badgeBorder: '#14b8a680',
    textColor: '#5eead4'
  };
}

export interface SectionMetaResult {
  cleanTitle: string;
  vocals: string[];
  vocal?: string;
  repeat: number;
}

// Helper to extract vocal arrangement and repetition tags from string
// e.g. "Refrain [x2, Unisson]", "Couplet 1 [x3]", "Refrain x2", "Pont [2x]"
export function extractVocalTag(input: string): SectionMetaResult {
  if (!input) return { cleanTitle: '', vocals: [], repeat: 1 };
  
  let clean = input.trim();
  let vocals: string[] = [];
  let repeat = 1;

  // 1. Check for brackets at end: e.g. "Refrain [x2, Unisson]" or "Couplet [x3]"
  const bracketMatch = clean.match(/^(.*?)\s*\[(.*?)\]\s*$/);
  if (bracketMatch) {
    clean = bracketMatch[1].trim();
    const bracketItems = bracketMatch[2].split(',').map(s => s.trim()).filter(Boolean);
    
    bracketItems.forEach(item => {
      const repMatch = item.match(/^x?\s*(\d+)\s*x?$/i);
      if (repMatch) {
        const parsedRep = parseInt(repMatch[1], 10);
        if (parsedRep > 0) repeat = parsedRep;
      } else {
        vocals.push(item);
      }
    });
  }

  // 2. Check for pipe: e.g. "Refrain | x2 | Unisson"
  if (clean.includes('|')) {
    const parts = clean.split('|').map(s => s.trim()).filter(Boolean);
    clean = parts[0];
    for (let i = 1; i < parts.length; i++) {
      const p = parts[i];
      const repMatch = p.match(/^x?\s*(\d+)\s*x?$/i);
      if (repMatch) {
        const parsedRep = parseInt(repMatch[1], 10);
        if (parsedRep > 0) repeat = parsedRep;
      } else {
        vocals.push(p);
      }
    }
  }

  // 3. Check for standalone x2, x3, 2x, 3x at end of title: e.g. "Couplet 1 x2", "Refrain 2x"
  const suffixRepMatch = clean.match(/^(.*?)\s+(?:x\s*(\d+)|(\d+)\s*x)\s*$/i);
  if (suffixRepMatch) {
    clean = suffixRepMatch[1].trim();
    const num = parseInt(suffixRepMatch[2] || suffixRepMatch[3], 10);
    if (num > 0) repeat = num;
  }

  return {
    cleanTitle: clean,
    vocals,
    vocal: vocals.length > 0 ? vocals.join(', ') : undefined,
    repeat: repeat || 1
  };
}

const START_SECTION_TAG_MAP: Record<string, { type: ParsedSection['type']; defaultTitle: string; blockKind?: ParsedSection['blockKind'] }> = {
  start_of_verse: { type: 'verse', defaultTitle: 'Couplet' },
  sov: { type: 'verse', defaultTitle: 'Couplet' },
  start_of_chorus: { type: 'chorus', defaultTitle: 'Refrain' },
  soc: { type: 'chorus', defaultTitle: 'Refrain' },
  start_of_bridge: { type: 'bridge', defaultTitle: 'Pont' },
  sob: { type: 'bridge', defaultTitle: 'Pont' },
  start_of_pre_chorus: { type: 'pre_chorus', defaultTitle: 'Pré refrain' },
  start_of_prechorus: { type: 'pre_chorus', defaultTitle: 'Pré refrain' },
  sopc: { type: 'pre_chorus', defaultTitle: 'Pré refrain' },
  start_of_intro: { type: 'intro', defaultTitle: 'Intro' },
  soi: { type: 'intro', defaultTitle: 'Intro' },
  start_of_outro: { type: 'outro', defaultTitle: 'Outro' },
  soo: { type: 'outro', defaultTitle: 'Outro' },
  start_of_solo: { type: 'solo', defaultTitle: 'Solo' },
  sos: { type: 'solo', defaultTitle: 'Solo' },
  start_of_interlude: { type: 'interlude', defaultTitle: 'Interlude' },
  start_of_instrumental: { type: 'instrumental', defaultTitle: 'Instrumental' },
  start_of_tag: { type: 'tag', defaultTitle: 'Tag' },
  sotag: { type: 'tag', defaultTitle: 'Tag' },
  start_of_finale: { type: 'finale', defaultTitle: 'Finale' },
  start_of_grid: { type: 'grid', defaultTitle: 'Grille', blockKind: 'grid' },
  sog: { type: 'grid', defaultTitle: 'Grille', blockKind: 'grid' },
  start_of_tab: { type: 'tab', defaultTitle: 'Tablature', blockKind: 'tab' },
  sot: { type: 'tab', defaultTitle: 'Tablature', blockKind: 'tab' },
  start_of_part: { type: 'general', defaultTitle: 'Section' },
  sop: { type: 'general', defaultTitle: 'Section' }
};

const END_SECTION_TAGS = new Set([
  'end_of_verse', 'eov',
  'end_of_chorus', 'eoc',
  'end_of_bridge', 'eob',
  'end_of_pre_chorus', 'end_of_prechorus', 'eopc',
  'end_of_intro', 'eoi',
  'end_of_outro', 'eoo',
  'end_of_solo', 'eos',
  'end_of_interlude',
  'end_of_instrumental',
  'end_of_tag', 'eotag',
  'end_of_finale',
  'end_of_grid', 'eog',
  'end_of_tab', 'eot',
  'end_of_part', 'eop'
]);

function isStartSectionTag(tag: string): boolean {
  return Boolean(START_SECTION_TAG_MAP[tag]) || tag.startsWith('start_of_');
}

function isEndSectionTag(tag: string): boolean {
  return END_SECTION_TAGS.has(tag) || tag.startsWith('end_of_');
}

export function isRecallDirectiveTag(tag: string): boolean {
  return tag === 'recall' || tag === 'section_recall' || tag === 'repeat_section';
}

export function detectSectionTypeFromTitle(title: string): { type: ParsedSection['type']; isKnown: boolean } {
  const lowerVal = (title || '').trim().toLowerCase();
  if (!lowerVal) return { type: 'general', isKnown: false };

  if (/^(?:pre[- ]?chorus|pr[ée][- ]?refrain|pc\d*|pr\d*)$/i.test(lowerVal) || lowerVal.includes('pré-refrain') || lowerVal.includes('pre-refrain') || lowerVal.includes('prerefrain') || lowerVal.includes('pre-chorus') || lowerVal.includes('prechorus') || lowerVal.includes('pré refrain')) {
    return { type: 'pre_chorus', isKnown: true };
  }
  if (/^(?:c\d+|r\d+|chorus|refrain)$/i.test(lowerVal) || lowerVal.includes('refrain') || lowerVal.includes('chorus')) {
    return { type: 'chorus', isKnown: true };
  }
  if (/^(?:v\d+|verse|couplet|strophe)$/i.test(lowerVal) || lowerVal.includes('couplet') || lowerVal.includes('verse') || lowerVal.includes('strophe')) {
    return { type: 'verse', isKnown: true };
  }
  if (/^(?:b\d+|p\d+|bridge|pont)$/i.test(lowerVal) || lowerVal.includes('pont') || lowerVal.includes('bridge')) {
    return { type: 'bridge', isKnown: true };
  }
  if (/^(?:in|intro\d*)$/i.test(lowerVal) || lowerVal.includes('intro')) {
    return { type: 'intro', isKnown: true };
  }
  if (/^(?:outro\d*|out|fin\d*|finale\d*)$/i.test(lowerVal) || lowerVal.includes('finale') || lowerVal.includes('outro') || lowerVal === 'fin') {
    return { type: 'outro', isKnown: true };
  }
  if (/^(?:s\d+|solo\d*)$/i.test(lowerVal) || lowerVal.includes('solo')) {
    return { type: 'solo', isKnown: true };
  }
  if (/^(?:int\d*|interlude\d*)$/i.test(lowerVal) || lowerVal.includes('interlude')) {
    return { type: 'interlude', isKnown: true };
  }
  if (/^(?:inst\d*|instrumental\d*|instru\d*)$/i.test(lowerVal) || lowerVal.includes('instru') || lowerVal.includes('instrumental')) {
    return { type: 'instrumental', isKnown: true };
  }
  if (/^(?:tag\d*|coda\d*|t\d*)$/i.test(lowerVal) || lowerVal.includes('tag') || lowerVal.includes('coda')) {
    return { type: 'tag', isKnown: true };
  }
  if (/^(?:grille|grid)\b/i.test(lowerVal)) {
    return { type: 'grid', isKnown: true };
  }
  if (/^(?:tab|tablature)\b/i.test(lowerVal)) {
    return { type: 'tab', isKnown: true };
  }
  return { type: title.trim(), isKnown: false };
}

/**
 * Parses ChordPro v6 attributes (e.g. label="Couplet 1" repeat="2") or legacy positional text
 */
export function parseChordProSectionValue(rawValue: string): {
  label: string;
  vocals: string[];
  vocal?: string;
  repeat?: number;
  type?: string;
  hidden?: boolean;
} {
  const trimmed = (rawValue || '').trim();
  if (!trimmed) return { label: '', vocals: [] };

  // Detect v6 key="val" or key='val' attributes
  const attrRegex = /([a-zA-Z_][a-zA-Z0-9_-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s]+))/g;
  let match: RegExpExecArray | null;
  let hasAttributes = false;
  let label = '';
  let repeat: number | undefined;
  let sectionType: string | undefined;
  let hidden: boolean | undefined;
  const vocals: string[] = [];

  while ((match = attrRegex.exec(trimmed)) !== null) {
    hasAttributes = true;
    const key = match[1].toLowerCase();
    const val = (match[2] ?? match[3] ?? match[4] ?? '').trim();
    if (key === 'label' || key === 'title' || key === 'name') {
      label = val;
    } else if (key === 'type' || key === 'kind') {
      sectionType = val;
    } else if (key === 'repeat' || key === 'rep') {
      const n = parseInt(val, 10);
      if (!isNaN(n) && n > 0) repeat = n;
    } else if (key === 'vocal' || key === 'vocals' || key === 'voix') {
      val.split(',').map(v => v.trim()).filter(Boolean).forEach(v => vocals.push(v));
    } else if (key === 'hidden' || key === 'hide' || key === 'masque') {
      if (/^(true|1|yes|oui)$/i.test(val)) hidden = true;
    }
  }

  if (hasAttributes) {
    const legacy = extractVocalTag(label);
    const mergedVocals = Array.from(new Set([...vocals, ...legacy.vocals]));
    return {
      label: legacy.cleanTitle || label,
      vocals: mergedVocals,
      vocal: mergedVocals.length > 0 ? mergedVocals.join(', ') : undefined,
      repeat: repeat || (legacy.repeat > 1 ? legacy.repeat : undefined),
      type: sectionType,
      ...(hidden ? { hidden: true } : {})
    };
  }

  const legacy = extractVocalTag(trimmed);
  return {
    label: legacy.cleanTitle,
    vocals: legacy.vocals,
    vocal: legacy.vocal,
    repeat: legacy.repeat > 1 ? legacy.repeat : undefined
  };
}

export function isChordGridToken(token: string): boolean {
  if (!token) return false;
  const clean = token.trim().replace(/^\[|\]$/g, '');
  if (!clean) return false;
  if (/^[A-Ga-g][#b♯♭]?(?:maj|min|m|M|sus|add|dim|aug|[0-9]|\+|\-)*(?:\/[A-Ga-g][#b♯♭]?)?$/.test(clean)) {
    return true;
  }
  return /^(?:Do|Dó|Re|Ré|Mi|Fa|Fá|Sol|La|Lá|Si)[#b♯♭]?(?:maj|min|mineur|menor|m|M|sus|add|dim|aug|[0-9]|\+|\-)*(?:\/(?:Do|Dó|Re|Ré|Mi|Fa|Fá|Sol|La|Lá|Si|[A-Ga-g])[#b♯♭]?)?$/i.test(clean);
}

/**
 * Parse a token inside a ChordPro {sog} grid bar into strumming steps, or null if not a strumming token.
 * Set allowSingleD=true when the row context is already confirmed to be a strumming row (disambiguating 'D' chord vs 'D' downstroke).
 */
export function parseStrumToken(token: string, allowSingleD = false): StrumStep[] | null {
  if (!token) return null;
  const clean = token.trim();
  if (!clean || clean === '|' || clean === '|:' || clean === ':|' || clean === '||' || clean === ':|:') {
    return null;
  }

  // Strictly validate allowed strumming characters and optional accent '>' after strokes
  if (!/^(?:[dDuUxX✕×↓↑vV^rR\-~_.\/]>?)+$/.test(clean)) {
    return null;
  }

  // Disambiguate single-character 'D'/'d' or chord-like 'D-' unless context allows D as downstroke
  if (!allowSingleD && (/^[dD]>?$/.test(clean) || /^D-$/.test(clean))) {
    return null;
  }

  const steps: StrumStep[] = [];
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const hasAccentModifier = clean[i + 1] === '>';
    if (ch === '>') continue;

    if (ch === 'D' || ch === 'V') {
      steps.push({ type: hasAccentModifier ? 'down_accent' : 'down', raw: ch + (hasAccentModifier ? '>' : '') });
    } else if (ch === 'd' || ch === '↓' || ch === 'v') {
      steps.push({ type: hasAccentModifier ? 'down_accent' : 'down', raw: ch + (hasAccentModifier ? '>' : '') });
    } else if (ch === 'U' || ch === '^') {
      steps.push({ type: hasAccentModifier ? 'up_accent' : 'up', raw: ch + (hasAccentModifier ? '>' : '') });
    } else if (ch === 'u' || ch === '↑') {
      steps.push({ type: hasAccentModifier ? 'up_accent' : 'up', raw: ch + (hasAccentModifier ? '>' : '') });
    } else if (ch === 'x' || ch === 'X' || ch === '✕' || ch === '×') {
      steps.push({ type: 'mute', raw: ch });
    } else if (ch === '-' || ch === '~' || ch === '_') {
      steps.push({ type: 'hold', raw: ch });
    } else if (ch === '.') {
      steps.push({ type: 'dot', raw: ch });
    } else if (ch === '/') {
      steps.push({ type: 'slash', raw: ch });
    } else if (ch === '%') {
      steps.push({ type: 'repeat_measure', raw: ch });
    } else if (ch === 'r' || ch === 'R') {
      steps.push({ type: 'rest', raw: ch });
    }
  }

  return steps.length > 0 ? steps : null;
}

const SHARED_BEAT_MARKERS = new Set(['.', '-', '~', '_', '/', '%']);

/**
 * Determine whether a raw {sog} grid row represents a strumming/rhythm pattern rather than chord bars.
 */
export function isStrumGridRow(rawLine: string, sectionTitle?: string): boolean {
  const { barBody } = extractGridMargins(rawLine);
  const tokens = barBody
    .replace(/:\|:/g, ' ')
    .replace(/\|:/g, ' ')
    .replace(/:\|/g, ' ')
    .replace(/\|\|/g, ' ')
    .replace(/\|/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (tokens.length === 0) return false;

  let hasUnambiguousStrum = false;
  let hasLowerDOrRest = false;
  let hasNonStrumChord = false;
  let allStrumOrShared = true;

  for (const tok of tokens) {
    if (SHARED_BEAT_MARKERS.has(tok)) continue;

    const strictStrum = parseStrumToken(tok, false);
    if (strictStrum && strictStrum.some(s => s.type !== 'dot' && s.type !== 'hold' && s.type !== 'slash' && s.type !== 'repeat_measure')) {
      hasUnambiguousStrum = true;
      continue;
    }

    if (/^[drR]>?$/.test(tok)) {
      hasLowerDOrRest = true;
      continue;
    }

    if (!parseStrumToken(tok, true)) {
      allStrumOrShared = false;
      if (isChordGridToken(tok)) {
        hasNonStrumChord = true;
      }
    }
  }

  if (hasUnambiguousStrum && !hasNonStrumChord) return true;
  if (hasLowerDOrRest && !hasNonStrumChord && allStrumOrShared) return true;
  if (
    allStrumOrShared &&
    !hasNonStrumChord &&
    sectionTitle &&
    /strum|rythm|rhythm|gratt|batt|groove/i.test(sectionTitle) &&
    tokens.some(t => !SHARED_BEAT_MARKERS.has(t))
  ) {
    return true;
  }

  return false;
}

/**
 * Parse ChordPro v6 {sog: ...} / {start_of_grid: ...} grid shape specs such as "4x4", "1+4x4+1", or shape="4x4".
 */
export function parseGridDirectiveHeader(rawValue: string): {
  sectionAttr: ReturnType<typeof parseChordProSectionValue>;
  gridShape?: GridShape;
} {
  const trimmed = (rawValue || '').trim();
  if (!trimmed) {
    return { sectionAttr: parseChordProSectionValue('') };
  }

  let gridShape: GridShape | undefined;
  let cleaned = trimmed;

  const shapeAttrMatch = cleaned.match(/\bshape\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s]+))/i);
  const shapeRegex = /^(?:(\d+)\+)?(\d+)(?:x(\d+))?(?:\+(\d+))?$/i;

  const applyShape = (rawShape: string) => {
    const m = rawShape.trim().match(shapeRegex);
    if (!m) return false;
    gridShape = {
      raw: rawShape.trim(),
      lead: m[1] ? parseInt(m[1], 10) : undefined,
      barsPerLine: parseInt(m[2], 10),
      beatsPerBar: m[3] ? parseInt(m[3], 10) : undefined,
      trail: m[4] ? parseInt(m[4], 10) : undefined
    };
    return true;
  };

  if (shapeAttrMatch) {
    const val = shapeAttrMatch[1] ?? shapeAttrMatch[2] ?? shapeAttrMatch[3] ?? '';
    if (applyShape(val)) {
      cleaned = cleaned.replace(shapeAttrMatch[0], '').trim();
    }
  }

  if (!gridShape) {
    // Strip standalone grid shape token (e.g. "4x4", "1+4x4+1", or trailing integer bar count outside quotes)
    const tokens = cleaned.match(/(?:[^\s"']+|"[^"]*"|'[^']*')+/g) || [];
    const remaining: string[] = [];
    for (const tok of tokens) {
      if (!gridShape && !tok.includes('=') && /^(\d+\+)?\d+(?:x\d+)(\+\d+)?$/i.test(tok)) {
        applyShape(tok);
      } else if (!gridShape && tokens.length === 1 && /^\d+$/.test(tok)) {
        applyShape(tok);
      } else {
        remaining.push(tok);
      }
    }
    cleaned = remaining.join(' ').trim();
  }

  return {
    sectionAttr: parseChordProSectionValue(cleaned),
    gridShape
  };
}

function extractGridMargins(rawLine: string): {
  gridPrefix?: string;
  barBody: string;
  gridSuffix?: string;
} {
  const firstPipe = rawLine.indexOf('|');
  if (firstPipe === -1) {
    return { barBody: rawLine.trim() };
  }

  let working = rawLine;
  let gridPrefix: string | undefined;
  let gridSuffix: string | undefined;

  const pre = working.slice(0, firstPipe).trim();
  if (pre) {
    const preTokens = pre.split(/\s+/).filter(Boolean);
    const allMusicalTokens = preTokens.every(
      t => isChordGridToken(t) || Boolean(parseStrumToken(t, false)) || SHARED_BEAT_MARKERS.has(t)
    );
    if (!allMusicalTokens) {
      gridPrefix = pre;
      working = working.slice(firstPipe);
    }
  }

  const lastPipe = working.lastIndexOf('|');
  if (lastPipe !== -1) {
    const post = working.slice(lastPipe + 1).trim();
    if (post) {
      const postTokens = post.split(/\s+/).filter(Boolean);
      const isRepeatOrLabel = /^\(?x\d+\)?$/i.test(post) || postTokens.every(
        t => !isChordGridToken(t) && !parseStrumToken(t, false) && !SHARED_BEAT_MARKERS.has(t)
      );
      if (isRepeatOrLabel) {
        gridSuffix = post;
        working = working.slice(0, lastPipe + 1);
      }
    }
  }

  return {
    gridPrefix,
    barBody: working.trim(),
    gridSuffix
  };
}

/**
 * Parse a ChordPro grid row like "|: C . G . | Am . F . :|" into structured GridBar[]
 */
export function parseGridLine(rawLine: string): GridBar[] {
  const tokens = rawLine
    .replace(/:\|:/g, ' :| |: ')
    .replace(/\|:/g, ' |: ')
    .replace(/:\|/g, ' :| ')
    .replace(/\|\|/g, ' || ')
    .replace(/(?<![:|])\|(?![:|])/g, ' | ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  const bars: GridBar[] = [];
  let currentBar: GridBar | null = null;
  let pendingDoubleStart = false;

  const ensureBar = () => {
    if (!currentBar) {
      currentBar = { beats: [], ...(pendingDoubleStart ? { doubleBarStart: true } : {}) };
      pendingDoubleStart = false;
    }
    return currentBar;
  };

  for (const tok of tokens) {
    if (tok === '|:') {
      if (currentBar && (currentBar.beats.length > 0 || currentBar.repeatStart || currentBar.repeatEnd)) {
        bars.push(currentBar);
      }
      currentBar = { repeatStart: true, beats: [] };
      pendingDoubleStart = false;
    } else if (tok === ':|') {
      const bar = ensureBar();
      bar.repeatEnd = true;
      bars.push(bar);
      currentBar = null;
    } else if (tok === '||') {
      if (currentBar && (currentBar.beats.length > 0 || currentBar.repeatStart || currentBar.repeatEnd)) {
        currentBar.doubleBarEnd = true;
        bars.push(currentBar);
        currentBar = null;
        pendingDoubleStart = true;
      } else {
        pendingDoubleStart = true;
      }
    } else if (tok === '|') {
      if (currentBar && (currentBar.beats.length > 0 || currentBar.repeatStart || currentBar.repeatEnd)) {
        bars.push(currentBar);
        currentBar = { beats: [] };
      } else if (!currentBar) {
        currentBar = { beats: [], ...(pendingDoubleStart ? { doubleBarStart: true } : {}) };
        pendingDoubleStart = false;
      }
    } else {
      const bar = ensureBar();
      bar.beats.push(tok.replace(/^\[(.*)\]$/, '$1'));
    }
  }

  if (currentBar && (currentBar.beats.length > 0 || currentBar.repeatStart || currentBar.repeatEnd)) {
    bars.push(currentBar);
  }

  return bars;
}

export function parseGridRowDetails(rawLine: string, sectionTitle?: string): {
  gridBars: GridBar[];
  gridPrefix?: string;
  gridSuffix?: string;
  isStrumRow: boolean;
} {
  const { gridPrefix, barBody, gridSuffix } = extractGridMargins(rawLine);
  const gridBars = parseGridLine(barBody);
  const isStrumRow = isStrumGridRow(barBody, sectionTitle);
  return { gridBars, gridPrefix, gridSuffix, isStrumRow };
}

function cloneParsedLines(lines: ParsedLine[]): ParsedLine[] {
  return lines.map(line => ({
    ...line,
    items: line.items.map(it => ({ ...it })),
    gridBars: line.gridBars ? line.gridBars.map(b => ({ ...b, beats: [...b.beats] })) : undefined
  }));
}

// Update vocal arrangements and repetition count for a given section inside raw ChordPro text
export function updateSectionMetaInChordPro(
  chordProText: string, 
  targetSectionIndex: number, 
  options: { newVocals?: string[]; newRepeat?: number; newTitle?: string }
): string {
  const rawLines = chordProText.split('\n');
  let currentSectionIdx = -1;
  let sectionHeaderLineIdx = -1;
  let inExplicitBlock = false;

  for (let i = 0; i < rawLines.length; i++) {
    const trimmed = rawLines[i].trim();
    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      const directive = trimmed.slice(1, -1).trim();
      const colonIndex = directive.indexOf(':');
      const tag = (colonIndex !== -1 ? directive.slice(0, colonIndex) : directive).trim().toLowerCase();
      const val = colonIndex !== -1 ? directive.slice(colonIndex + 1).trim() : '';

      if (isStartSectionTag(tag) || tag === 'chorus' || isRecallDirectiveTag(tag)) {
        inExplicitBlock = tag !== 'chorus' && !isRecallDirectiveTag(tag);
        currentSectionIdx++;
        if (currentSectionIdx === targetSectionIndex) {
          sectionHeaderLineIdx = i;
          break;
        }
      } else if (isEndSectionTag(tag)) {
        inExplicitBlock = false;
      } else if ((tag === 'comment' || tag === 'c') && !inExplicitBlock && detectSectionTypeFromTitle(extractVocalTag(val).cleanTitle).isKnown) {
        currentSectionIdx++;
        if (currentSectionIdx === targetSectionIndex) {
          sectionHeaderLineIdx = i;
          break;
        }
      }
    }
  }

  // If section header was found
  if (sectionHeaderLineIdx !== -1) {
    const origLine = rawLines[sectionHeaderLineIdx].trim();
    const directive = origLine.slice(1, -1).trim();
    const colonIndex = directive.indexOf(':');
    const tag = (colonIndex !== -1 ? directive.slice(0, colonIndex) : directive).trim();
    const tagLower = tag.toLowerCase();
    const val = colonIndex !== -1 ? directive.slice(colonIndex + 1).trim() : '';

    const currentMeta = parseChordProSectionValue(val);
    const finalTitle = options.newTitle !== undefined ? options.newTitle : currentMeta.label;
    const finalVocals = options.newVocals !== undefined ? options.newVocals : currentMeta.vocals;
    const finalRepeat = options.newRepeat !== undefined ? options.newRepeat : (currentMeta.repeat || 1);

    const mappedStart = START_SECTION_TAG_MAP[tagLower];
    const resolvedTitle = finalTitle || mappedStart?.defaultTitle || 'Section';

    if (tagLower === 'comment' || tagLower === 'c') {
      const metaTags: string[] = [];
      if (finalRepeat > 1) metaTags.push(`x${finalRepeat}`);
      finalVocals.forEach(v => { if (v && v.trim()) metaTags.push(v.trim()); });
      const metaStr = metaTags.length > 0 ? ` [${metaTags.join(', ')}]` : '';
      rawLines[sectionHeaderLineIdx] = `{${tag}: ${resolvedTitle}${metaStr}}`;
      return rawLines.join('\n');
    }

    if (tagLower === 'chorus' || isRecallDirectiveTag(tagLower)) {
      const attrs: string[] = [];
      if (finalTitle) {
        attrs.push(`label="${finalTitle.replace(/"/g, '\\"')}"`);
      }
      if (isRecallDirectiveTag(tagLower) && currentMeta.type) {
        attrs.push(`type="${currentMeta.type.replace(/"/g, '\\"')}"`);
      }
      if (finalRepeat > 1) {
        attrs.push(`repeat="${finalRepeat}"`);
      }
      if (finalVocals.length > 0) {
        attrs.push(`vocal="${finalVocals.join(', ').replace(/"/g, '\\"')}"`);
      }
      rawLines[sectionHeaderLineIdx] = attrs.length > 0 ? `{${tag}: ${attrs.join(' ')}}` : `{${tag}}`;
      return rawLines.join('\n');
    }

    // Normalized ChordPro v6 header + dedicated {repeat:} and {vocal:} inside block
    rawLines[sectionHeaderLineIdx] = `{${tag}: label="${resolvedTitle.replace(/"/g, '\\"')}"}`;

    if (options.newVocals !== undefined || options.newRepeat !== undefined) {
      let j = sectionHeaderLineIdx + 1;
      while (j < rawLines.length) {
        const lineTrim = rawLines[j].trim();
        if (lineTrim.startsWith('{') && lineTrim.endsWith('}')) {
          const dir = lineTrim.slice(1, -1).trim();
          const colIdx = dir.indexOf(':');
          const t = (colIdx !== -1 ? dir.slice(0, colIdx) : dir).trim().toLowerCase();

          if (isStartSectionTag(t) || isEndSectionTag(t) || t === 'chorus' || isRecallDirectiveTag(t)) {
            break;
          }
          if (options.newVocals !== undefined && ['vocal', 'voix', 'arrangement', 'arrangement_vocal', 'vocal_arrangement'].includes(t)) {
            rawLines.splice(j, 1);
            continue;
          }
          if (options.newRepeat !== undefined && ['repeat', 'repetition', 'rep', 'fois'].includes(t)) {
            rawLines.splice(j, 1);
            continue;
          }
        }
        j++;
      }

      const toInsert: string[] = [];
      if (finalRepeat > 1) toInsert.push(`{repeat: ${finalRepeat}}`);
      if (finalVocals.length > 0) toInsert.push(`{vocal: ${finalVocals.join(', ')}}`);
      if (toInsert.length > 0) {
        rawLines.splice(sectionHeaderLineIdx + 1, 0, ...toInsert);
      }
    }

    return rawLines.join('\n');
  }

  // If section was general without header at section 0
  if (targetSectionIndex === 0 && rawLines.length > 0) {
    if (options.newVocals !== undefined) {
      let j = 0;
      while (j < rawLines.length) {
        const lineTrim = rawLines[j].trim();
        if (lineTrim.startsWith('{') && lineTrim.endsWith('}')) {
          const dir = lineTrim.slice(1, -1).trim();
          const colIdx = dir.indexOf(':');
          const t = (colIdx !== -1 ? dir.slice(0, colIdx) : dir).trim().toLowerCase();
          if (isStartSectionTag(t) || t === 'chorus') {
            break;
          }
          if (['vocal', 'voix', 'arrangement', 'arrangement_vocal', 'vocal_arrangement'].includes(t)) {
            rawLines.splice(j, 1);
            continue;
          }
        }
        j++;
      }
    }

    let insertIdx = 0;
    for (let i = 0; i < rawLines.length; i++) {
      const line = rawLines[i].trim().toLowerCase();
      if (line.startsWith('{title:') || line.startsWith('{artist:') || line.startsWith('{album:') || line.startsWith('{key:') || line.startsWith('{tempo:') || line.startsWith('{capo:') || line.startsWith('{time:')) {
        insertIdx = i + 1;
      } else if (line !== '') {
        break;
      }
    }
    const title = options.newTitle || 'Couplet';
    const toInsert: string[] = [`{start_of_verse: label="${title.replace(/"/g, '\\"')}"}`];
    if (options.newRepeat && options.newRepeat > 1) toInsert.push(`{repeat: ${options.newRepeat}}`);
    if (options.newVocals && options.newVocals.length > 0) {
      toInsert.push(`{vocal: ${options.newVocals.filter(Boolean).join(', ')}}`);
    }
    rawLines.splice(insertIdx, 0, ...toInsert);
    rawLines.push('{end_of_verse}');
    return rawLines.join('\n');
  }

  return chordProText;
}

// Update vocal arrangements for a given section inside raw ChordPro text
export function updateSectionVocalsInChordPro(chordProText: string, targetSectionIndex: number, newVocals: string[]): string {
  return updateSectionMetaInChordPro(chordProText, targetSectionIndex, { newVocals });
}

// Update repetition count for a given section inside raw ChordPro text
export function updateSectionRepeatInChordPro(chordProText: string, targetSectionIndex: number, newRepeat: number): string {
  return updateSectionMetaInChordPro(chordProText, targetSectionIndex, { newRepeat });
}

// Parse a lyrics line containing [Chord] and [*Annotation] tokens
export function parseChordProLineItems(rawLine: string): ParsedItem[] {
  const items: ParsedItem[] = [];
  const tokenRegex = /\[(.*?)\]([^\[]*)/g;
  let match: RegExpExecArray | null;

  const firstBracket = rawLine.indexOf('[');
  if (firstBracket > 0) {
    items.push({
      chord: '',
      lyrics: rawLine.slice(0, firstBracket)
    });
  } else if (firstBracket === -1) {
    items.push({
      chord: '',
      lyrics: rawLine
    });
    return items;
  }

  while ((match = tokenRegex.exec(rawLine)) !== null) {
    const inside = match[1].trim();
    const trailingLyrics = match[2];
    if (inside.startsWith('*')) {
      const noteText = inside.slice(1).trim();
      if (noteText) {
        items.push({
          chord: '',
          lyrics: '',
          annotation: noteText
        });
      }
      if (trailingLyrics) {
        items.push({
          chord: '',
          lyrics: trailingLyrics
        });
      }
    } else {
      items.push({
        chord: inside,
        lyrics: trailingLyrics
      });
    }
  }

  return items;
}

// Convert ChordPro string into structured sections for visual stage presentation
export function parseChordPro(chordProText: string): ParsedSongData {
  let title = 'Sans Titre';
  let artist = '';
  let album = '';
  let key = 'C';
  let hasExplicitKey = false;
  let tempo: number | undefined = undefined;
  let timeSignature = '4/4';
  let duration = '';
  let capo = 0;
  let ccli = '';
  let copyright = '';
  let youtubeUrl = '';
  let audioUrl = '';
  let spotifyUrl = '';

  const sections: ParsedSection[] = [];
  const definedChoruses: ParsedSection[] = [];
  let inExplicitBlock = false;
  let globalTransposeOffset = 0;
  let hasStartedBody = false;

  let currentSection: ParsedSection = {
    type: 'general',
    lines: []
  };

  const finalizeCurrentSection = () => {
    const hasScopedMeta =
      currentSection.lines.length > 0 ||
      Boolean(currentSection.title && inExplicitBlock) ||
      Boolean(currentSection.isChorusRecall) ||
      Boolean(currentSection.isSectionRecall);
    if (!hasScopedMeta) return;

    sections.push(currentSection);
    if (!currentSection.isChorusRecall && !currentSection.isSectionRecall) {
      if (currentSection.type === 'chorus' && currentSection.lines.length > 0) {
        definedChoruses.push(currentSection);
      }
    }
  };

  const startNewEmptySection = (): ParsedSection => ({
    type: 'general',
    transposeOffset: globalTransposeOffset !== 0 ? globalTransposeOffset : undefined,
    lines: []
  });

  const rawLines = (chordProText || '').split('\n');

  for (let i = 0; i < rawLines.length; i++) {
    const rawLinePreserved = rawLines[i];
    const rawLine = rawLinePreserved.trim();

    // Ignore ChordPro line comments (# ...) outside tablature blocks
    if (currentSection.blockKind !== 'tab' && rawLine.startsWith('#')) {
      continue;
    }

    // Check for directives
    if (rawLine.startsWith('{') && rawLine.endsWith('}')) {
      const directive = rawLine.slice(1, -1).trim();
      const colonIndex = directive.indexOf(':');

      let tag = directive;
      let value = '';
      if (colonIndex !== -1) {
        tag = directive.slice(0, colonIndex).trim().toLowerCase();
        value = directive.slice(colonIndex + 1).trim();
      } else {
        tag = directive.toLowerCase();
      }

      // Song header metadata
      if (tag === 'title' || tag === 't') {
        title = value;
      } else if (tag === 'artist' || tag === 'a' || tag === 'subtitle' || tag === 'st') {
        artist = value;
      } else if (tag === 'album' || tag === 'al') {
        album = value;
      } else if (tag === 'duration' || tag === 'd' || tag === 'duree' || tag === 'durée' || tag === 'time_duration') {
        duration = value;
      } else if (tag === 'capo') {
        capo = parseInt(value, 10) || 0;
      } else if (tag === 'ccli' || tag === 'cclisongno' || tag === 'ccli_song_id' || tag === 'ccli_no') {
        ccli = value;
      } else if (tag === 'copyright' || tag === 'cop' || tag === 'droits') {
        copyright = value;
      } else if (tag === 'youtube' || tag === 'yt' || tag === 'video' || tag === 'youtube_url') {
        youtubeUrl = value;
      } else if (tag === 'spotify' || tag === 'sp' || tag === 'spotify_url') {
        spotifyUrl = value;
      } else if (tag === 'audio' || tag === 'audio_url' || tag === 'sound' || tag === 'mp3' || tag === 'music_url') {
        audioUrl = value;
      } else if (tag === 'key' || tag === 'k') {
        if (!hasStartedBody && !inExplicitBlock && sections.length === 0 && currentSection.lines.length === 0) {
          key = value;
          hasExplicitKey = true;
        } else {
          // Scoped key change for current section
          currentSection.key = value;
        }
      } else if (tag === 'tempo' || tag === 'bpm') {
        const parsedTempo = parseInt(value, 10);
        if (!isNaN(parsedTempo) && parsedTempo > 0) {
          if (!hasStartedBody && !inExplicitBlock && sections.length === 0 && currentSection.lines.length === 0) {
            tempo = parsedTempo;
          } else {
            currentSection.tempo = parsedTempo;
          }
        }
      } else if (tag === 'time' || tag === 'timesignature') {
        if (!hasStartedBody && !inExplicitBlock && sections.length === 0 && currentSection.lines.length === 0) {
          timeSignature = value;
        } else {
          currentSection.timeSignature = value;
        }
      } else if (tag === 'transpose') {
        const parsedShift = parseInt(value, 10);
        if (!isNaN(parsedShift)) {
          if (inExplicitBlock) {
            currentSection.transposeOffset = parsedShift;
          } else {
            globalTransposeOffset = parsedShift;
            currentSection.transposeOffset = parsedShift !== 0 ? parsedShift : undefined;
          }
        }
      } else if (tag === 'vocal' || tag === 'voix' || tag === 'arrangement' || tag === 'arrangement_vocal' || tag === 'vocal_arrangement') {
        const rawVocals = value.split(',').map(s => s.trim()).filter(Boolean);
        currentSection.vocals = Array.from(new Set([...(currentSection.vocals || []), ...rawVocals]));
        currentSection.vocal = currentSection.vocals.join(', ');
      } else if (tag === 'repeat' || tag === 'repetition' || tag === 'rep' || tag === 'fois') {
        const parsedRep = parseInt(value, 10);
        if (parsedRep > 0) currentSection.repeat = parsedRep;
      } else if (tag === 'chorus' || isRecallDirectiveTag(tag)) {
        // Short chorus recall {chorus} or generic section recall {recall: label="Couplet 1" type="verse"}
        hasStartedBody = true;
        finalizeCurrentSection();
        inExplicitBlock = false;

        const isChorusTag = tag === 'chorus';
        const attr = parseChordProSectionValue(value);
        const inferredType = isChorusTag
          ? 'chorus'
          : (attr.type || (attr.label ? detectSectionTypeFromTitle(attr.label).type : 'general'));

        const recallSection: ParsedSection = {
          title: attr.label || (isChorusTag ? 'Refrain' : 'Section'),
          type: inferredType,
          blockKind: isChorusTag ? 'chorus_recall' : undefined,
          isChorusRecall: isChorusTag,
          isSectionRecall: true,
          recallLabel: attr.label || (isChorusTag ? 'Refrain' : undefined),
          recallType: attr.type,
          vocals: attr.vocals.length > 0 ? attr.vocals : undefined,
          vocal: attr.vocal,
          repeat: attr.repeat,
          transposeOffset: globalTransposeOffset !== 0 ? globalTransposeOffset : undefined,
          ...(attr.hidden ? { hidden: true } : {}),
          lines: []
        };

        sections.push(recallSection);
        currentSection = startNewEmptySection();
      } else if (isStartSectionTag(tag)) {
        hasStartedBody = true;
        finalizeCurrentSection();
        inExplicitBlock = true;

        const mapped = START_SECTION_TAG_MAP[tag];
        const isGridTag = tag === 'start_of_grid' || tag === 'sog';
        const gridMeta = isGridTag ? parseGridDirectiveHeader(value) : null;
        const attr = gridMeta ? gridMeta.sectionAttr : parseChordProSectionValue(value);
        let secType: ParsedSection['type'] = mapped?.type || tag.replace(/^start_of_/, '');
        let secTitle = attr.label || mapped?.defaultTitle || secType;
        const blockKind = mapped?.blockKind;

        // If {start_of_part: label="Pont"} detect standard color/type from label
        if (tag === 'start_of_part' || tag === 'sop') {
          const detected = detectSectionTypeFromTitle(secTitle);
          secType = detected.type;
        }

        currentSection = {
          title: secTitle,
          type: secType,
          blockKind,
          vocals: attr.vocals.length > 0 ? attr.vocals : undefined,
          vocal: attr.vocal,
          repeat: attr.repeat,
          transposeOffset: globalTransposeOffset !== 0 ? globalTransposeOffset : undefined,
          gridShape: gridMeta?.gridShape,
          ...(attr.hidden ? { hidden: true } : {}),
          lines: []
        };
      } else if (isEndSectionTag(tag)) {
        finalizeCurrentSection();
        inExplicitBlock = false;
        currentSection = startNewEmptySection();
      } else if (tag === 'comment_italic' || tag === 'ci') {
        hasStartedBody = true;
        if (value) {
          currentSection.lines.push({
            type: 'comment_italic',
            items: [],
            comment: value
          });
        }
      } else if (tag === 'comment_box' || tag === 'cb') {
        hasStartedBody = true;
        if (value) {
          currentSection.lines.push({
            type: 'comment_box',
            items: [],
            comment: value
          });
        }
      } else if (tag === 'comment' || tag === 'c') {
        hasStartedBody = true;
        const attr = parseChordProSectionValue(value);
        const cleanTitle = attr.label || value;
        const detected = detectSectionTypeFromTitle(cleanTitle);

        // Inside an explicit {start_of_*} block, {c:} is ALWAYS an intra-section comment!
        // Outside an explicit block, if it looks like a legacy section header (Couplet 1, Refrain, etc.), open a section for backward compatibility.
        if (inExplicitBlock || !detected.isKnown) {
          if (value) {
            currentSection.lines.push({
              type: 'comment',
              items: [],
              comment: value
            });
          }
        } else {
          finalizeCurrentSection();
          currentSection = {
            title: cleanTitle,
            type: detected.type,
            vocals: attr.vocals.length > 0 ? attr.vocals : undefined,
            vocal: attr.vocal,
            repeat: attr.repeat,
            transposeOffset: globalTransposeOffset !== 0 ? globalTransposeOffset : undefined,
            ...(attr.hidden ? { hidden: true } : {}),
            lines: []
          };
        }
      }
      continue;
    }

    if (rawLine === '') {
      if (currentSection.lines.length > 0) {
        currentSection.lines.push({
          type: 'empty',
          items: []
        });
      }
      continue;
    }

    hasStartedBody = true;

    // Inside {start_of_tab} / {sot}
    if (currentSection.blockKind === 'tab') {
      currentSection.lines.push({
        type: 'tab_row',
        items: [],
        tabText: rawLinePreserved
      });
      continue;
    }

    // Inside {start_of_grid} / {sog}
    if (currentSection.blockKind === 'grid') {
      const details = parseGridRowDetails(rawLine, currentSection.title);
      currentSection.lines.push({
        type: 'grid_row',
        items: [],
        gridBars: details.gridBars,
        gridRaw: rawLine,
        gridPrefix: details.gridPrefix,
        gridSuffix: details.gridSuffix,
        isStrumRow: details.isStrumRow
      });
      continue;
    }

    // Parse [Chord]Lyrics and [*Annotation] tokens
    const items = parseChordProLineItems(rawLine);
    currentSection.lines.push({
      type: 'lyrics',
      items
    });
  }

  finalizeCurrentSection();

  // Pass 2: resolve {chorus} and {recall} references against defined sections
  for (let idx = 0; idx < sections.length; idx++) {
    const sec = sections[idx];
    if (!sec.isSectionRecall && !sec.isChorusRecall) continue;

    const targetLabel = (sec.recallLabel || sec.title || '').trim().toLowerCase();
    const targetType = (sec.recallType || sec.type || '').trim().toLowerCase();
    const priorNonRecall = sections.slice(0, idx).filter(s => !s.isSectionRecall && !s.isChorusRecall);
    const allNonRecall = sections.filter(s => !s.isSectionRecall && !s.isChorusRecall);

    const findMatch = (pool: ParsedSection[]): ParsedSection | undefined => {
      if (sec.isChorusRecall && !sec.recallType) {
        const choruses = pool.filter(s => s.type === 'chorus' && s.lines.length > 0);
        if (targetLabel) {
          const exact = [...choruses].reverse().find(c => (c.title || '').trim().toLowerCase() === targetLabel);
          if (exact) return exact;
        }
        return choruses[choruses.length - 1] || definedChoruses[definedChoruses.length - 1];
      }

      if (targetLabel && targetType) {
        const exactWithType = [...pool].reverse().find(
          s => (s.title || '').trim().toLowerCase() === targetLabel && (s.type || '').toLowerCase() === targetType
        );
        if (exactWithType) return exactWithType;
      }
      if (targetLabel) {
        const exactByLabel = [...pool].reverse().find(s => (s.title || '').trim().toLowerCase() === targetLabel);
        if (exactByLabel) return exactByLabel;
      }
      if (targetType && targetType !== 'general') {
        const byType = [...pool].reverse().find(s => (s.type || '').toLowerCase() === targetType);
        if (byType) return byType;
      }
      return undefined;
    };

    const matched = findMatch(priorNonRecall) || findMatch(allNonRecall);

    if (matched) {
      sec.title = matched.title || sec.title;
      sec.type = matched.type;
      sec.recallLabel = matched.title || sec.recallLabel;
      sec.blockKind = matched.blockKind;
      sec.gridShape = matched.gridShape;
      sec.key = matched.key;
      sec.tempo = matched.tempo;
      sec.timeSignature = matched.timeSignature;
      sec.transposeOffset = matched.transposeOffset ?? sec.transposeOffset;
      sec.lines = cloneParsedLines(matched.lines);
      if (!sec.vocals || sec.vocals.length === 0) {
        sec.vocals = matched.vocals ? [...matched.vocals] : undefined;
        sec.vocal = matched.vocal;
      }
      if (!sec.repeat) {
        sec.repeat = matched.repeat;
      }
    } else if (sec.isChorusRecall) {
      sec.blockKind = 'chorus_recall';
      sec.lines = [{ type: 'comment_italic', items: [], comment: 'Rappel du refrain' }];
    } else {
      sec.lines = [{ type: 'comment_italic', items: [], comment: `Rappel : ${sec.recallLabel || sec.title || 'Section'}` }];
    }
  }

  return {
    title,
    artist,
    album: album ? album.trim() : undefined,
    key,
    hasExplicitKey,
    tempo,
    bpm: tempo,
    timeSignature,
    duration: duration ? formatDurationToMMSS(duration) : undefined,
    capo,
    ccli: ccli ? ccli.trim() : undefined,
    copyright: copyright ? copyright.trim() : undefined,
    youtubeUrl: youtubeUrl ? youtubeUrl.trim() : undefined,
    audioUrl: audioUrl ? audioUrl.trim() : undefined,
    spotifyUrl: spotifyUrl ? spotifyUrl.trim() : undefined,
    sections,
    rawChordPro: chordProText
  };
}

// Helpers for YouTube and external audio URLs
export function getYouTubeVideoId(url?: string): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  const regExp = /(?:youtube(?:-nocookie)?\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?|shorts|live)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/i;
  const match = trimmed.match(regExp);
  return match ? match[1] : null;
}

export function normalizeYouTubeUrl(url?: string): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^(?:www\.|m\.|music\.)?(?:youtube(?:-nocookie)?\.com|youtu\.be)\//i.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return trimmed;
}

export function syncYoutubeDirectiveInChordPro(chordPro: string, nextUrl: string): string {
  if (!chordPro) return chordPro;
  const directiveRegex = /^[ \t]*\{(?:youtube|yt|video|youtube_url)\s*:\s*[^}]*\}[ \t]*\r?\n?/gim;
  if (!directiveRegex.test(chordPro)) {
    return chordPro;
  }
  directiveRegex.lastIndex = 0;
  let replacedFirst = false;
  return chordPro
    .replace(directiveRegex, () => {
      if (nextUrl && !replacedFirst) {
        replacedFirst = true;
        return `{youtube: ${nextUrl}}\n`;
      }
      return '';
    })
    .replace(/^\r?\n+/, '');
}

export function getYouTubeEmbedUrl(url?: string): string | null {
  const id = getYouTubeVideoId(url);
  return id ? `https://www.youtube-nocookie.com/embed/${id}?autoplay=1` : null;
}

export function isDirectAudioUrl(url?: string): boolean {
  if (!url) return false;
  return /\.(mp3|wav|ogg|m4a|aac|flac)(\?.*)?$/i.test(url) || url.startsWith('blob:') || url.startsWith('data:audio');
}

export function getSpotifyEmbedUrl(url?: string): string | null {
  if (!url) return null;
  const clean = url.trim();
  if (clean.includes('open.spotify.com/embed/')) return clean;

  const match = clean.match(/open\.spotify\.com\/(track|album|playlist|artist|episode)\/([a-zA-Z0-9]+)/i);
  if (match) {
    return `https://open.spotify.com/embed/${match[1]}/${match[2]}?utm_source=generator&theme=0`;
  }

  const uriMatch = clean.match(/spotify:(track|album|playlist|artist|episode):([a-zA-Z0-9]+)/i);
  if (uriMatch) {
    return `https://open.spotify.com/embed/${uriMatch[1]}/${uriMatch[2]}?utm_source=generator&theme=0`;
  }

  return null;
}

export function normalizeSpotifyUrl(url?: string | null): string | null {
  if (!url) return null;
  const clean = url.trim();
  if (!clean) return null;

  const uriMatch = clean.match(/^spotify:(track|album|playlist|artist|episode|show):([a-zA-Z0-9]+)$/i);
  if (uriMatch) {
    return `https://open.spotify.com/${uriMatch[1].toLowerCase()}/${uriMatch[2]}`;
  }

  const candidate = /^https?:\/\//i.test(clean)
    ? clean
    : /^(?:www\.|open\.)?spotify\.com\//i.test(clean)
      ? `https://${clean}`
      : '';
  if (!candidate) return null;

  try {
    const parsed = new URL(candidate);
    if (
      (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') ||
      !/(^|\.)spotify\.com$/i.test(parsed.hostname)
    ) {
      return null;
    }
    const embedMatch = parsed.pathname.match(/^\/embed\/(track|album|playlist|artist|episode|show)\/([a-zA-Z0-9]+)/i);
    if (embedMatch) {
      return `https://open.spotify.com/${embedMatch[1].toLowerCase()}/${embedMatch[2]}`;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

// ==========================================
// DURATION HELPERS
// ==========================================

export interface AutoDurationResult {
  seconds: number;
  formatted: string;
  totalBars: number;
  bpm: number;
  beatsPerBar: number;
  explanation: string;
}

/**
 * Automatically calculate estimated duration of a song
 * based on tempo (BPM), time signature, and parsed ChordPro lyrics/chords/structure.
 */
export function calculateSongAutoDuration(
  contentChordPro?: string,
  tempo?: number,
  timeSignature?: string
): AutoDurationResult | null {
  const rawText = contentChordPro || '';
  const parsed = parseChordPro(rawText);
  const resolvedTempo = Number(tempo) || Number(parsed.bpm) || Number(parsed.tempo) || 0;
  if (resolvedTempo <= 0) {
    return null;
  }
  const bpm = Math.max(40, Math.min(260, resolvedTempo));

  // Extract beats per bar (e.g., "4/4" -> 4, "3/4" -> 3, "6/8" -> 6)
  let beatsPerBar = 4;
  const sig = (timeSignature && timeSignature.trim()) || parsed.timeSignature || '4/4';
  const sigParts = sig.split('/');
  if (sigParts.length > 0) {
    const num = parseInt(sigParts[0], 10);
    if (!isNaN(num) && num > 0) {
      beatsPerBar = num;
    }
  }

  let totalBars = 0;

  if (parsed.sections && parsed.sections.length > 0) {
    const baseBarsByIndex = parsed.sections.map((section) => {
      const titleLower = (section.title || '').toLowerCase();
      let sectionBars = 0;
      const validLines = section.lines.filter(l => {
        if (l.type === 'empty' || l.type === 'comment' || l.type === 'comment_italic' || l.type === 'comment_box') return false;
        if (l.type === 'grid_row') return !l.isStrumRow && Boolean(l.gridBars && l.gridBars.length > 0);
        if (l.type === 'tab_row') return Boolean(l.tabText && l.tabText.trim().length > 0);
        return l.items && l.items.some(it => (it.lyrics && it.lyrics.trim().length > 0) || (it.chord && it.chord.trim().length > 0));
      });

      if (validLines.length > 0) {
        for (const line of validLines) {
          if (line.type === 'grid_row' && line.gridBars) {
            sectionBars += line.gridBars.length;
            continue;
          }
          const chordCount = line.items ? line.items.filter(it => it.chord && it.chord.trim().length > 0).length : 0;
          if (chordCount >= 4) {
            sectionBars += 4;
          } else {
            sectionBars += 2;
          }
        }
      } else if (section.blockKind === 'chorus_recall' || section.isChorusRecall) {
        return 0;
      } else if (titleLower.includes('intro') || titleLower.includes('outro') || titleLower.includes('solo') || titleLower.includes('instrumental')) {
        sectionBars += 8;
      } else {
        sectionBars += 16;
      }

      if (titleLower.includes('intro') || titleLower.includes('outro') || titleLower.includes('tag')) {
        sectionBars = Math.max(4, sectionBars);
      } else {
        sectionBars = Math.max(8, sectionBars);
      }

      return sectionBars;
    });

    parsed.sections.forEach((section, idx) => {
      const repeatCount = Math.max(1, Number(section.repeat) || 1);
      let baseBars = baseBarsByIndex[idx];
      if ((section.blockKind === 'chorus_recall' || section.isChorusRecall) && baseBars === 0) {
        const recallTarget = (section.recallLabel || section.title || '').toLowerCase().trim();
        const matchingChorusIdx = parsed.sections.findIndex((s, i) =>
          i !== idx &&
          !(s.blockKind === 'chorus_recall' || s.isChorusRecall) &&
          (s.type === 'chorus' || (s.title || '').toLowerCase().includes('refrain') || (s.title || '').toLowerCase().includes('chorus')) &&
          (!recallTarget || (s.title || '').toLowerCase().includes(recallTarget))
        );
        const fallbackChorusIdx = matchingChorusIdx !== -1
          ? matchingChorusIdx
          : parsed.sections.findIndex((s, i) => i !== idx && s.type === 'chorus' && !(s.blockKind === 'chorus_recall' || s.isChorusRecall));
        baseBars = fallbackChorusIdx !== -1 ? baseBarsByIndex[fallbackChorusIdx] : 8;
      }
      totalBars += baseBars * repeatCount;
    });
  } else {
    // Fallback: estimate from non-empty lines
    const lines = rawText.split('\n').filter(l => l.trim().length > 0 && !l.trim().startsWith('{'));
    totalBars = Math.max(16, lines.length * 2);
  }

  // Add 4 measures buffer (intro count-in & final ring-out)
  totalBars += 4;

  const totalBeats = totalBars * beatsPerBar;
  const rawSeconds = Math.round((totalBeats / bpm) * 60);
  const seconds = Math.max(45, Math.min(1800, rawSeconds)); // clamp between 45s and 30min

  const formatted = formatSecondsToMinutes(seconds);
  const explanation = `${totalBars} mesures à ${bpm} BPM (${sig})`;

  return {
    seconds,
    formatted,
    totalBars,
    bpm,
    beatsPerBar,
    explanation
  };
}

interface YouTubeIframePlayer {
  getDuration: () => number;
  destroy: () => void;
}

interface YouTubeGlobal {
  Player?: new (
    element: HTMLElement,
    options: {
      videoId: string;
      width?: number;
      height?: number;
      playerVars?: Record<string, number | string>;
      events?: {
        onReady?: (event: { target: YouTubeIframePlayer }) => void;
        onError?: () => void;
      };
    }
  ) => YouTubeIframePlayer;
}

type WindowWithYouTube = Window & {
  YT?: YouTubeGlobal;
  onYouTubeIframeAPIReady?: () => void;
};

const youtubeDurationClientCache = new Map<string, { seconds: number; formatted: string }>();
const youtubeDurationInFlight = new Map<string, Promise<{ seconds: number; formatted: string } | null>>();
let youtubeIframeApiPromise: Promise<YouTubeGlobal | null> | null = null;

function loadYouTubeIframeApi(): Promise<YouTubeGlobal | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve(null);
  }
  const win = window as WindowWithYouTube;
  if (win.YT?.Player) {
    return Promise.resolve(win.YT);
  }
  if (youtubeIframeApiPromise) {
    return youtubeIframeApiPromise;
  }

  youtubeIframeApiPromise = new Promise<YouTubeGlobal | null>((resolve) => {
    let settled = false;
    const finish = (yt: YouTubeGlobal | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutId);
      if (!yt) youtubeIframeApiPromise = null;
      resolve(yt);
    };

    const timeoutId = setTimeout(() => finish(win.YT?.Player ? win.YT : null), 8000);
    const prevReady = win.onYouTubeIframeAPIReady;
    win.onYouTubeIframeAPIReady = () => {
      try {
        if (typeof prevReady === 'function') prevReady();
      } catch {}
      finish(win.YT?.Player ? win.YT : null);
    };

    if (!document.querySelector('script[src*="youtube.com/iframe_api"]')) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => finish(null);
      document.head.appendChild(script);
    }
  });

  return youtubeIframeApiPromise;
}

async function fetchYouTubeDurationViaIframe(videoId: string): Promise<{ seconds: number; formatted: string } | null> {
  const yt = await loadYouTubeIframeApi();
  if (!yt?.Player || typeof document === 'undefined' || !document.body) return null;

  return new Promise<{ seconds: number; formatted: string } | null>((resolve) => {
    const container = document.createElement('div');
    container.style.cssText = 'position:fixed;left:-9999px;top:-9999px;width:1px;height:1px;opacity:0;pointer-events:none;overflow:hidden;';
    const host = document.createElement('div');
    container.appendChild(host);
    document.body.appendChild(container);

    let settled = false;
    let pollId: ReturnType<typeof setInterval> | null = null;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    let player: YouTubeIframePlayer | null = null;

    const cleanup = () => {
      if (pollId) clearInterval(pollId);
      if (timeoutId) clearTimeout(timeoutId);
      try {
        player?.destroy();
      } catch {}
      container.remove();
    };

    const finish = (result: { seconds: number; formatted: string } | null) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(result);
    };

    timeoutId = setTimeout(() => finish(null), 8000);

    try {
      player = new yt.Player(host, {
        videoId,
        width: 1,
        height: 1,
        playerVars: {
          autoplay: 0,
          controls: 0,
          modestbranding: 1,
          rel: 0,
          playsinline: 1
        },
        events: {
          onReady: (event) => {
            const readDuration = () => {
              try {
                const raw = event.target.getDuration();
                if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
                  const seconds = Math.round(raw);
                  finish({ seconds, formatted: formatDurationToMMSS(seconds) });
                  return true;
                }
              } catch {}
              return false;
            };

            if (readDuration()) return;
            let attempts = 0;
            pollId = setInterval(() => {
              attempts += 1;
              if (readDuration() || attempts >= 20) {
                finish(null);
              }
            }, 150);
          },
          onError: () => finish(null)
        }
      });
    } catch {
      finish(null);
    }
  });
}

/**
 * Fetch exact YouTube video duration via backend /api/youtube-duration,
 * falling back to the client-side YouTube IFrame Player API when the server is blocked.
 */
export async function fetchYouTubeDuration(youtubeUrl?: string): Promise<{ seconds: number; formatted: string } | null> {
  const videoId = getYouTubeVideoId(youtubeUrl);
  if (!youtubeUrl || !videoId) return null;

  const cached = youtubeDurationClientCache.get(videoId);
  if (cached) return cached;

  const existing = youtubeDurationInFlight.get(videoId);
  if (existing) return existing;

  const task = (async (): Promise<{ seconds: number; formatted: string } | null> => {
    if (typeof window !== 'undefined' && typeof fetch === 'function') {
      let timeoutId: ReturnType<typeof setTimeout> | null = null;
      try {
        const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        timeoutId = controller ? setTimeout(() => controller.abort(), 4500) : null;
        const { authFetch } = await import('./authFetch');
        const res = await authFetch(`/api/youtube-duration?url=${encodeURIComponent(youtubeUrl.trim())}`, {
          signal: controller?.signal
        });
        if (timeoutId) clearTimeout(timeoutId);
        if (res.ok) {
          const data = await res.json();
          if (data?.ok && typeof data.seconds === 'number' && data.seconds > 0) {
            const result = {
              seconds: data.seconds,
              formatted: data.formatted || formatDurationToMMSS(data.seconds)
            };
            youtubeDurationClientCache.set(videoId, result);
            return result;
          }
        }
      } catch {
        if (timeoutId) clearTimeout(timeoutId);
      }
    }

    const iframeResult = await fetchYouTubeDurationViaIframe(videoId);
    if (iframeResult) {
      youtubeDurationClientCache.set(videoId, iframeResult);
      return iframeResult;
    }

    return null;
  })();

  youtubeDurationInFlight.set(videoId, task);
  try {
    return await task;
  } finally {
    youtubeDurationInFlight.delete(videoId);
  }
}

/**
 * Format any duration string or number of seconds into strictly MM:SS format.
 * Examples:
 * - 270 -> "04:30"
 * - "4:30" -> "04:30"
 * - "04:30" -> "04:30"
 * - "25 min 30 s" -> "25:30"
 * - "5 min" -> "05:00"
 * - "1:15:20" -> "75:20"
 */
export function formatDurationToMMSS(duration?: string | number | { duration?: string; contentChordPro?: string } | null): string {
  const totalSecs = parseDurationToSeconds(duration);
  if (!totalSecs || totalSecs <= 0) return '00:00';
  const mins = Math.floor(totalSecs / 60);
  const secs = totalSecs % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

export const DEFAULT_SONG_DURATION = '04:00';
export const DEFAULT_SONG_DURATION_SECONDS = 240;

export interface SongDurationInfo {
  duration: string;
  isDefault: boolean;
  seconds: number;
}

/**
 * Resolve song duration and whether it is undefined (no fake 04:00 fallback).
 * Preserves explicit custom durations, ChordPro {duration:} tags, and YouTube-fetched durations.
 * Never estimates duration from tempo or structure.
 */
export function resolveSongDurationInfo(
  song?: {
    duration?: string;
    durationMode?: 'auto' | 'custom';
    youtubeUrl?: string;
    contentChordPro?: string;
  } | null,
  overrideDuration?: string
): SongDurationInfo {
  if (overrideDuration && overrideDuration.trim() && overrideDuration.trim().toLowerCase() !== 'auto') {
    const secs = parseDurationToSeconds(overrideDuration);
    if (secs > 0) {
      return { duration: formatDurationToMMSS(secs), isDefault: false, seconds: secs };
    }
  }

  if (!song) {
    return {
      duration: '',
      isDefault: true,
      seconds: 0
    };
  }

  const hasValidYoutube = Boolean(song.youtubeUrl && getYouTubeVideoId(song.youtubeUrl));
  const rawField = (song.duration && song.duration.trim() && song.duration.trim().toLowerCase() !== 'auto')
    ? song.duration.trim()
    : '';

  if (song.durationMode === 'auto') {
    if (hasValidYoutube && rawField) {
      const secs = parseDurationToSeconds(rawField);
      if (secs > 0) {
        return { duration: formatDurationToMMSS(secs), isDefault: false, seconds: secs };
      }
    }
    return {
      duration: '',
      isDefault: true,
      seconds: 0
    };
  }

  let raw = rawField;
  if (!raw && song.contentChordPro) {
    const match = song.contentChordPro.match(/\{(?:duration|dur|d|duree|durée|time_duration)\s*:\s*([^}]+)\}/i);
    if (match && match[1] && match[1].trim() && match[1].trim().toLowerCase() !== 'auto') {
      raw = match[1].trim();
    }
  }

  if (raw) {
    const secs = parseDurationToSeconds(raw);
    if (secs > 0) {
      return { duration: formatDurationToMMSS(secs), isDefault: false, seconds: secs };
    }
  }

  return {
    duration: '',
    isDefault: true,
    seconds: 0
  };
}

/**
 * Extract or resolve duration from song object or its ChordPro text formatted as MM:SS.
 * Falls back to DEFAULT_SONG_DURATION ('04:00') when no duration is defined.
 */
export function getSongDuration(song?: { 
  duration?: string; 
  durationMode?: 'auto' | 'custom';
  youtubeUrl?: string;
  contentChordPro?: string;
  tempo?: number;
  bpm?: number;
  timeSignature?: string;
} | null): string {
  if (!song) return '';
  return resolveSongDurationInfo(song).duration;
}

/**
 * Check if a song falls back to the default undefined duration ('04:00').
 */
export function isSongDurationDefault(
  song?: {
    duration?: string;
    durationMode?: 'auto' | 'custom';
    youtubeUrl?: string;
    contentChordPro?: string;
  } | null,
  overrideDuration?: string
): boolean {
  return resolveSongDurationInfo(song, overrideDuration).isDefault;
}

/**
 * Check if a song uses automatic duration
 */
export function isSongDurationAuto(song?: { duration?: string; durationMode?: 'auto' | 'custom'; [key: string]: unknown } | null): boolean {
  if (!song) return false;
  return song.durationMode === 'auto' || !song.duration || song.duration.trim().toLowerCase() === 'auto';
}

/**
 * Parse any duration string into total seconds.
 * Supports:
 * - "04:30", "4:30", "04::30" -> 270
 * - "1:15:30" -> 4530
 * - "4m30s", "4 min 30 s", "4min 30", "4m" -> 270
 * - "270", "270s" -> 270
 * - Song object
 */
export function parseDurationToSeconds(duration?: string | number | { duration?: string; contentChordPro?: string } | null): number {
  if (duration === undefined || duration === null) return 0;
  if (typeof duration === 'number') return Math.max(0, Math.round(duration));

  let str = '';
  if (typeof duration === 'object') {
    if (duration.duration && duration.duration.trim() && duration.duration !== 'auto') {
      str = duration.duration.trim().toLowerCase();
    } else if (duration.contentChordPro) {
      const match = duration.contentChordPro.match(/\{(?:duration|dur|d|duree|durée|time_duration)\s*:\s*([^}]+)\}/i);
      if (match && match[1]) str = match[1].trim().toLowerCase();
    }
  } else {
    str = String(duration).trim().toLowerCase();
  }
  if (!str) return 0;

  // Format "hh:mm:ss" or "mm:ss" or "mm::ss"
  if (str.includes(':')) {
    const parts = str.split(/:+/).map(p => parseInt(p.trim(), 10) || 0);
    if (parts.length === 2) {
      // [minutes, seconds]
      return Math.max(0, parts[0] * 60 + parts[1]);
    } else if (parts.length === 3) {
      // [hours, minutes, seconds]
      return Math.max(0, parts[0] * 3600 + parts[1] * 60 + parts[2]);
    }
  }

  // Format "4 min 30 s", "4m30", "4 min", "4m"
  const minMatch = str.match(/(\d+)\s*(?:m|min|minute|minutes)/);
  const secMatch = str.match(/(\d+)\s*(?:s|sec|seconde|secondes)/);
  if (minMatch || secMatch) {
    const mins = minMatch ? parseInt(minMatch[1], 10) : 0;
    const secs = secMatch ? parseInt(secMatch[1], 10) : 0;
    return mins * 60 + secs;
  }

  // Fallback: pure number in seconds
  const pureNum = parseInt(str.replace(/[^\d]/g, ''), 10);
  if (!isNaN(pureNum)) {
    return pureNum;
  }

  return 0;
}

/**
 * Format seconds to standard MM:SS
 */
export function formatSecondsToMinutes(seconds: number): string {
  return formatDurationToMMSS(seconds);
}

/**
 * Format total setlist duration in standard MM:SS
 * e.g. 1530 -> "25:30", 300 -> "05:00"
 */
export function formatSetlistDuration(totalSeconds: number): string {
  return formatDurationToMMSS(totalSeconds);
}

export const APPROXIMATE_SETLIST_DURATION_TITLE =
  'Durée partielle : certains chants n’ont pas de durée renseignée';

export function computeSetlistDurationSummary(
  items: Array<{
    song?: {
      duration?: string | null;
      durationMode?: 'auto' | 'custom' | null;
      youtubeUrl?: string | null;
      contentChordPro?: string | null;
      content?: string | null;
    } | null;
    overrideDuration?: string | null;
  }>
): { totalSeconds: number; isApproximate: boolean; label: string } {
  let totalSeconds = 0;
  let isApproximate = false;
  let songCount = 0;
  for (const item of items) {
    if (!item.song) continue;
    songCount += 1;
    const info = resolveSongDurationInfo(item.song, item.overrideDuration ?? undefined);
    if (info.isDefault) {
      isApproximate = true;
    } else {
      totalSeconds += info.seconds;
    }
  }
  if (songCount === 0) {
    return { totalSeconds: 0, isApproximate: false, label: '' };
  }
  if (totalSeconds === 0) {
    return { totalSeconds: 0, isApproximate: true, label: '—' };
  }
  const base = formatSetlistDuration(totalSeconds);
  return {
    totalSeconds,
    isApproximate,
    label: isApproximate ? `~${base}` : base
  };
}

export interface TimeSignatureInfo {
  beatsPerMeasure: number;
  accents: number[];
  label: string;
}

export function parseTimeSignatureToBeats(timeSignature: string): TimeSignatureInfo {
  const clean = (timeSignature || '4/4').trim();
  if (clean === '3/4') return { beatsPerMeasure: 3, accents: [0], label: '3/4' };
  if (clean === '2/4') return { beatsPerMeasure: 2, accents: [0], label: '2/4' };
  if (clean === '6/8') return { beatsPerMeasure: 6, accents: [0, 3], label: '6/8' };
  if (clean === '12/8') return { beatsPerMeasure: 12, accents: [0, 3, 6, 9], label: '12/8' };
  if (clean === '5/4') return { beatsPerMeasure: 5, accents: [0, 3], label: '5/4' };
  if (clean === '7/8') return { beatsPerMeasure: 7, accents: [0, 3, 5], label: '7/8' };
  if (clean === '9/8') return { beatsPerMeasure: 9, accents: [0, 3, 6], label: '9/8' };
  const num = parseInt(clean.split('/')[0], 10);
  return { 
    beatsPerMeasure: isNaN(num) || num <= 0 ? 4 : Math.min(16, num), 
    accents: [0], 
    label: clean || '4/4' 
  };
}

// Web Audio API Metronome Synth
class MetronomeEngine {
  private audioCtx: AudioContext | null = null;
  private isPlaying = false;
  private isMuted = false;
  private volume = 0.85;
  private bpm = 120;
  private nextBeatTime = 0;
  private currentBeat = 0;
  private beatsPerMeasure = 4;
  private accents: number[] = [0];
  private timerId: number | null = null;
  private onBeatCallback: ((beat: number, isAccent: boolean, totalBeats: number) => void) | null = null;
  private stateListeners: Set<(isPlaying: boolean) => void> = new Set();
  private beatListeners: Set<(beat: number, isAccent: boolean, totalBeats: number) => void> = new Set();

  constructor() {
    // Lazy AudioContext
  }

  public subscribeState(cb: (isPlaying: boolean) => void): () => void {
    this.stateListeners.add(cb);
    try { cb(this.isPlaying); } catch {}
    return () => {
      this.stateListeners.delete(cb);
    };
  }

  public subscribeBeat(cb: (beat: number, isAccent: boolean, totalBeats: number) => void): () => void {
    this.beatListeners.add(cb);
    return () => {
      this.beatListeners.delete(cb);
    };
  }

  private notifyState() {
    this.stateListeners.forEach((cb) => {
      try { cb(this.isPlaying); } catch {}
    });
  }

  private initCtx() {
    if (!this.audioCtx) {
      const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioContextClass) {
        this.audioCtx = new AudioContextClass();
      }
    }
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      this.audioCtx.resume();
    }
  }

  public start(
    bpm: number, 
    beatsPerMeasure = 4, 
    accents = [0], 
    onBeat?: (beat: number, isAccent: boolean, totalBeats: number) => void
  ) {
    this.initCtx();
    this.bpm = Math.max(30, Math.min(300, bpm));
    this.beatsPerMeasure = Math.max(1, beatsPerMeasure);
    this.accents = accents && accents.length > 0 ? accents : [0];
    this.onBeatCallback = onBeat || null;
    this.isPlaying = true;
    this.currentBeat = 0;
    this.nextBeatTime = this.audioCtx ? this.audioCtx.currentTime + 0.03 : 0;
    this.notifyState();

    this.scheduleLoop();
  }

  public setBpm(bpm: number) {
    this.bpm = Math.max(30, Math.min(300, bpm));
  }

  public setSignature(beatsPerMeasure: number, accents = [0]) {
    this.beatsPerMeasure = Math.max(1, beatsPerMeasure);
    this.accents = accents && accents.length > 0 ? accents : [0];
    if (this.currentBeat >= this.beatsPerMeasure) {
      this.currentBeat = 0;
    }
  }

  public setMuted(muted: boolean) {
    this.isMuted = muted;
  }

  public setVolume(vol: number) {
    this.volume = Math.max(0, Math.min(1, vol));
  }

  public getIsPlaying(): boolean {
    return this.isPlaying;
  }

  public getIsMuted(): boolean {
    return this.isMuted;
  }

  public stop() {
    this.isPlaying = false;
    if (this.timerId !== null) {
      window.clearTimeout(this.timerId);
      this.timerId = null;
    }
    this.notifyState();
  }

  private scheduleLoop = () => {
    if (!this.isPlaying || !this.audioCtx) return;

    while (this.nextBeatTime < this.audioCtx.currentTime + 0.1) {
      const isAccent = this.accents.includes(this.currentBeat);
      if (!this.isMuted) {
        this.playClick(this.nextBeatTime, isAccent);
      }

      if (this.onBeatCallback || this.beatListeners.size > 0) {
        // Dispatch UI update on exact scheduled time
        const beatNum = this.currentBeat;
        const total = this.beatsPerMeasure;
        const delayMs = Math.max(0, (this.nextBeatTime - this.audioCtx.currentTime) * 1000);
        setTimeout(() => {
          if (this.isPlaying) {
            this.beatListeners.forEach((cb) => {
              try { cb(beatNum, isAccent, total); } catch {}
            });
            if (this.onBeatCallback) {
              this.onBeatCallback(beatNum, isAccent, total);
            }
          }
        }, delayMs);
      }

      // Increment beat
      const secondsPerBeat = 60.0 / this.bpm;
      this.nextBeatTime += secondsPerBeat;
      this.currentBeat = (this.currentBeat + 1) % this.beatsPerMeasure;
    }

    this.timerId = window.setTimeout(this.scheduleLoop, 25);
  };

  private playClick(time: number, isAccent: boolean) {
    if (!this.audioCtx || this.isMuted) return;
    try {
      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();

      osc.type = isAccent ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(isAccent ? 1200 : 800, time);

      const peakGain = (isAccent ? 0.9 : 0.6) * this.volume;
      gain.gain.setValueAtTime(peakGain, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + (isAccent ? 0.05 : 0.035));

      osc.connect(gain);
      gain.connect(this.audioCtx.destination);

      osc.start(time);
      osc.stop(time + (isAccent ? 0.06 : 0.045));
    } catch {
      // AudioContext state exception
    }
  }
}

export const metronome = new MetronomeEngine();

export function stripParentheses(text: string): string {
  if (!text) return '';
  return text.replace(/\s*\([^)]*\)/g, '').trim();
}

/**
 * Strips CRLF, non-breaking spaces, and ALL blank/whitespace-only lines from imported ChordPro text.
 */
export function cleanImportedChordPro(text: string): string {
  if (!text) return '';
  const rawLines = text
    .replace(/\r\n?/g, '\n')
    .replace(/\u00A0/g, ' ')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .split('\n');

  const cleaned: string[] = [];
  let inTab = false;

  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    if (/^\{(?:start_of_tab|sot)\b/i.test(trimmed)) {
      inTab = true;
      cleaned.push(trimmed);
      continue;
    }
    if (/^\{(?:end_of_tab|eot)\b/i.test(trimmed)) {
      inTab = false;
      cleaned.push(trimmed);
      continue;
    }

    cleaned.push(inTab ? rawLine.replace(/\s+$/g, '') : trimmed);
  }

  return cleaned.join('\n');
}

/**
 * Merges tag-wrapped chord-only lines (e.g. [ch]G[/ch] or <A>G</A>) with the lyric line below
 * using monospace visual column positions, then converts remaining chord tags to [Chord].
 */
export function mergeTaggedChordsAboveLyrics(rawText: string, tagStyle: 'ug' | 'lacuerda'): string {
  if (!rawText) return '';
  const tagRegex = tagStyle === 'ug'
    ? /\[ch\](.*?)\[\/ch\]/gi
    : /<A>([^<]+)<\/A>/gi;

  const normalized = rawText
    .replace(/\r\n?/g, '\n')
    .replace(/\u00A0/g, ' ');

  const lines = normalized.split('\n');
  const out: string[] = [];

  const isSectionHeader = (line: string) => {
    const t = line.trim();
    return /^\{.*\}$/.test(t) ||
      /^\[(?:Intro|Couplet|Verse|Refrain|Chorus|Pont|Bridge|Outro|Pre-Chorus|Tag|Solo|Interlude|Estrofa|Coro|Puente|Final|Pre-coro)[^\]]*\]$/i.test(t);
  };

  const extractChordPositions = (line: string) => {
    const remainder = line.replace(tagRegex, '').replace(/[\s\-/|.,()*]+/g, '');
    if (remainder.length > 0) return null; // Not a chord-only line

    const positions: { chord: string; col: number }[] = [];
    const re = new RegExp(tagRegex.source, 'gi');
    let lastIndex = 0;
    let visualCol = 0;
    let match: RegExpExecArray | null;

    while ((match = re.exec(line)) !== null) {
      visualCol += match.index - lastIndex;
      const chord = match[1].trim();
      if (chord) {
        positions.push({ chord, col: visualCol });
        visualCol += chord.length;
      }
      lastIndex = re.lastIndex;
    }

    return positions.length > 0 ? positions : null;
  };

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const chordPositions = extractChordPositions(line);

    if (chordPositions) {
      const nextLine = lines[i + 1];
      const nextTrimmed = nextLine?.trim() || '';
      const canMergeWithNext = Boolean(
        nextTrimmed &&
        !isSectionHeader(nextTrimmed) &&
        !extractChordPositions(nextLine)
      );

      if (canMergeWithNext) {
        const cleanLyric = nextLine.replace(/\s+$/g, '');
        let merged = '';
        let lyricIdx = 0;

        for (const pos of chordPositions) {
          const targetIdx = Math.min(pos.col, cleanLyric.length);
          if (targetIdx > lyricIdx) {
            merged += cleanLyric.slice(lyricIdx, targetIdx);
            lyricIdx = targetIdx;
          }
          if (pos.col >= cleanLyric.length && merged.length > 0 && !merged.endsWith(' ')) {
            merged += ' ';
          }
          merged += `[${pos.chord}]`;
        }

        if (lyricIdx < cleanLyric.length) {
          merged += cleanLyric.slice(lyricIdx);
        }

        out.push(merged.trim());
        i += 2;
        continue;
      }

      out.push(chordPositions.map(p => `[${p.chord}]`).join(' '));
      i++;
      continue;
    }

    out.push(line.replace(tagRegex, '[$1]'));
    i++;
  }

  return out.join('\n');
}

