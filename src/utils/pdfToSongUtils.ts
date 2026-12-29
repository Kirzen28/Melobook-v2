import { cleanImportedChordPro } from './chordUtils';
import { detectSongLanguage } from './languageUtils';

export const MAX_GEMINI_PDF_BYTES = 7 * 1024 * 1024;

export type PdfConversionMethod = 'local' | 'gemini';
export type PdfConversionMode = 'local' | 'gemini' | 'compare';

export interface PdfPositionedTextItem {
  str: string;
  x: number;
  y: number;
  width: number;
  height?: number;
}

export interface PdfConversionStats {
  sections: number;
  lines: number;
  chords: number;
}

export interface PdfSongResult {
  method: PdfConversionMethod;
  title: string;
  artist: string;
  key: string;
  tempo: number | null;
  timeSignature: string;
  language: string;
  ccli: string;
  copyright: string;
  contentChordPro: string;
  warnings: string[];
  durationMs: number;
  stats: PdfConversionStats;
}

const CHORD_TOKEN_REGEX =
  /^[A-G][b#♯♭]?(?:m|maj|min|aug|dim|M|sus[24]?|add[249]|2|4|5|6|7|9|11|13|b5|#5|b9|#9|#11|b13|\/[A-G][b#♯♭]?|\([#b0-9]+\))*(?:\/[A-G][b#♯♭]?)?$/;

const LATIN_CHORD_MAP: Array<[RegExp, string]> = [
  [/^Do(?=[#b♯♭mM0-9susadig/]|$)/i, 'C'],
  [/^R[eé](?=[#b♯♭mM0-9susadig/]|$)/i, 'D'],
  [/^Mi(?=[#b♯♭mM0-9susadig/]|$)/i, 'E'],
  [/^Fa(?=[#b♯♭mM0-9susadig/]|$)/i, 'F'],
  [/^Sol(?=[#b♯♭mM0-9susadig/]|$)/i, 'G'],
  [/^La(?=[#b♯♭mM0-9susadig/]|$)/i, 'A'],
  [/^Si(?=[#b♯♭mM0-9susadig/]|$)/i, 'B'],
];

const SECTION_HEADER_REGEX =
  /^(?:intro(?:duction)?|couplet(?:\s*\d+)?|verse(?:\s*\d+)?|pr[eé]-?refrain(?:\s*\d+)?|pre-?chorus(?:\s*\d+)?|refrain(?:\s*\d+)?|chorus(?:\s*\d+)?|pont(?:\s*\d+)?|bridge(?:\s*\d+)?|outro|fin|ending|tag(?:\s*\d+)?|interlude|instrumental|solo|coda|final|vamp)(?:\s*\([^)]{1,30}\)|\s*\[[^\]]{1,30}\]|\s*x\d+)?\s*:?$/i;

const CHORUS_HEADER_REGEX = /^(?:refrain|chorus)\b/i;
const BRIDGE_HEADER_REGEX = /^(?:pont|bridge)\b/i;

function normalizeChordToken(raw: string): string {
  let token = raw.replace(/[()[\]|]/g, '').replace(/♯/g, '#').replace(/♭/g, 'b').trim();
  if (!token) return '';
  for (const [re, eng] of LATIN_CHORD_MAP) {
    if (re.test(token)) {
      token = token.replace(re, eng);
      break;
    }
  }
  const slashIdx = token.indexOf('/');
  if (slashIdx > 0) {
    let bass = token.slice(slashIdx + 1);
    for (const [re, eng] of LATIN_CHORD_MAP) {
      if (re.test(bass)) {
        bass = bass.replace(re, eng);
        break;
      }
    }
    token = `${token.slice(0, slashIdx)}/${bass}`;
  }
  return token;
}

export function isChordLine(line: string): boolean {
  const cleaned = line.replace(/[|·•\-–—]/g, ' ').trim();
  if (!cleaned) return false;
  const tokens = cleaned.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return false;
  const validCount = tokens.filter((t) => {
    const normalized = normalizeChordToken(t);
    return normalized.length > 0 && CHORD_TOKEN_REGEX.test(normalized);
  }).length;
  return validCount >= Math.ceil(tokens.length * 0.7) && validCount >= 1;
}

// Convert plain text with 2-line chords over lyrics into inline ChordPro.
export function convertPlainTextToChordPro(plainText: string): string {
  const lines = plainText.replace(/\r\n?/g, '\n').replace(/\u00A0/g, ' ').split('\n');
  const outputLines: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const currentLine = lines[i];
    if (isChordLine(currentLine)) {
      const nextLine = i + 1 < lines.length ? lines[i + 1] : '';
      if (nextLine && !isChordLine(nextLine) && nextLine.trim().length > 0 && !SECTION_HEADER_REGEX.test(nextLine.trim())) {
        const chordPositions: { chord: string; index: number }[] = [];
        const regex = /\S+/g;
        let match: RegExpExecArray | null;
        while ((match = regex.exec(currentLine)) !== null) {
          const normalized = normalizeChordToken(match[0]);
          if (normalized && CHORD_TOKEN_REGEX.test(normalized)) {
            chordPositions.push({ chord: normalized, index: match.index });
          }
        }

        let merged = '';
        let lyricIndex = 0;
        for (const pos of chordPositions) {
          if (pos.index > lyricIndex) {
            merged += nextLine.slice(lyricIndex, Math.min(pos.index, nextLine.length));
            if (pos.index > nextLine.length) {
              merged += ' '.repeat(pos.index - nextLine.length);
            }
          }
          merged += `[${pos.chord}]`;
          lyricIndex = pos.index;
        }
        if (lyricIndex < nextLine.length) {
          merged += nextLine.slice(lyricIndex);
        }

        outputLines.push(merged.trimEnd());
        i++;
      } else {
        const chordsFormatted = currentLine
          .trim()
          .split(/\s+/)
          .map((token) => {
            const norm = normalizeChordToken(token);
            return norm && CHORD_TOKEN_REGEX.test(norm) ? `[${norm}]` : token;
          })
          .join(' ');
        outputLines.push(chordsFormatted);
      }
    } else {
      outputLines.push(currentLine);
    }
  }

  return outputLines.join('\n');
}

// Reconstruct horizontally aligned text lines from PDF.js text items.
export function reconstructLinesFromPdfItems(items: PdfPositionedTextItem[]): string[] {
  const usable = items.filter((item) => item.str && item.str.replace(/\u00A0/g, ' ').trim().length > 0);
  if (usable.length === 0) return [];

  const heights = usable.map((i) => i.height || 10).filter((h) => h > 0).sort((a, b) => a - b);
  const medianHeight = heights.length > 0 ? heights[Math.floor(heights.length / 2)] : 10;
  const yTolerance = Math.max(2.5, medianHeight * 0.45);

  // Estimate average character width to keep chord columns aligned over lyric columns.
  let charWidthSum = 0;
  let charCount = 0;
  for (const item of usable) {
    const len = item.str.trim().length;
    if (len > 0 && item.width > 0) {
      charWidthSum += item.width;
      charCount += len;
    }
  }
  const avgCharWidth = charCount > 0 ? Math.max(3, charWidthSum / charCount) : Math.max(4, medianHeight * 0.52);

  // Sort top-to-bottom (higher y first in PDF coordinate space), then left-to-right.
  const sorted = [...usable].sort((a, b) => b.y - a.y || a.x - b.x);
  const rows: Array<{ y: number; items: PdfPositionedTextItem[] }> = [];

  for (const item of sorted) {
    const existing = rows.find((r) => Math.abs(r.y - item.y) <= yTolerance);
    if (existing) {
      existing.items.push(item);
      existing.y = (existing.y * (existing.items.length - 1) + item.y) / existing.items.length;
    } else {
      rows.push({ y: item.y, items: [item] });
    }
  }

  rows.sort((a, b) => b.y - a.y);

  const lines: string[] = [];
  let prevY: number | null = null;

  for (const row of rows) {
    if (prevY !== null && prevY - row.y > medianHeight * 1.85) {
      lines.push('');
    }
    row.items.sort((a, b) => a.x - b.x);
    const minX = row.items[0].x;
    let line = '';
    let cursorX = minX;

    for (const item of row.items) {
      const text = item.str.replace(/\u00A0/g, ' ');
      const gap = item.x - cursorX;
      if (gap > avgCharWidth * 0.55) {
        const spaces = Math.min(48, Math.max(1, Math.round(gap / avgCharWidth)));
        line += ' '.repeat(spaces);
      }
      line += text;
      cursorX = Math.max(cursorX, item.x + (item.width || text.length * avgCharWidth));
    }

    lines.push(line.replace(/\s+$/g, ''));
    prevY = row.y;
  }

  return lines;
}

export function computeChordProStats(contentChordPro: string): PdfConversionStats {
  const lines = (contentChordPro || '').split('\n');
  let sections = 0;
  let lyricOrChordLines = 0;
  let chords = 0;

  for (const raw of lines) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    if (/^\{(?:c|comment|soc|start_of_chorus|sob|start_of_bridge|sov|start_of_verse)\b/i.test(trimmed)) {
      sections++;
      continue;
    }
    if (/^\{[^}]+\}$/.test(trimmed)) continue;
    lyricOrChordLines++;
    const matches = trimmed.match(/\[[^\]]+\]/g);
    if (matches) chords += matches.length;
  }

  return { sections, lines: lyricOrChordLines, chords };
}

function wrapSectionsInChordPro(rawBody: string): string {
  const lines = rawBody.split('\n');
  const out: string[] = [];
  let openBlock: 'eoc' | 'eob' | null = null;

  const closeBlock = () => {
    if (openBlock) {
      out.push(`{${openBlock}}`);
      openBlock = null;
    }
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      closeBlock();
      if (out.length > 0 && out[out.length - 1] !== '') out.push('');
      continue;
    }

    const bareHeader = trimmed.replace(/:$/, '').trim();
    if (SECTION_HEADER_REGEX.test(trimmed)) {
      closeBlock();
      if (CHORUS_HEADER_REGEX.test(bareHeader)) {
        out.push(bareHeader.toLowerCase() === 'refrain' || bareHeader.toLowerCase() === 'chorus' ? '{soc}' : `{soc: ${bareHeader}}`);
        openBlock = 'eoc';
      } else if (BRIDGE_HEADER_REGEX.test(bareHeader)) {
        out.push(bareHeader.toLowerCase() === 'pont' || bareHeader.toLowerCase() === 'bridge' ? '{sob}' : `{sob: ${bareHeader}}`);
        openBlock = 'eob';
      } else {
        out.push(`{c: ${bareHeader}}`);
      }
      continue;
    }

    out.push(line);
  }

  closeBlock();
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

export function buildLocalSongFromExtractedText(rawText: string, fileName: string, durationMs = 0): PdfSongResult {
  const fallbackTitle = fileName.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim() || 'Nouveau Chant';
  const rawLines = rawText.replace(/\r\n?/g, '\n').split('\n');
  const warnings: string[] = [];

  let title = '';
  let artist = '';
  let key = 'C';
  let tempo: number | null = null;
  let timeSignature = '4/4';
  let ccli = '';
  let copyright = '';
  const bodyLines: string[] = [];

  let headerZone = true;
  for (let i = 0; i < rawLines.length; i++) {
    const trimmed = rawLines[i].trim();
    if (!trimmed) {
      if (bodyLines.length > 0) bodyLines.push('');
      continue;
    }

    // Extract explicit single-value metadata lines anywhere near top or footer.
    const keyMatch = trimmed.match(/^(?:key|tonalit[eé]|tone|ton)\s*[:=-]\s*([A-G][b#♯♭]?m?)$/i);
    if (keyMatch && (headerZone || i < 12)) {
      key = normalizeChordToken(keyMatch[1]) || 'C';
      continue;
    }
    const tempoMatch = trimmed.match(/^(?:tempo|bpm)\s*[:=-]\s*(\d{2,3})(?:\s*bpm)?$/i);
    if (tempoMatch && (headerZone || i < 12)) {
      const bpm = parseInt(tempoMatch[1], 10);
      if (bpm >= 30 && bpm <= 300) tempo = bpm;
      continue;
    }
    const timeMatch = trimmed.match(/^(?:time(?:\s*signature)?|mesure|signature)\s*[:=-]\s*(\d{1,2}\/\d{1,2})$/i);
    if (timeMatch && (headerZone || i < 12)) {
      timeSignature = timeMatch[1];
      continue;
    }
    const ccliMatch = trimmed.match(/ccli(?:\s*(?:song\s*)?(?:#|no\.?|number))?\s*[:#]?\s*(\d{4,10})/i);
    if (ccliMatch) {
      ccli = ccliMatch[1];
      continue;
    }
    if (/^(?:©|\(c\)|copyright\b)/i.test(trimmed)) {
      copyright = copyright ? `${copyright} ${trimmed}`.slice(0, 240) : trimmed.slice(0, 240);
      continue;
    }
    const artistMatch = trimmed.match(/^(?:artist|artiste|auteur|author|by|par)\s*[:=-]\s*(.+)/i);
    if (artistMatch && headerZone && !artist) {
      artist = artistMatch[1].trim().slice(0, 180);
      continue;
    }
    const titleMatch = trimmed.match(/^(?:title|titre)\s*[:=-]\s*(.+)/i);
    if (titleMatch && headerZone && !title) {
      title = titleMatch[1].trim().slice(0, 180);
      continue;
    }

    // Inline BPM / Key cues inside a compact metadata line (e.g. "Key: G | 72 BPM | 4/4").
    if (headerZone && bodyLines.length === 0 && /(?:bpm|key|tonalit[eé])/i.test(trimmed) && trimmed.length < 80) {
      const inlineKey = trimmed.match(/(?:key|tonalit[eé])\s*[:=-]?\s*([A-G][b#♯♭]?m?)\b/i);
      const inlineBpm = trimmed.match(/(\d{2,3})\s*bpm|bpm\s*[:=-]?\s*(\d{2,3})/i);
      const inlineTime = trimmed.match(/\b(\d{1,2}\/\d{1,2})\b/);
      if (inlineKey) key = normalizeChordToken(inlineKey[1]) || key;
      if (inlineBpm) {
        const bpm = parseInt(inlineBpm[1] || inlineBpm[2], 10);
        if (bpm >= 30 && bpm <= 300) tempo = bpm;
      }
      if (inlineTime) timeSignature = inlineTime[1];
      if (inlineKey || inlineBpm) continue;
    }

    if (headerZone && !title && !SECTION_HEADER_REGEX.test(trimmed) && !isChordLine(trimmed) && trimmed.length <= 90) {
      title = trimmed.slice(0, 180);
      continue;
    }
    if (headerZone && title && !artist && bodyLines.length === 0 && i <= 4 && !SECTION_HEADER_REGEX.test(trimmed) && !isChordLine(trimmed) && trimmed.length <= 80 && !/[.,!?]/.test(trimmed)) {
      artist = trimmed.slice(0, 180);
      continue;
    }

    headerZone = false;
    bodyLines.push(rawLines[i]);
  }

  const bodyText = bodyLines.join('\n').trim();
  const converted = bodyText.includes('[') || bodyText.includes('{')
    ? bodyText
    : convertPlainTextToChordPro(bodyText);
  const structured = wrapSectionsInChordPro(converted);
  const contentChordPro = cleanImportedChordPro(structured);
  const stats = computeChordProStats(contentChordPro);

  const plainCharCount = rawText.replace(/\s+/g, '').length;
  if (plainCharCount < 30) {
    warnings.push(
      'Peu ou pas de texte sélectionnable détecté. Ce PDF semble scanné : essayez la méthode IA Gemini.'
    );
  } else if (stats.chords === 0) {
    warnings.push(
      'Aucun accord détecté automatiquement. Vous pouvez les ajouter ici ou comparer avec l’IA Gemini.'
    );
  }

  const finalTitle = title || fallbackTitle;
  const language = detectSongLanguage(finalTitle, contentChordPro) || 'FR';

  return {
    method: 'local',
    title: finalTitle,
    artist,
    key,
    tempo,
    timeSignature,
    language,
    ccli,
    copyright,
    contentChordPro,
    warnings,
    durationMs,
    stats,
  };
}

export async function convertPdfLocally(file: File): Promise<PdfSongResult> {
  const startedAt = performance.now();
  const [pdfjs, workerModule] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]);

  pdfjs.GlobalWorkerOptions.workerSrc = workerModule.default;

  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(buffer) });
  const pdf = await loadingTask.promise;

  const allLines: string[] = [];
  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const content = await page.getTextContent();
    const items: PdfPositionedTextItem[] = [];

    for (const rawItem of content.items as any[]) {
      if (!rawItem || typeof rawItem.str !== 'string') continue;
      const transform = Array.isArray(rawItem.transform) ? rawItem.transform : [1, 0, 0, 1, 0, 0];
      items.push({
        str: rawItem.str,
        x: Number(transform[4]) || 0,
        y: Number(transform[5]) || 0,
        width: Number(rawItem.width) || 0,
        height: Number(rawItem.height) || Math.abs(Number(transform[3]) || 10),
      });
    }

    const pageLines = reconstructLinesFromPdfItems(items);
    if (pageNum > 1 && pageLines.length > 0 && allLines.length > 0) {
      allLines.push('');
    }
    allLines.push(...pageLines);
  }

  const durationMs = Math.max(1, Math.round(performance.now() - startedAt));
  return buildLocalSongFromExtractedText(allLines.join('\n'), file.name, durationMs);
}

export function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const idx = result.indexOf(',');
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Impossible de lire le fichier PDF.'));
    reader.readAsDataURL(file);
  });
}
