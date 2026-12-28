export interface DurationEstimateInput {
  contentChordPro?: string | null;
  tempo?: number | null;
}

/**
 * Estime la durée d'un chant en secondes à partir des paroles/accords ChordPro et du tempo.
 * Retourne 0 si le contenu est vide ; sinon valeur arrondie à 15 s et bornée entre 1 min et 10 min.
 */
export function estimateSongDurationSeconds(input: DurationEstimateInput): number {
  const raw = (input.contentChordPro || '').trim();
  if (!raw) return 0;

  const lines = raw.split(/\r?\n/);
  let lyricLines = 0;
  let chordOnlyLines = 0;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    // Ignorer commentaires # et directives ChordPro {...}
    if (trimmed.startsWith('#') || /^\{[^}]*\}$/.test(trimmed)) continue;

    const withoutDirectives = trimmed.replace(/\{[^}]*\}/g, '');
    const withoutCues = withoutDirectives.replace(/\[\*[^\]]*\]/g, '');
    const hasChord = /\[[^\]]+\]/.test(withoutCues);
    const lyricsOnly = withoutCues.replace(/\[[^\]]+\]/g, '').trim();

    if (lyricsOnly.length > 0) {
      lyricLines += 1;
    } else if (hasChord) {
      chordOnlyLines += 1;
    }
  }

  if (lyricLines === 0 && chordOnlyLines === 0) return 0;

  const rawTempo = typeof input.tempo === 'number' && Number.isFinite(input.tempo) && input.tempo > 0
    ? input.tempo
    : 80;
  const clampedTempo = Math.min(180, Math.max(50, rawTempo));
  const secondsPerBeat = 60 / clampedTempo;

  // ~2 mesures de 4 temps par ligne chantée, ~1 mesure par ligne purement instrumentale, + marge intro/fin
  const rawSeconds = lyricLines * (8 * secondsPerBeat) + chordOnlyLines * (4 * secondsPerBeat) + 16;
  const rounded = Math.round(rawSeconds / 15) * 15;
  return Math.min(600, Math.max(60, rounded));
}
