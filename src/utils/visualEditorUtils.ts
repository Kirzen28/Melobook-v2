import { parseChordPro, parseGridLine, isChordGridToken } from './chordUtils';
import { safeStorageGet, safeStorageSet } from './safeStorage';

export interface VisualItem {
  id: string;
  chord: string;
  lyrics: string;
  annotation?: string;
}

export interface VisualLine {
  id: string;
  type: 'lyrics' | 'empty' | 'comment' | 'comment_italic' | 'comment_box' | 'hash_comment' | 'grid_row' | 'tab_row';
  items: VisualItem[];
  comment?: string;
  gridRaw?: string;
  tabText?: string;
}

export type VisualSectionType =
  | 'verse'
  | 'chorus'
  | 'bridge'
  | 'pre_chorus'
  | 'intro'
  | 'outro'
  | 'solo'
  | 'interlude'
  | 'instrumental'
  | 'tag'
  | 'finale'
  | 'grid'
  | 'tab'
  | 'general'
  | (string & {});

export interface VisualSection {
  id: string;
  type: VisualSectionType;
  title: string;
  vocals: string[];
  repeat?: number;
  blockKind?: 'lyrics' | 'grid' | 'tab' | 'chorus_recall';
  key?: string;
  tempo?: number;
  timeSignature?: string;
  transposeOffset?: number;
  isChorusRecall?: boolean;
  recallLabel?: string;
  linkGroupId?: string;
  isLinkedRecall?: boolean;
  hidden?: boolean;
  lines: VisualLine[];
}

// Generate unique ID
export function generateId(prefix = 'id'): string {
  return `${prefix}_${Math.random().toString(36).substr(2, 9)}_${Date.now().toString(36)}`;
}

const SECTION_TAG_SERIALIZATION_MAP: Record<string, string> = {
  verse: 'verse',
  chorus: 'chorus',
  bridge: 'bridge',
  pre_chorus: 'pre_chorus',
  intro: 'intro',
  outro: 'outro',
  solo: 'solo',
  interlude: 'interlude',
  instrumental: 'instrumental',
  tag: 'tag',
  finale: 'finale',
  grid: 'grid',
  tab: 'tab',
};

function escapeChordProAttr(value: string): string {
  return (value || '').replace(/"/g, '\\"').trim();
}

/**
 * Convert raw ChordPro string into structured VisualSection array
 */
export function chordProToVisualSections(chordProText: string): VisualSection[] {
  const parsed = parseChordPro(chordProText);
  
  if (!parsed.sections || parsed.sections.length === 0) {
    return [
      {
        id: generateId('sec'),
        type: 'verse',
        title: 'Couplet',
        blockKind: 'lyrics',
        vocals: [],
        repeat: 1,
        lines: [
          {
            id: generateId('line'),
            type: 'lyrics',
            items: [{ id: generateId('item'), chord: 'G', lyrics: 'Votre première ligne de chant' }]
          }
        ]
      }
    ];
  }

  const rawSections: VisualSection[] = parsed.sections.map((sec, secIdx) => {
    const lines: VisualLine[] = sec.lines.map((line, lIdx) => {
      if (line.type === 'empty') {
        return {
          id: generateId(`line_${secIdx}_${lIdx}`),
          type: 'empty',
          items: []
        };
      }

      if (line.type === 'comment' || line.type === 'comment_italic' || line.type === 'comment_box') {
        return {
          id: generateId(`line_${secIdx}_${lIdx}`),
          type: line.type,
          items: [],
          comment: line.comment || ''
        };
      }

      if (line.type === 'grid_row') {
        return {
          id: generateId(`line_${secIdx}_${lIdx}`),
          type: 'grid_row',
          items: [],
          gridRaw: line.gridRaw || ''
        };
      }

      if (line.type === 'tab_row') {
        return {
          id: generateId(`line_${secIdx}_${lIdx}`),
          type: 'tab_row',
          items: [],
          tabText: line.tabText ?? ''
        };
      }

      const items: VisualItem[] = line.items.map((it, itIdx) => ({
        id: generateId(`it_${secIdx}_${lIdx}_${itIdx}`),
        chord: it.chord || '',
        lyrics: it.lyrics || '',
        ...(it.annotation ? { annotation: it.annotation } : {})
      }));

      // Ensure at least one item if empty lyrics line
      if (items.length === 0) {
        items.push({
          id: generateId(`it_${secIdx}_${lIdx}_0`),
          chord: '',
          lyrics: ''
        });
      }

      return {
        id: generateId(`line_${secIdx}_${lIdx}`),
        type: 'lyrics',
        items
      };
    });

    // Default title if missing
    let sectionTitle = sec.title || '';
    if (!sectionTitle) {
      if (sec.type === 'chorus') sectionTitle = 'Refrain';
      else if (sec.type === 'bridge') sectionTitle = 'Pont';
      else if (sec.type === 'pre_chorus') sectionTitle = 'Pré refrain';
      else if (sec.type === 'intro') sectionTitle = 'Intro';
      else if (sec.type === 'outro') sectionTitle = 'Outro';
      else if (sec.type === 'solo') sectionTitle = 'Solo';
      else if (sec.type === 'interlude') sectionTitle = 'Interlude';
      else if (sec.type === 'instrumental') sectionTitle = 'Instrumental';
      else if (sec.type === 'tag') sectionTitle = 'Tag';
      else if (sec.type === 'finale') sectionTitle = 'Finale';
      else if (sec.type === 'grid') sectionTitle = 'Grille';
      else if (sec.type === 'tab') sectionTitle = 'Tablature';
      else if (sec.type === 'verse') sectionTitle = 'Couplet';
      else sectionTitle = SECTION_TYPES_CONFIG[sec.type]?.label || sec.type || 'Section';
    }

    const isRecall = Boolean(sec.isSectionRecall || sec.isChorusRecall);
    const inferredBlockKind: VisualSection['blockKind'] =
      sec.blockKind === 'chorus_recall'
        ? 'chorus_recall'
        : sec.blockKind || (sec.type === 'grid' ? 'grid' : sec.type === 'tab' ? 'tab' : 'lyrics');

    return {
      id: generateId(`sec_${secIdx}`),
      type: sec.type || 'general',
      title: sectionTitle,
      blockKind: inferredBlockKind,
      vocals: sec.vocals || (sec.vocal ? [sec.vocal] : []),
      repeat: sec.repeat || 1,
      ...(sec.key ? { key: sec.key } : {}),
      ...(sec.tempo ? { tempo: sec.tempo } : {}),
      ...(sec.timeSignature ? { timeSignature: sec.timeSignature } : {}),
      ...(sec.transposeOffset ? { transposeOffset: sec.transposeOffset } : {}),
      ...(sec.isChorusRecall ? { isChorusRecall: true } : {}),
      ...(isRecall ? { isLinkedRecall: true } : {}),
      ...(sec.recallLabel ? { recallLabel: sec.recallLabel } : {}),
      ...(sec.hidden ? { hidden: true } : {}),
      lines
    };
  });

  // Group primary sections with their {chorus} / {recall} occurrences under a shared linkGroupId
  for (let i = 0; i < rawSections.length; i++) {
    const sec = rawSections[i];
    if (!sec.isLinkedRecall || sec.blockKind === 'chorus_recall') continue;

    const targetLabel = (sec.recallLabel || sec.title || '').trim().toLowerCase();
    const targetType = (sec.type || '').trim().toLowerCase();

    const findPrimary = (candidates: VisualSection[]): VisualSection | undefined => {
      if (targetLabel && targetType) {
        const exact = [...candidates].reverse().find(
          c => !c.isLinkedRecall && (c.title || '').trim().toLowerCase() === targetLabel && (c.type || '').toLowerCase() === targetType
        );
        if (exact) return exact;
      }
      if (targetLabel) {
        const byLabel = [...candidates].reverse().find(
          c => !c.isLinkedRecall && (c.title || '').trim().toLowerCase() === targetLabel
        );
        if (byLabel) return byLabel;
      }
      if (targetType && targetType !== 'general') {
        const byType = [...candidates].reverse().find(
          c => !c.isLinkedRecall && (c.type || '').toLowerCase() === targetType
        );
        if (byType) return byType;
      }
      return undefined;
    };

    const primary = findPrimary(rawSections.slice(0, i)) || findPrimary(rawSections);
    if (primary) {
      const groupId = primary.linkGroupId || generateId('link');
      primary.linkGroupId = groupId;
      sec.linkGroupId = groupId;
      sec.recallLabel = primary.title;
    } else {
      sec.isLinkedRecall = false;
    }
  }

  return rawSections;
}

/**
 * Split a section title into its base label and optional trailing number (e.g. "Couplet 2" -> { baseLabel: "Couplet", sectionNumber: "2" }).
 */
export function parseSectionTitleNumber(
  title: string | undefined,
  sectionType: string
): { baseLabel: string; sectionNumber: string } {
  const fallbackLabel = getSectionTypeConfig(sectionType).label || sectionType || 'Section';
  const trimmed = (title || '').trim();
  if (!trimmed) {
    return { baseLabel: fallbackLabel, sectionNumber: '' };
  }
  const match = trimmed.match(/^(.*?)\s+(\d+)$/);
  if (match && match[1].trim()) {
    return {
      baseLabel: match[1].trim(),
      sectionNumber: match[2],
    };
  }
  return {
    baseLabel: trimmed,
    sectionNumber: '',
  };
}

/**
 * Compose a section title from a base label and an optional manual number.
 */
export function composeSectionTitle(baseLabel: string, sectionNumber: string): string {
  const cleanBase = (baseLabel || '').trim() || 'Section';
  const cleanNum = (sectionNumber || '').trim();
  return cleanNum ? `${cleanBase} ${cleanNum}` : cleanBase;
}

/**
 * Deep-clone VisualLine array with fresh line and item IDs.
 */
export function cloneVisualLines(lines: VisualLine[]): VisualLine[] {
  return (lines || []).map((l) => ({
    ...l,
    id: generateId('line'),
    items: (l.items || []).map((it) => ({
      ...it,
      id: generateId('it'),
    })),
  }));
}

/**
 * Deep-clone a VisualSection as an independent copy (without link group binding).
 */
export function cloneVisualSection(source: VisualSection): VisualSection {
  return {
    ...source,
    id: generateId('sec'),
    linkGroupId: undefined,
    isLinkedRecall: undefined,
    isChorusRecall: source.blockKind === 'chorus_recall' ? source.isChorusRecall : undefined,
    recallLabel: source.blockKind === 'chorus_recall' ? source.recallLabel : undefined,
    vocals: [...(source.vocals || [])],
    repeat: source.repeat || 1,
    lines: cloneVisualLines(source.lines || []),
  };
}

/**
 * Create a bidirectionally linked occurrence of an existing section.
 */
export function createLinkedSectionOccurrence(source: VisualSection): {
  updatedSource: VisualSection;
  linkedSection: VisualSection;
} {
  const groupId = source.linkGroupId || generateId('link');
  const normalizedBlockKind =
    source.blockKind === 'chorus_recall'
      ? 'lyrics'
      : source.blockKind || (source.type === 'grid' ? 'grid' : source.type === 'tab' ? 'tab' : 'lyrics');

  const updatedSource: VisualSection = {
    ...source,
    linkGroupId: groupId,
    blockKind: normalizedBlockKind,
  };

  const linkedSection: VisualSection = {
    ...source,
    id: generateId('sec'),
    blockKind: normalizedBlockKind,
    linkGroupId: groupId,
    isLinkedRecall: true,
    isChorusRecall: source.type === 'chorus' ? true : undefined,
    recallLabel: source.title,
    vocals: [...(source.vocals || [])],
    repeat: 1,
    lines: cloneVisualLines(source.lines || []),
  };

  return { updatedSource, linkedSection };
}

/**
 * Normalize linkGroupIds after deletion/unlinking so single-member groups do not linger.
 */
export function cleanupOrphanLinkGroups(sections: VisualSection[]): VisualSection[] {
  const counts = new Map<string, number>();
  sections.forEach((sec) => {
    if (sec.linkGroupId) {
      counts.set(sec.linkGroupId, (counts.get(sec.linkGroupId) || 0) + 1);
    }
  });

  const seen = new Set<string>();
  return sections.map((sec) => {
    if (!sec.linkGroupId) return sec;
    const count = counts.get(sec.linkGroupId) || 0;
    if (count <= 1) {
      return {
        ...sec,
        linkGroupId: undefined,
        isLinkedRecall: undefined,
        isChorusRecall: sec.blockKind === 'chorus_recall' ? sec.isChorusRecall : undefined,
        recallLabel: sec.blockKind === 'chorus_recall' ? sec.recallLabel : undefined,
      };
    }
    const isFirst = !seen.has(sec.linkGroupId);
    seen.add(sec.linkGroupId);
    return {
      ...sec,
      isLinkedRecall: !isFirst,
      isChorusRecall: !isFirst && sec.type === 'chorus' ? true : undefined,
      recallLabel: !isFirst ? sec.title : undefined,
    };
  });
}

/**
 * Propagate shared content/metadata changes bidirectionally across all sections in the same link group.
 * Per-occurrence repeat count and vocal arrangement remain independent.
 */
export function syncLinkedSectionUpdate(
  sections: VisualSection[],
  updated: VisualSection
): VisualSection[] {
  const prev = sections.find((s) => s.id === updated.id);
  const groupId = updated.linkGroupId;

  if (!groupId) {
    return sections.map((s) => (s.id === updated.id ? updated : s));
  }

  const sharedUnchanged =
    prev &&
    prev.lines === updated.lines &&
    prev.title === updated.title &&
    prev.type === updated.type &&
    prev.blockKind === updated.blockKind &&
    prev.key === updated.key &&
    prev.tempo === updated.tempo &&
    prev.timeSignature === updated.timeSignature &&
    prev.transposeOffset === updated.transposeOffset;

  if (sharedUnchanged) {
    return sections.map((s) => (s.id === updated.id ? updated : s));
  }

  return sections.map((sec) => {
    if (sec.id === updated.id) return updated;
    if (sec.linkGroupId !== groupId) return sec;
    return {
      ...sec,
      type: updated.type,
      title: updated.title,
      blockKind: updated.blockKind,
      key: updated.key,
      tempo: updated.tempo,
      timeSignature: updated.timeSignature,
      transposeOffset: updated.transposeOffset,
      isChorusRecall: sec.isLinkedRecall && updated.type === 'chorus' ? true : undefined,
      recallLabel: sec.isLinkedRecall ? updated.title : undefined,
      lines: cloneVisualLines(updated.lines || []),
    };
  });
}

/**
 * Detach a section from its link group so it becomes independently editable.
 */
export function unlinkVisualSection(
  sections: VisualSection[],
  sectionId: string
): VisualSection[] {
  const detached = sections.map((sec) => {
    if (sec.id !== sectionId) return sec;
    return {
      ...sec,
      linkGroupId: undefined,
      isLinkedRecall: undefined,
      isChorusRecall: undefined,
      recallLabel: undefined,
      blockKind: sec.blockKind === 'chorus_recall' ? 'lyrics' : sec.blockKind,
    };
  });
  return cleanupOrphanLinkGroups(detached);
}

/**
 * Extract a concise single-line preview snippet from a section for compact structure cards.
 */
export function getSectionPreviewLine(section: VisualSection): string {
  if (section.blockKind === 'chorus_recall' || (section.isChorusRecall && (!section.lines || section.lines.length === 0))) {
    const target = (section.recallLabel || section.title || 'Refrain').trim();
    return `Rappel {chorus} · ${target}`;
  }
  for (const line of section.lines || []) {
    if (line.type === 'empty') continue;
    if (line.type === 'grid_row' && line.gridRaw?.trim()) {
      return line.gridRaw.trim();
    }
    if (line.type === 'tab_row' && line.tabText?.trim()) {
      return line.tabText.trim();
    }
    if ((line.type === 'comment' || line.type === 'comment_italic' || line.type === 'comment_box') && line.comment?.trim()) {
      return line.comment.trim();
    }
    if (line.type === 'lyrics') {
      const lyricsText = (line.items || []).map((it) => it.lyrics || '').join('').trim();
      if (lyricsText) return lyricsText;
      const chordsText = (line.items || []).map((it) => it.chord || '').filter(Boolean).join(' ').trim();
      if (chordsText) return chordsText;
    }
  }
  return 'Section vide';
}

/**
 * Convert VisualSection array and metadata back into normalized ChordPro v6 text
 */
export function visualSectionsToChordPro(
  sections: VisualSection[],
  metadata?: {
    title?: string;
    artist?: string;
    album?: string;
    key?: string;
    tempo?: number;
    bpm?: number;
    timeSignature?: string;
    duration?: string;
    capo?: number;
    ccli?: string;
    copyright?: string;
    youtubeUrl?: string;
    audioUrl?: string;
    spotifyUrl?: string;
  }
): string {
  const lines: string[] = [];

  // Metadata headers
  if (metadata?.title) lines.push(`{title: ${metadata.title}}`);
  if (metadata?.artist) lines.push(`{artist: ${metadata.artist}}`);
  if (metadata?.album) lines.push(`{album: ${metadata.album}}`);
  if (metadata?.key) lines.push(`{key: ${metadata.key}}`);
  const resolvedTempo = metadata?.bpm || metadata?.tempo;
  if (resolvedTempo) lines.push(`{tempo: ${resolvedTempo}}`);
  if (metadata?.timeSignature) lines.push(`{time: ${metadata.timeSignature}}`);
  if (metadata?.duration) lines.push(`{duration: ${metadata.duration}}`);
  if (metadata?.capo && metadata.capo > 0) lines.push(`{capo: ${metadata.capo}}`);
  if (metadata?.ccli) lines.push(`{ccli: ${metadata.ccli}}`);
  if (metadata?.copyright) lines.push(`{copyright: ${metadata.copyright}}`);
  if (metadata?.youtubeUrl) lines.push(`{youtube: ${metadata.youtubeUrl}}`);
  if (metadata?.audioUrl) lines.push(`{audio: ${metadata.audioUrl}}`);
  if (metadata?.spotifyUrl) lines.push(`{spotify: ${metadata.spotifyUrl}}`);

  if (lines.length > 0) {
    lines.push('');
  }

  const seenLinkGroups = new Set<string>();

  sections.forEach((sec, sIdx) => {
    const effectiveKind = sec.blockKind || (sec.type === 'grid' ? 'grid' : sec.type === 'tab' ? 'tab' : 'lyrics');

    if (sec.linkGroupId) {
      if (seenLinkGroups.has(sec.linkGroupId)) {
        const targetLabel = (sec.title || sec.recallLabel || '').trim();
        const attrs: string[] = [];
        const isChorusLink = sec.type === 'chorus' && effectiveKind === 'lyrics';

        if (isChorusLink) {
          if (targetLabel && targetLabel.toLowerCase() !== 'refrain') {
            attrs.push(`label="${escapeChordProAttr(targetLabel)}"`);
          }
          if (sec.repeat && sec.repeat > 1) {
            attrs.push(`repeat="${sec.repeat}"`);
          }
          if (sec.vocals && sec.vocals.length > 0) {
            const cleanVocals = sec.vocals.map(v => v.trim()).filter(Boolean);
            if (cleanVocals.length > 0) {
              attrs.push(`vocal="${escapeChordProAttr(cleanVocals.join(', '))}"`);
            }
          }
          if (sec.hidden) {
            attrs.push('hidden="true"');
          }
          lines.push(attrs.length > 0 ? `{chorus: ${attrs.join(' ')}}` : '{chorus}');
        } else {
          const recallType = effectiveKind === 'grid'
            ? 'grid'
            : effectiveKind === 'tab'
              ? 'tab'
              : (SECTION_TAG_SERIALIZATION_MAP[(sec.type || '').toLowerCase()] || sec.type || 'general');
          if (targetLabel) {
            attrs.push(`label="${escapeChordProAttr(targetLabel)}"`);
          }
          if (recallType) {
            attrs.push(`type="${escapeChordProAttr(recallType)}"`);
          }
          if (sec.repeat && sec.repeat > 1) {
            attrs.push(`repeat="${sec.repeat}"`);
          }
          if (sec.vocals && sec.vocals.length > 0) {
            const cleanVocals = sec.vocals.map(v => v.trim()).filter(Boolean);
            if (cleanVocals.length > 0) {
              attrs.push(`vocal="${escapeChordProAttr(cleanVocals.join(', '))}"`);
            }
          }
          if (sec.hidden) {
            attrs.push('hidden="true"');
          }
          lines.push(attrs.length > 0 ? `{recall: ${attrs.join(' ')}}` : '{recall}');
        }

        if (sIdx < sections.length - 1) lines.push('');
        return;
      }
      seenLinkGroups.add(sec.linkGroupId);
    }

    const isOrphanChorusRecall = !sec.linkGroupId && (sec.blockKind === 'chorus_recall' || sec.isChorusRecall);
    if (isOrphanChorusRecall) {
      const targetLabel = (sec.recallLabel || sec.title || '').trim();
      const attrs: string[] = [];
      if (targetLabel && targetLabel.toLowerCase() !== 'refrain') {
        attrs.push(`label="${escapeChordProAttr(targetLabel)}"`);
      }
      if (sec.repeat && sec.repeat > 1) {
        attrs.push(`repeat="${sec.repeat}"`);
      }
      if (sec.vocals && sec.vocals.length > 0) {
        const cleanVocals = sec.vocals.map(v => v.trim()).filter(Boolean);
        if (cleanVocals.length > 0) {
          attrs.push(`vocal="${escapeChordProAttr(cleanVocals.join(', '))}"`);
        }
      }
      if (sec.hidden) {
        attrs.push('hidden="true"');
      }
      lines.push(attrs.length > 0 ? `{chorus: ${attrs.join(' ')}}` : '{chorus}');
      if (sIdx < sections.length - 1) lines.push('');
      return;
    }
    const typeKey = effectiveKind === 'grid'
      ? 'grid'
      : effectiveKind === 'tab'
        ? 'tab'
        : (SECTION_TAG_SERIALIZATION_MAP[(sec.type || '').toLowerCase()] || 'part');

    const label = escapeChordProAttr(sec.title || getSectionTypeConfig(sec.type).label || 'Section');
    lines.push(`{start_of_${typeKey}: label="${label}"${sec.hidden ? ' hidden="true"' : ''}}`);

    // Dedicated ChordPro v6 block-scoped directives
    if (sec.repeat && sec.repeat > 1) {
      lines.push(`{repeat: ${sec.repeat}}`);
    }
    if (sec.vocals && sec.vocals.length > 0) {
      const cleanVocals = sec.vocals.map(v => v.trim()).filter(Boolean);
      if (cleanVocals.length > 0) {
        lines.push(`{vocal: ${cleanVocals.join(', ')}}`);
      }
    }
    if (sec.key && sec.key.trim()) {
      lines.push(`{key: ${sec.key.trim()}}`);
    }
    if (typeof sec.transposeOffset === 'number' && sec.transposeOffset !== 0) {
      lines.push(`{transpose: ${sec.transposeOffset > 0 ? `+${sec.transposeOffset}` : sec.transposeOffset}}`);
    }
    if (sec.tempo && sec.tempo > 0) {
      lines.push(`{tempo: ${sec.tempo}}`);
    }
    if (sec.timeSignature && sec.timeSignature.trim()) {
      lines.push(`{time: ${sec.timeSignature.trim()}}`);
    }

    // Lines in section
    sec.lines.forEach((line) => {
      if (line.type === 'empty') {
        lines.push('');
        return;
      }
      if (line.type === 'comment') {
        lines.push(`{c: ${line.comment || ''}}`);
        return;
      }
      if (line.type === 'comment_italic') {
        lines.push(`{ci: ${line.comment || ''}}`);
        return;
      }
      if (line.type === 'comment_box') {
        lines.push(`{cb: ${line.comment || ''}}`);
        return;
      }
      if (line.type === 'hash_comment') {
        lines.push(`# ${line.comment || ''}`);
        return;
      }
      if (line.type === 'grid_row') {
        lines.push(line.gridRaw || '');
        return;
      }
      if (line.type === 'tab_row') {
        lines.push(line.tabText ?? '');
        return;
      }

      let lineStr = '';
      line.items.forEach((it) => {
        if (it.annotation && it.annotation.trim()) {
          lineStr += `[*${it.annotation.trim()}]`;
        }
        if (it.chord && it.chord.trim()) {
          lineStr += `[${it.chord.trim()}]`;
        }
        lineStr += it.lyrics || '';
      });

      lines.push(lineStr);
    });

    lines.push(`{end_of_${typeKey}}`);

    if (sIdx < sections.length - 1) {
      lines.push('');
    }
  });

  return lines.join('\n');
}

/**
 * Extract all unique chords currently used in the visual sections (lyrics + chord grids)
 */
export function extractAllChordsFromSections(sections: VisualSection[]): string[] {
  const set = new Set<string>();
  sections.forEach(sec => {
    if (sec.blockKind === 'chorus_recall' || sec.isChorusRecall) return;
    sec.lines.forEach(line => {
      if (line.type === 'grid_row' && line.gridRaw) {
        const bars = parseGridLine(line.gridRaw);
        bars.forEach(bar => {
          bar.beats.forEach(beat => {
            if (isChordGridToken(beat)) {
              set.add(beat.trim());
            }
          });
        });
      } else if (line.type === 'lyrics') {
        line.items.forEach(it => {
          if (it.chord && it.chord.trim()) {
            set.add(it.chord.trim());
          }
        });
      }
    });
  });
  return Array.from(set);
}

/**
 * Insert a chord at a specific character offset in a line's text
 */
export function insertChordInLine(line: VisualLine, charOffset: number, newChord: string): VisualLine {
  if (line.type === 'empty') {
    return {
      ...line,
      type: 'lyrics',
      items: [{ id: generateId('it'), chord: newChord, lyrics: '' }]
    };
  }

  let accumulatedLength = 0;
  const newItems: VisualItem[] = [];
  let chordInserted = false;

  for (let i = 0; i < line.items.length; i++) {
    const item = line.items[i];
    const lyrics = item.lyrics || '';
    const itemLen = lyrics.length;

    if (!chordInserted && charOffset <= accumulatedLength + itemLen) {
      const splitIndex = Math.max(0, Math.min(itemLen, charOffset - accumulatedLength));
      
      if (splitIndex === 0) {
        if (!item.chord) {
          // Replace empty chord with new chord
          newItems.push({
            ...item,
            chord: newChord
          });
        } else {
          // Prepend new chord item with empty lyrics
          newItems.push({
            id: generateId('it'),
            chord: newChord,
            lyrics: ''
          });
          newItems.push(item);
        }
      } else if (splitIndex === itemLen) {
        newItems.push(item);
        newItems.push({
          id: generateId('it'),
          chord: newChord,
          lyrics: ''
        });
      } else {
        // Split item in two
        const beforeText = lyrics.slice(0, splitIndex);
        const afterText = lyrics.slice(splitIndex);

        newItems.push({
          id: item.id,
          chord: item.chord,
          lyrics: beforeText
        });

        newItems.push({
          id: generateId('it'),
          chord: newChord,
          lyrics: afterText
        });
      }
      chordInserted = true;
    } else {
      newItems.push(item);
    }

    accumulatedLength += itemLen;
  }

  if (!chordInserted) {
    newItems.push({
      id: generateId('it'),
      chord: newChord,
      lyrics: ''
    });
  }

  return {
    ...line,
    items: newItems
  };
}

/**
 * Merge adjacent items in a line if both have empty chords
 */
export function cleanUpLineItems(items: VisualItem[]): VisualItem[] {
  const result: VisualItem[] = [];
  for (const it of items) {
    if (result.length > 0 && !result[result.length - 1].chord && !it.chord) {
      result[result.length - 1].lyrics += it.lyrics;
    } else {
      result.push({ ...it });
    }
  }
  return result.length > 0 ? result : [{ id: generateId('it'), chord: '', lyrics: '' }];
}

/**
 * Section type presets configuration
 */
export interface SectionTypeConfig {
  label: string;
  badgeBg: string;
  badgeBorder: string;
  badgeText: string;
  borderAccent: string;
  cardBorder: string;
}

export const SECTION_TYPES_CONFIG: Record<string, SectionTypeConfig> = {
  verse: {
    label: 'Couplet',
    badgeBg: 'bg-blue-600/20',
    badgeBorder: 'border-blue-500/40',
    badgeText: 'text-blue-300',
    borderAccent: 'border-l-blue-500',
    cardBorder: 'border-blue-500/60 hover:border-blue-400'
  },
  chorus: {
    label: 'Refrain',
    badgeBg: 'bg-amber-600/20',
    badgeBorder: 'border-amber-500/40',
    badgeText: 'text-amber-300',
    borderAccent: 'border-l-amber-500',
    cardBorder: 'border-amber-500/60 hover:border-amber-400'
  },
  pre_chorus: {
    label: 'Pré refrain',
    badgeBg: 'bg-pink-600/20',
    badgeBorder: 'border-pink-500/40',
    badgeText: 'text-pink-300',
    borderAccent: 'border-l-pink-500',
    cardBorder: 'border-pink-500/60 hover:border-pink-400'
  },
  bridge: {
    label: 'Pont',
    badgeBg: 'bg-purple-600/20',
    badgeBorder: 'border-purple-500/40',
    badgeText: 'text-purple-300',
    borderAccent: 'border-l-purple-500',
    cardBorder: 'border-purple-500/60 hover:border-purple-400'
  },
  intro: {
    label: 'Intro',
    badgeBg: 'bg-cyan-600/20',
    badgeBorder: 'border-cyan-500/40',
    badgeText: 'text-cyan-300',
    borderAccent: 'border-l-cyan-500',
    cardBorder: 'border-cyan-500/60 hover:border-cyan-400'
  },
  outro: {
    label: 'Outro',
    badgeBg: 'bg-rose-600/20',
    badgeBorder: 'border-rose-500/40',
    badgeText: 'text-rose-300',
    borderAccent: 'border-l-rose-500',
    cardBorder: 'border-rose-500/60 hover:border-rose-400'
  },
  solo: {
    label: 'Solo',
    badgeBg: 'bg-orange-600/20',
    badgeBorder: 'border-orange-500/40',
    badgeText: 'text-orange-300',
    borderAccent: 'border-l-orange-500',
    cardBorder: 'border-orange-500/60 hover:border-orange-400'
  },
  interlude: {
    label: 'Interlude',
    badgeBg: 'bg-indigo-600/20',
    badgeBorder: 'border-indigo-500/40',
    badgeText: 'text-indigo-300',
    borderAccent: 'border-l-indigo-500',
    cardBorder: 'border-indigo-500/60 hover:border-indigo-400'
  },
  instrumental: {
    label: 'Instrumental',
    badgeBg: 'bg-emerald-600/20',
    badgeBorder: 'border-emerald-500/40',
    badgeText: 'text-emerald-300',
    borderAccent: 'border-l-emerald-500',
    cardBorder: 'border-emerald-500/60 hover:border-emerald-400'
  },
  tag: {
    label: 'Tag',
    badgeBg: 'bg-fuchsia-600/20',
    badgeBorder: 'border-fuchsia-500/40',
    badgeText: 'text-fuchsia-300',
    borderAccent: 'border-l-fuchsia-500',
    cardBorder: 'border-fuchsia-500/60 hover:border-fuchsia-400'
  },
  finale: {
    label: 'Finale',
    badgeBg: 'bg-red-600/20',
    badgeBorder: 'border-red-500/40',
    badgeText: 'text-red-300',
    borderAccent: 'border-l-red-500',
    cardBorder: 'border-red-500/60 hover:border-red-400'
  },
  grid: {
    label: 'Grille',
    badgeBg: 'bg-amber-600/20',
    badgeBorder: 'border-amber-500/40',
    badgeText: 'text-amber-300',
    borderAccent: 'border-l-amber-500',
    cardBorder: 'border-amber-500/60 hover:border-amber-400'
  },
  tab: {
    label: 'Tablature',
    badgeBg: 'bg-sky-600/20',
    badgeBorder: 'border-sky-500/40',
    badgeText: 'text-sky-300',
    borderAccent: 'border-l-sky-500',
    cardBorder: 'border-sky-500/60 hover:border-sky-400'
  },
  general: {
    label: 'Autre',
    badgeBg: 'bg-gray-600/20',
    badgeBorder: 'border-gray-500/40',
    badgeText: 'text-gray-300',
    borderAccent: 'border-l-gray-500',
    cardBorder: 'border-gray-500/60 hover:border-gray-400'
  }
};

export const STANDARD_SECTION_TYPES = [
  { key: 'verse', label: 'Couplet' },
  { key: 'chorus', label: 'Refrain' },
  { key: 'pre_chorus', label: 'Pré refrain' },
  { key: 'bridge', label: 'Pont' },
  { key: 'intro', label: 'Intro' },
  { key: 'outro', label: 'Outro' },
  { key: 'solo', label: 'Solo' },
  { key: 'interlude', label: 'Interlude' },
  { key: 'instrumental', label: 'Instrumental' },
  { key: 'tag', label: 'Tag' },
  { key: 'finale', label: 'Finale' },
  { key: 'grid', label: 'Grille' },
  { key: 'tab', label: 'Tablature' },
  { key: 'general', label: 'Autre' },
] as const;

export const CUSTOM_SECTION_TYPES_KEY = 'songbook_custom_section_types';

export function getCustomSectionTypes(): string[] {
  try {
    const raw = safeStorageGet(CUSTOM_SECTION_TYPES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.filter(Boolean);
    }
  } catch (e) {
    console.error('Failed to load custom section types', e);
  }
  return [];
}

export function saveCustomSectionType(name: string): string[] {
  const trimmed = name.trim();
  if (!trimmed) return getCustomSectionTypes();
  const current = getCustomSectionTypes();
  if (!current.some(t => t.toLowerCase() === trimmed.toLowerCase())) {
    const updated = [...current, trimmed];
    try {
      safeStorageSet(CUSTOM_SECTION_TYPES_KEY, JSON.stringify(updated));
    } catch (e) {
      console.error('Failed to save custom section type', e);
    }
    return updated;
  }
  return current;
}

export function deleteCustomSectionType(name: string): string[] {
  const current = getCustomSectionTypes();
  const updated = current.filter(t => t.toLowerCase() !== name.toLowerCase());
  try {
    safeStorageSet(CUSTOM_SECTION_TYPES_KEY, JSON.stringify(updated));
  } catch (e) {
    console.error('Failed to delete custom section type', e);
  }
  return updated;
}

export function getSectionTypeConfig(type: string, customLabel?: string): SectionTypeConfig {
  if (SECTION_TYPES_CONFIG[type]) {
    return SECTION_TYPES_CONFIG[type];
  }
  const lowerType = (type || '').toLowerCase();
  for (const [key, conf] of Object.entries(SECTION_TYPES_CONFIG)) {
    if (key.toLowerCase() === lowerType || conf.label.toLowerCase() === lowerType) {
      return conf;
    }
  }

  return {
    label: customLabel || type || 'Autre',
    badgeBg: 'bg-teal-600/20',
    badgeBorder: 'border-teal-500/40',
    badgeText: 'text-teal-300',
    borderAccent: 'border-l-teal-500',
    cardBorder: 'border-teal-500/60 hover:border-teal-400'
  };
}

export const COMMON_VOCAL_PRESETS = [
  'Unisson',
  'Lead',
  '2e voix',
  '3e voix',
  'Chœur',
  'Harmonie',
  'Soprano',
  'Alto',
  'Ténor',
  'Basse',
  'Tous'
];

export const EDITOR_FOCUS_SECTION_KEY = 'melobook_editor_focus_section';
