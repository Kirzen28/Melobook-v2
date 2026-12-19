export interface SectionRepeatSource {
  title?: string;
  type?: string;
  repeat?: number;
}

export interface EffectiveSectionRepeatItem {
  index: number;
  title: string;
  catalogRepeat: number;
  effectiveRepeat: number;
  isOverridden: boolean;
}

export const MIN_SECTION_REPEAT = 1;
export const MAX_SECTION_REPEAT = 16;

export function clampSectionRepeat(value: number): number {
  if (!Number.isFinite(value)) return MIN_SECTION_REPEAT;
  return Math.max(MIN_SECTION_REPEAT, Math.min(MAX_SECTION_REPEAT, Math.round(value)));
}

export function resolveSongSectionTitle(section: SectionRepeatSource, index: number): string {
  if (section.title && section.title.trim()) return section.title.trim();
  switch (section.type) {
    case 'verse':
      return `Couplet ${index + 1}`;
    case 'chorus':
      return 'Refrain';
    case 'bridge':
      return 'Pont';
    case 'pre_chorus':
      return 'Pré-refrain';
    case 'intro':
      return 'Intro';
    case 'outro':
      return 'Outro';
    case 'solo':
      return 'Solo';
    case 'interlude':
      return 'Interlude';
    case 'instrumental':
      return 'Instrumental';
    case 'tag':
      return 'Tag';
    case 'finale':
      return 'Finale';
    case 'grid':
      return 'Grille';
    case 'tab':
      return 'Tablature';
    default:
      return section.type && section.type !== 'general' ? section.type : `Section ${index + 1}`;
  }
}

export function buildEffectiveSectionRepeats(
  sections: SectionRepeatSource[] | undefined,
  sectionRepeatsOverride?: Record<number, number>
): EffectiveSectionRepeatItem[] {
  if (!sections || sections.length === 0) return [];
  return sections.map((section, index) => {
    const catalogRepeat = clampSectionRepeat(section.repeat || 1);
    const overrideVal = sectionRepeatsOverride?.[index];
    const hasOverride = overrideVal !== undefined && Number.isFinite(overrideVal);
    const effectiveRepeat = hasOverride ? clampSectionRepeat(overrideVal) : catalogRepeat;
    return {
      index,
      title: resolveSongSectionTitle(section, index),
      catalogRepeat,
      effectiveRepeat,
      isOverridden: hasOverride && effectiveRepeat !== catalogRepeat,
    };
  });
}

export function computeUpdatedSectionRepeatsOverride(
  currentOverrides: Record<number, number> | undefined,
  sectionIdx: number,
  catalogRepeat: number,
  newRepeat: number
): Record<number, number> {
  const next: Record<number, number> = { ...(currentOverrides || {}) };
  const clampedNew = clampSectionRepeat(newRepeat);
  const clampedCatalog = clampSectionRepeat(catalogRepeat);
  if (clampedNew === clampedCatalog) {
    delete next[sectionIdx];
  } else {
    next[sectionIdx] = clampedNew;
  }
  return next;
}

export function summarizeRepeatedSections(
  items: EffectiveSectionRepeatItem[],
  maxVisible = 3
): {
  repeatedItems: EffectiveSectionRepeatItem[];
  visibleItems: EffectiveSectionRepeatItem[];
  overflowCount: number;
} {
  const repeatedItems = items.filter((item) => item.effectiveRepeat > 1);
  const limit = Math.max(1, maxVisible);
  return {
    repeatedItems,
    visibleItems: repeatedItems.slice(0, limit),
    overflowCount: Math.max(0, repeatedItems.length - limit),
  };
}

export function clampRepeatPass(currentPass: number, totalRepeats: number): number {
  const safeTotal = clampSectionRepeat(totalRepeats);
  if (!Number.isFinite(currentPass) || currentPass <= 0) return 0;
  return Math.min(safeTotal, Math.floor(currentPass));
}

export function advanceRepeatPass(currentPass: number, totalRepeats: number): number {
  const safeTotal = clampSectionRepeat(totalRepeats);
  const clamped = clampRepeatPass(currentPass, safeTotal);
  return clamped >= safeTotal ? 0 : clamped + 1;
}
