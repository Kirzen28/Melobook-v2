import { clampSectionRepeat, resolveSongSectionTitle, type SectionRepeatSource } from './sectionRepeatUtils.ts';

export interface SectionJumpItem {
  index: number;
  entryId?: string;
  sourceIndex?: number;
  shortLabel: string;
  fullTitle: string;
  type: string;
  repeat: number;
  isRecall: boolean;
  isDuplicate?: boolean;
  hidden?: boolean;
}

function extractTrailingNumber(text: string): string {
  const match = text.match(/(\d+)\s*$/);
  return match ? match[1] : '';
}

export function abbreviateSectionLabel(section: SectionRepeatSource, index: number): string {
  const rawTitle = (section.title || '').trim();
  const type = (section.type || '').toLowerCase();
  const num = extractTrailingNumber(rawTitle);

  if (type === 'pre_chorus' || /^pr[eé][\s-]*refrain/i.test(rawTitle) || /^pre[\s-]*chorus/i.test(rawTitle)) {
    return num ? `PR${num}` : 'PR';
  }
  if (type === 'chorus' || /^(refrain|chorus)/i.test(rawTitle)) {
    return num ? `R${num}` : 'R';
  }
  if (type === 'verse' || /^(couplet|verse)/i.test(rawTitle)) {
    return `C${num || index + 1}`;
  }
  if (type === 'bridge' || /^(pont|bridge)/i.test(rawTitle)) {
    return num ? `P${num}` : 'P';
  }
  if (type === 'intro' || /^intro/i.test(rawTitle)) return num ? `I${num}` : 'I';
  if (type === 'outro' || /^outro/i.test(rawTitle)) return num ? `O${num}` : 'O';
  if (type === 'solo' || /^solo/i.test(rawTitle)) return num ? `S${num}` : 'S';
  if (type === 'tag' || /^tag/i.test(rawTitle)) return num ? `T${num}` : 'T';
  if (type === 'finale' || /^final/i.test(rawTitle)) return num ? `F${num}` : 'F';
  if (type === 'interlude' || /^interlude/i.test(rawTitle)) return num ? `Int${num}` : 'Int';
  if (type === 'instrumental' || /^instr/i.test(rawTitle)) return num ? `Inst${num}` : 'Inst';
  if (type === 'grid' || /^grille/i.test(rawTitle)) return num ? `G${num}` : 'G';
  if (type === 'tab' || /^tab/i.test(rawTitle)) return num ? `Tab${num}` : 'Tab';

  if (rawTitle) {
    const clean = rawTitle.replace(/\s+/g, ' ');
    return clean.length <= 5 ? clean : `${clean.slice(0, 4).trim()}.`;
  }
  return `S${index + 1}`;
}

export interface SectionJumpMeta {
  entryId?: string;
  sourceIndex?: number;
  hidden?: boolean;
  isDuplicate?: boolean;
  isRecall?: boolean;
}

export function buildSectionJumpItems(
  sections: Array<SectionRepeatSource & { isChorusRecall?: boolean; isSectionRecall?: boolean; hidden?: boolean }> | undefined,
  sectionRepeatsOverride?: Record<number, number>,
  metaByIndex?: SectionJumpMeta[]
): SectionJumpItem[] {
  if (!sections || sections.length === 0) return [];
  return sections.map((section, index) => {
    const meta = metaByIndex?.[index];
    const repeatKey = meta?.sourceIndex ?? index;
    const catalogRepeat = clampSectionRepeat(section.repeat || 1);
    const overrideVal = sectionRepeatsOverride?.[repeatKey];
    const hasOverride = overrideVal !== undefined && Number.isFinite(overrideVal);
    const repeat = hasOverride ? clampSectionRepeat(overrideVal) : catalogRepeat;
    return {
      index,
      ...(meta?.entryId ? { entryId: meta.entryId } : {}),
      sourceIndex: repeatKey,
      shortLabel: abbreviateSectionLabel(section, repeatKey),
      fullTitle: resolveSongSectionTitle(section, repeatKey),
      type: section.type || 'general',
      repeat,
      isRecall: Boolean(meta?.isRecall ?? (section.isChorusRecall || section.isSectionRecall)),
      ...(meta?.isDuplicate ? { isDuplicate: true } : {}),
      ...(meta?.hidden ?? section.hidden ? { hidden: true } : {}),
    };
  });
}

export function findActiveSectionIndex(
  sectionTops: number[],
  scrollTop: number,
  thresholdOffset = 96
): number {
  if (sectionTops.length === 0) return 0;
  const cursor = scrollTop + thresholdOffset;
  let active = 0;
  for (let i = 0; i < sectionTops.length; i += 1) {
    if (sectionTops[i] <= cursor) {
      active = i;
    } else {
      break;
    }
  }
  return active;
}
