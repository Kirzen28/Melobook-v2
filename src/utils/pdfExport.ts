import { jsPDF } from 'jspdf';
import { Setlist, Song, NotationSystem } from '../types';
import { 
  parseChordPro, 
  transposeChord, 
  ParsedSongData, 
  ParsedSection,
  computeSetlistDurationSummary,
  resolveSongDurationInfo,
  isChordGridToken
} from './chordUtils';
import { resolveSetlistSongLead } from './planningUtils';
import { isSetlistSeparatorId, normalizeSetlistSeparator } from './setlistUtils';

export interface PdfExportOptions {
  includeCover: boolean;
  showChords: boolean;
  notation: NotationSystem;
  theme: 'light' | 'dark';
  fontSize: 'normal' | 'large' | 'compact';
  transposeOffsets?: Record<string, number>; // songId -> semitone offset
}

export const DEFAULT_PDF_OPTIONS: PdfExportOptions = {
  includeCover: true,
  showChords: true,
  notation: 'standard',
  theme: 'light',
  fontSize: 'normal',
  transposeOffsets: {}
};

/**
 * Generate a complete, beautifully paginated PDF for a setlist or single song
 */
export async function generateSetlistPdf(
  setlist: Setlist,
  songs: Song[],
  options: PdfExportOptions = DEFAULT_PDF_OPTIONS
): Promise<{ doc: jsPDF; blob: Blob; fileName: string }> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const pageWidth = 210;
  const pageHeight = 297;
  const marginX = 14;
  const marginY = 14;
  const contentWidth = pageWidth - (marginX * 2);
  const contentHeight = pageHeight - (marginY * 2);

  const isDark = options.theme === 'dark';

  // Palette definitions
  const colors = {
    bg: isDark ? [15, 15, 18] as [number, number, number] : [255, 255, 255] as [number, number, number],
    cardBg: isDark ? [24, 24, 28] as [number, number, number] : [248, 249, 250] as [number, number, number],
    text: isDark ? [240, 240, 245] as [number, number, number] : [20, 20, 24] as [number, number, number],
    textMuted: isDark ? [150, 150, 160] as [number, number, number] : [100, 100, 110] as [number, number, number],
    border: isDark ? [45, 45, 52] as [number, number, number] : [220, 224, 230] as [number, number, number],
    primary: [37, 99, 235] as [number, number, number], // #2563eb (Royal Blue)
    primaryLight: isDark ? [30, 58, 138] as [number, number, number] : [239, 246, 255] as [number, number, number],
    chord: isDark ? [96, 165, 250] as [number, number, number] : [29, 78, 216] as [number, number, number], // vibrant chord blue
    vocalLead: [217, 119, 6] as [number, number, number], // Amber
    vocalUnisson: [8, 145, 178] as [number, number, number], // Cyan
    vocal2e: [147, 51, 234] as [number, number, number], // Purple
    vocal3e: [16, 185, 129] as [number, number, number], // Emerald
    chorusBorder: [59, 130, 246] as [number, number, number],
    verseBorder: [100, 116, 139] as [number, number, number],
    bridgeBorder: [168, 85, 247] as [number, number, number]
  };

  // Font scale multipliers
  const scale = options.fontSize === 'large' ? 1.15 : options.fontSize === 'compact' ? 0.9 : 1.0;
  const titleSize = 18 * scale;
  const headerSize = 10 * scale;
  const metaSize = 9 * scale;
  const sectionTitleSize = 9.5 * scale;
  const chordSize = 9.5 * scale;
  const lyricsSize = 10 * scale;
  const footerSize = 8;

  // Filter songs in order
  const setlistSongs = setlist.songIds
    .map(id => songs.find(s => s.id === id))
    .filter((s): s is Song => s !== undefined);

  let isFirstPage = true;

  // Helper to fill page background if dark
  const renderPageBackground = () => {
    if (isDark) {
      doc.setFillColor(colors.bg[0], colors.bg[1], colors.bg[2]);
      doc.rect(0, 0, pageWidth, pageHeight, 'F');
    }
  };

  // Helper to draw clean page header & footer
  const renderFooter = (pageNo: number, totalPagesPlaceholder = true) => {
    const yPos = pageHeight - 8;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(footerSize);
    doc.setTextColor(colors.textMuted[0], colors.textMuted[1], colors.textMuted[2]);
    
    // Left: Brand / App
    doc.text(`MéloBook Pro • ${setlist.name}`, marginX, yPos);
    
    // Right: Date & Page indicator
    const dateStr = setlist.date || new Date().toISOString().split('T')[0];
    doc.text(`${dateStr}  |  Page ${pageNo}`, pageWidth - marginX, yPos, { align: 'right' });

    // Subtle divider above footer
    doc.setDrawColor(colors.border[0], colors.border[1], colors.border[2]);
    doc.setLineWidth(0.2);
    doc.line(marginX, yPos - 3, pageWidth - marginX, yPos - 3);
  };

  // ==========================================
  // 1. OPTIONAL: COVER / SUMMARY PAGE
  // ==========================================
  if (options.includeCover) {
    renderPageBackground();

    let currentY = marginY + 4;

    const directorName = setlist.directorName?.trim() || '';
    const coverCardHeight = directorName ? 42 : 38;

    // Header Card
    doc.setFillColor(colors.cardBg[0], colors.cardBg[1], colors.cardBg[2]);
    doc.setDrawColor(colors.border[0], colors.border[1], colors.border[2]);
    doc.setLineWidth(0.4);
    doc.roundedRect(marginX, currentY, contentWidth, coverCardHeight, 3, 3, 'FD');

    // Accent line on left of Header Card
    doc.setFillColor(colors.primary[0], colors.primary[1], colors.primary[2]);
    doc.roundedRect(marginX, currentY, 3, coverCardHeight, 1.5, 1.5, 'F');

    // Title
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.setTextColor(colors.text[0], colors.text[1], colors.text[2]);
    doc.text(setlist.name, marginX + 8, currentY + 11);

    // Meta details (Date, Total Chants, Durée, Direction)
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(colors.textMuted[0], colors.textMuted[1], colors.textMuted[2]);
    
    const durationSummary = computeSetlistDurationSummary(
      setlistSongs.map(s => ({ song: s, overrideDuration: setlist.songOverrides?.[s.id]?.duration }))
    );
    const dateText = `Date : ${setlist.date || 'Non définie'}`;
    const countText = `${setlistSongs.length} Chants`;
    const durText = durationSummary.label
      ? `   •   Durée : ${durationSummary.label}${durationSummary.isApproximate ? ' (approx.)' : ''}`
      : '';
    doc.text(`${dateText}   •   ${countText}${durText}`, marginX + 8, currentY + 23);

    if (directorName) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(colors.textMuted[0], colors.textMuted[1], colors.textMuted[2]);
      const dirLabel = 'Direction : ';
      doc.text(dirLabel, marginX + 8, currentY + 32);
      const dirLabelW = doc.getTextWidth(dirLabel);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(colors.text[0], colors.text[1], colors.text[2]);
      doc.text(directorName, marginX + 8 + dirLabelW, currentY + 32);
    }

    currentY += coverCardHeight + 8;

    // Section title: Programme de la Setlist
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(colors.primary[0], colors.primary[1], colors.primary[2]);
    doc.text('PROGRAMME DE LA SETLIST', marginX, currentY);
    currentY += 6;

    // Table of Songs Header
    doc.setFillColor(isDark ? 30 : 235, isDark ? 32 : 240, isDark ? 38 : 248);
    doc.roundedRect(marginX, currentY, contentWidth, 8, 1.5, 1.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(colors.textMuted[0], colors.textMuted[1], colors.textMuted[2]);

    doc.text('#', marginX + 4, currentY + 5.5);
    doc.text('TITRE DU CHANT', marginX + 12, currentY + 5.5);
    doc.text('AUTEUR', marginX + 74, currentY + 5.5);
    doc.text('LEAD', marginX + 108, currentY + 5.5);
    doc.text('TONALITÉ', marginX + 138, currentY + 5.5);
    doc.text('TEMPO', marginX + 157, currentY + 5.5);
    doc.text('DURÉE', marginX + contentWidth - 3, currentY + 5.5, { align: 'right' });

    currentY += 9;

    // Table rows (songs + separators in order; separators excluded from song numbering)
    const songsById = new Map(songs.map(s => [s.id, s]));
    let songIdx = 0;

    (setlist.songIds || []).forEach((itemId) => {
      if (isSetlistSeparatorId(itemId)) {
        const sep = normalizeSetlistSeparator(setlist.separators?.[itemId]);
        const rowHeight = 9;
        if (currentY + rowHeight > pageHeight - marginY - 12) {
          doc.addPage();
          renderPageBackground();
          currentY = marginY + 4;
        }

        doc.setFillColor(colors.cardBg[0], colors.cardBg[1], colors.cardBg[2]);
        doc.setDrawColor(colors.border[0], colors.border[1], colors.border[2]);
        doc.setLineWidth(0.25);
        doc.roundedRect(marginX, currentY + 0.5, contentWidth, rowHeight - 1.5, 1, 1, 'FD');

        doc.setFillColor(colors.primary[0], colors.primary[1], colors.primary[2]);
        doc.rect(marginX, currentY + 0.5, 1.5, rowHeight - 1.5, 'F');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.2);
        doc.setTextColor(colors.text[0], colors.text[1], colors.text[2]);
        const maxLabelW = sep.duration ? contentWidth - 40 : contentWidth - 12;
        const labelLines = doc.splitTextToSize(sep.label.toUpperCase(), maxLabelW);
        doc.text(labelLines[0] || sep.label.toUpperCase(), marginX + 5, currentY + 5.7);

        if (sep.duration) {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8);
          doc.setTextColor(colors.textMuted[0], colors.textMuted[1], colors.textMuted[2]);
          doc.text(sep.duration, marginX + contentWidth - 3, currentY + 5.7, { align: 'right' });
        }

        currentY += rowHeight;
        return;
      }

      const song = songsById.get(itemId);
      if (!song) return;

      const idx = songIdx++;
      const offset = options.transposeOffsets?.[song.id] || 0;
      const effectiveKey = offset !== 0 ? transposeChord(song.key, offset, options.notation) : (options.notation === 'latin' ? transposeChord(song.key, 0, 'latin') : song.key);
      const rowHeight = 12;
      const songLeadName = resolveSetlistSongLead(setlist, song.id).name || '-';

      if (currentY + rowHeight > pageHeight - marginY - 12) {
        doc.addPage();
        renderPageBackground();
        currentY = marginY + 4;
      }

      // Alternating row background
      if (idx % 2 === 1) {
        doc.setFillColor(colors.cardBg[0], colors.cardBg[1], colors.cardBg[2]);
        doc.roundedRect(marginX, currentY, contentWidth, rowHeight - 1, 1, 1, 'F');
      }

      // Index badge
      doc.setFillColor(colors.primary[0], colors.primary[1], colors.primary[2]);
      doc.roundedRect(marginX + 3, currentY + 2.5, 6, 6, 1, 1, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(255, 255, 255);
      doc.text(String(idx + 1), marginX + 6, currentY + 6.8, { align: 'center' });

      // Title
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(colors.text[0], colors.text[1], colors.text[2]);
      const safeTitle = song.title.length > 30 ? song.title.substring(0, 28) + '...' : song.title;
      doc.text(safeTitle, marginX + 12, currentY + 6.5);

      // Artist
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(colors.textMuted[0], colors.textMuted[1], colors.textMuted[2]);
      const safeArtist = (song.artist || 'Auteur').length > 17 ? (song.artist || 'Auteur').substring(0, 15) + '...' : (song.artist || 'Auteur');
      doc.text(safeArtist, marginX + 74, currentY + 6.5);

      // Lead
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(colors.text[0], colors.text[1], colors.text[2]);
      const safeLead = songLeadName.length > 15 ? songLeadName.substring(0, 13) + '...' : songLeadName;
      doc.text(safeLead, marginX + 108, currentY + 6.5);

      // Key
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(colors.primary[0], colors.primary[1], colors.primary[2]);
      doc.text(effectiveKey, marginX + 138, currentY + 6.5);

      // Tempo
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(colors.text[0], colors.text[1], colors.text[2]);
      const tempoStr = song.tempo ? `${song.tempo} BPM` : '—';
      doc.text(tempoStr, marginX + 157, currentY + 6.5);

      // Duration
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(colors.textMuted[0], colors.textMuted[1], colors.textMuted[2]);
      const songDurInfo = resolveSongDurationInfo(song, setlist.songOverrides?.[song.id]?.duration);
      doc.text(!songDurInfo.isDefault ? songDurInfo.duration : '—', marginX + contentWidth - 3, currentY + 6.5, { align: 'right' });

      currentY += rowHeight;
    });

    isFirstPage = false;
  }

  // ==========================================
  // 2. SONG PAGES
  // ==========================================
  for (let sIdx = 0; sIdx < setlistSongs.length; sIdx++) {
    const song = setlistSongs[sIdx];
    const offset = options.transposeOffsets?.[song.id] || 0;
    const parsedData: ParsedSongData = parseChordPro(song.contentChordPro || '');
    
    // Effective key
    const songKey = song.key || parsedData.key || 'C';
    const effectiveKey = offset !== 0 
      ? transposeChord(songKey, offset, options.notation) 
      : (options.notation === 'latin' ? transposeChord(songKey, 0, 'latin') : songKey);

    // New page for each song
    if (!isFirstPage) {
      doc.addPage();
    }
    isFirstPage = false;
    renderPageBackground();

    let currentY = marginY;

    // --- Song Header ---
    const isSingleSongExport = setlist.id === 'single-song' && setlistSongs.length === 1;
    const headerHeight = isSingleSongExport ? 23 : 28;
    const setlistDirectorName = !isSingleSongExport ? (setlist.directorName?.trim() || '') : '';
    const songLead = !isSingleSongExport ? resolveSetlistSongLead(setlist, song.id) : { uid: null, name: null, isInherited: true };

    doc.setFillColor(colors.cardBg[0], colors.cardBg[1], colors.cardBg[2]);
    doc.setDrawColor(colors.border[0], colors.border[1], colors.border[2]);
    doc.setLineWidth(0.3);
    doc.roundedRect(marginX, currentY, contentWidth, headerHeight, 2, 2, 'FD');

    let textY = currentY + 5.5;
    if (!isSingleSongExport) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(colors.primary[0], colors.primary[1], colors.primary[2]);
      const bannerText = `CHANT ${sIdx + 1} SUR ${setlistSongs.length} • SETLIST : ${setlist.name.toUpperCase()}${setlistDirectorName ? ` • DIRECTION : ${setlistDirectorName.toUpperCase()}` : ''}`;
      const safeBanner = bannerText.length > 98 ? `${bannerText.substring(0, 95)}...` : bannerText;
      doc.text(safeBanner, marginX + 5, textY);
      textY = currentY + 13;
    } else {
      textY = currentY + 9;
    }

    // Left: Title & Right: Artist
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(titleSize);
    doc.setTextColor(colors.text[0], colors.text[1], colors.text[2]);
    const cleanTitle = parsedData.title || song.title;
    const artistText = (parsedData.artist || song.artist || '').trim();
    const albumText = (parsedData.album || song.album || '').trim();
    const rightHeaderText = [artistText, albumText].filter(Boolean).join(' · ');
    const maxTitleWidth = rightHeaderText ? contentWidth - 68 : contentWidth - 10;
    const splitTitle = doc.splitTextToSize(cleanTitle, maxTitleWidth);
    doc.text(splitTitle[0] || cleanTitle, marginX + 5, textY);

    if (rightHeaderText) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(metaSize);
      doc.setTextColor(colors.textMuted[0], colors.textMuted[1], colors.textMuted[2]);
      const safeRight = rightHeaderText.length > 38 ? rightHeaderText.substring(0, 36) + '...' : rightHeaderText;
      doc.text(safeRight, marginX + contentWidth - 5, textY, { align: 'right' });
    }

    // Divider line above single-line metadata
    const dividerY = currentY + headerHeight - 8.5;
    doc.setDrawColor(colors.border[0], colors.border[1], colors.border[2]);
    doc.setLineWidth(0.2);
    doc.line(marginX + 5, dividerY, marginX + contentWidth - 5, dividerY);

    // Single-line Metadata Row (Tonalité • Tempo • Mesure • Durée • Capo)
    const metaRowY = currentY + headerHeight - 3.2;
    const tempoVal = song.tempo || song.bpm || parsedData.tempo;
    const timeSigVal = song.timeSignature || parsedData.timeSignature || '4/4';
    const songDurInfo = resolveSongDurationInfo(song, setlist.songOverrides?.[song.id]?.duration);
    const durationVal = songDurInfo.isDefault ? '' : songDurInfo.duration;
    const effectiveCapo = song.capo || parsedData.capo || 0;

    const metaItems: Array<{ label: string; value: string; highlight?: boolean }> = [
      { label: 'Tonalité : ', value: effectiveKey, highlight: true },
      { label: 'Tempo : ', value: tempoVal ? `${tempoVal} BPM` : '—' },
      { label: 'Mesure : ', value: timeSigVal }
    ];
    if (durationVal) {
      metaItems.push({ label: 'Durée : ', value: durationVal });
    }
    if (effectiveCapo > 0) {
      metaItems.push({ label: 'Capo : ', value: String(effectiveCapo) });
    }
    if (songLead.name) {
      metaItems.push({ label: 'Lead : ', value: songLead.name });
    }

    let metaX = marginX + 5;
    metaItems.forEach((item, idx) => {
      if (idx > 0) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
        doc.setTextColor(colors.textMuted[0], colors.textMuted[1], colors.textMuted[2]);
        const sep = '   •   ';
        doc.text(sep, metaX, metaRowY);
        metaX += doc.getTextWidth(sep);
      }

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(colors.textMuted[0], colors.textMuted[1], colors.textMuted[2]);
      doc.text(item.label, metaX, metaRowY);
      metaX += doc.getTextWidth(item.label);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      if (item.highlight) {
        doc.setTextColor(colors.primary[0], colors.primary[1], colors.primary[2]);
      } else {
        doc.setTextColor(colors.text[0], colors.text[1], colors.text[2]);
      }
      doc.text(item.value, metaX, metaRowY);
      metaX += doc.getTextWidth(item.value);
    });

    currentY += headerHeight + 5;

    // --- Song Sections (Couplets, Refrains, etc.) ---
    const visibleSections = parsedData.sections.filter((sec) => !sec.hidden);
    const sections: ParsedSection[] = visibleSections.length > 0
      ? visibleSections
      : parsedData.sections.length > 0
        ? [{ type: 'general', title: 'Toutes les sections sont masquées', lines: [] }]
        : [{ type: 'general', lines: [] }];

    for (let secIdx = 0; secIdx < sections.length; secIdx++) {
      const section = sections[secIdx];
      
      // Calculate estimated section height
      const lineHeight = options.showChords ? (8.5 * scale) : (5.5 * scale);
      const estSecHeight = (section.lines.length * lineHeight) + 12;

      // Check for page overflow
      if (currentY + Math.min(estSecHeight, 35) > pageHeight - marginY - 10) {
        doc.addPage();
        renderPageBackground();
        currentY = marginY;

        // Subheader on continuation page
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        doc.setTextColor(colors.textMuted[0], colors.textMuted[1], colors.textMuted[2]);
        doc.text(`${cleanTitle} (suite) • Tonalité : ${effectiveKey}`, marginX, currentY + 3);
        currentY += 8;
      }

      // Determine section color styling
      let secBorderColor = colors.verseBorder;
      let secBgColor: [number, number, number] = isDark ? [20, 20, 24] : [250, 250, 252];
      
      if (section.type === 'chorus') {
        secBorderColor = colors.chorusBorder;
        secBgColor = isDark ? [24, 28, 36] : [243, 247, 255];
      } else if (section.type === 'bridge') {
        secBorderColor = colors.bridgeBorder;
        secBgColor = isDark ? [28, 22, 34] : [250, 245, 255];
      }

      const sectionOffset = offset + (section.transposeOffset || 0);
      const sectionRefKey = transposeChord(section.key || songKey, section.key ? offset : sectionOffset, 'standard');
      const secStartY = currentY;

      // Section Header (Title + Scoped Meta + Vocal Badges aligned side by side)
      const vocalsList = (section.vocals && section.vocals.length > 0) ? section.vocals : (section.vocal ? [section.vocal] : []);
      const metaTagParts: string[] = [];
      if (section.isChorusRecall || section.isSectionRecall) metaTagParts.push('Rappel');
      if (section.repeat && section.repeat > 1) metaTagParts.push(`x${section.repeat}`);
      if (section.key) metaTagParts.push(`Ton: ${transposeChord(section.key, offset, options.notation)}`);
      if (section.transposeOffset) metaTagParts.push(`${section.transposeOffset > 0 ? '+' : ''}${section.transposeOffset}t`);
      if (section.tempo) metaTagParts.push(`${section.tempo} BPM`);
      if (section.timeSignature) metaTagParts.push(section.timeSignature);

      if (section.title || metaTagParts.length > 0 || vocalsList.length > 0) {
        let titleEndX = marginX + 4;
        if (section.title) {
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(sectionTitleSize);
          doc.setTextColor(secBorderColor[0], secBorderColor[1], secBorderColor[2]);
          const upperTitle = section.title.toUpperCase();
          doc.text(upperTitle, marginX + 4, currentY + 4);
          titleEndX += doc.getTextWidth(upperTitle) + 3;
        }
        if (metaTagParts.length > 0) {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8);
          doc.setTextColor(colors.textMuted[0], colors.textMuted[1], colors.textMuted[2]);
          doc.text(metaTagParts.join(' · '), titleEndX, currentY + 4);
        }

        // Vocal Arrangement Pastilles aligned side by side on the right
        if (vocalsList.length > 0) {
          let rightCursor = marginX + contentWidth - 2;
          for (let vIdx = vocalsList.length - 1; vIdx >= 0; vIdx--) {
            const voc = vocalsList[vIdx];
            const vocLower = voc.toLowerCase();
            let vocColor = colors.vocalLead;
            if (vocLower.includes('unisson')) vocColor = colors.vocalUnisson;
            else if (vocLower.includes('2')) vocColor = colors.vocal2e;
            else if (vocLower.includes('3')) vocColor = colors.vocal3e;

            const vocText = voc;
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(7.5);
            const vocWidth = doc.getTextWidth(vocText) + 6;
            const vocX = rightCursor - vocWidth;

            doc.setFillColor(isDark ? 30 : 240, isDark ? 30 : 240, isDark ? 35 : 245);
            doc.setDrawColor(vocColor[0], vocColor[1], vocColor[2]);
            doc.setLineWidth(0.4);
            doc.roundedRect(vocX, currentY - 0.5, vocWidth, 6, 2, 2, 'FD');

            doc.setTextColor(vocColor[0], vocColor[1], vocColor[2]);
            doc.text(vocText, vocX + 3, currentY + 3.8);

            rightCursor = vocX - 2.5;
          }
        }

        currentY += 7;
      }

      // Section Lines
      for (const line of section.lines) {
        if (line.type === 'empty') {
          currentY += 3;
          continue;
        }

        // Page break check within section
        if (currentY > pageHeight - marginY - 14) {
          // Draw left accent bar for the part of the section on this page
          doc.setDrawColor(secBorderColor[0], secBorderColor[1], secBorderColor[2]);
          doc.setLineWidth(1.2);
          doc.line(marginX, secStartY, marginX, currentY);

          doc.addPage();
          renderPageBackground();
          currentY = marginY;

          doc.setFont('helvetica', 'bold');
          doc.setFontSize(8.5);
          doc.setTextColor(colors.textMuted[0], colors.textMuted[1], colors.textMuted[2]);
          doc.text(`${cleanTitle} • ${section.title || 'Section'} (suite)`, marginX, currentY + 3);
          currentY += 8;
        }

        if (line.type === 'comment' || line.type === 'comment_italic') {
          doc.setFont('helvetica', line.type === 'comment_italic' ? 'italic' : 'normal');
          doc.setFontSize(Math.max(8, lyricsSize - 1));
          doc.setTextColor(colors.textMuted[0], colors.textMuted[1], colors.textMuted[2]);
          const splitComment = doc.splitTextToSize(line.comment || '', contentWidth - 8);
          doc.text(splitComment, marginX + 4, currentY + 3.5);
          currentY += Math.max(1, splitComment.length) * 4.5;
          continue;
        }

        if (line.type === 'comment_box') {
          const boxText = line.comment || '';
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(Math.max(8, lyricsSize - 1));
          const textW = Math.min(contentWidth - 8, doc.getTextWidth(boxText) + 6);
          doc.setDrawColor(colors.border[0], colors.border[1], colors.border[2]);
          doc.setLineWidth(0.3);
          doc.rect(marginX + 4, currentY, textW, 5.5, 'S');
          doc.setTextColor(colors.text[0], colors.text[1], colors.text[2]);
          doc.text(boxText, marginX + 7, currentY + 3.8);
          currentY += 7;
          continue;
        }

        if (line.type === 'tab_row') {
          doc.setFont('courier', 'normal');
          doc.setFontSize(Math.max(7.5, chordSize - 1.5));
          doc.setTextColor(colors.text[0], colors.text[1], colors.text[2]);
          doc.text(line.tabText || '', marginX + 4, currentY + 3.5);
          currentY += 4.2 * scale;
          continue;
        }

        if (line.type === 'grid_row' && line.gridBars) {
          let gx = marginX + 4;
          const gy = currentY + 3.8;
          doc.setFontSize(chordSize);
          line.gridBars.forEach((bar, bIdx) => {
            if (bar.repeatStart) {
              doc.setFont('courier', 'bold');
              doc.setTextColor(colors.primary[0], colors.primary[1], colors.primary[2]);
              doc.text('|: ', gx, gy);
              gx += doc.getTextWidth('|: ');
            } else if (bIdx === 0) {
              doc.setFont('courier', 'normal');
              doc.setTextColor(colors.textMuted[0], colors.textMuted[1], colors.textMuted[2]);
              doc.text('| ', gx, gy);
              gx += doc.getTextWidth('| ');
            }

            bar.beats.forEach((beat) => {
              if (isChordGridToken(beat)) {
                const disp = options.showChords
                  ? transposeChord(beat, sectionOffset, options.notation, sectionRefKey)
                  : '/';
                doc.setFont('courier', 'bold');
                doc.setTextColor(colors.chord[0], colors.chord[1], colors.chord[2]);
                doc.text(`${disp} `, gx, gy);
                gx += doc.getTextWidth(`${disp} `);
              } else {
                doc.setFont('courier', 'normal');
                doc.setTextColor(colors.textMuted[0], colors.textMuted[1], colors.textMuted[2]);
                doc.text(`${beat} `, gx, gy);
                gx += doc.getTextWidth(`${beat} `);
              }
            });

            const closeSym = bar.repeatEnd ? ':| ' : '| ';
            doc.setFont('courier', bar.repeatEnd ? 'bold' : 'normal');
            doc.setTextColor(
              bar.repeatEnd ? colors.primary[0] : colors.textMuted[0],
              bar.repeatEnd ? colors.primary[1] : colors.textMuted[1],
              bar.repeatEnd ? colors.primary[2] : colors.textMuted[2]
            );
            doc.text(closeSym, gx, gy);
            gx += doc.getTextWidth(closeSym);
          });
          currentY += 5.8 * scale;
          continue;
        }

        if (line.type === 'lyrics') {
          const hasChordsOrAnn = (options.showChords && line.items.some(item => !!item.chord)) || line.items.some(item => !!item.annotation);
          let currentX = marginX + 4;

          if (hasChordsOrAnn) {
            doc.setFont('courier', 'bold');
            doc.setFontSize(chordSize);

            let chordX = currentX;
            line.items.forEach(item => {
              const transposedChord = options.showChords && item.chord
                ? transposeChord(item.chord, sectionOffset, options.notation, sectionRefKey)
                : '';
              const annText = item.annotation ? `(${item.annotation})` : '';
              const topLabel = [transposedChord, annText].filter(Boolean).join(' ');

              if (topLabel) {
                doc.setFont('courier', transposedChord ? 'bold' : 'normal');
                doc.setFontSize(transposedChord ? chordSize : Math.max(7.5, chordSize - 1.5));
                doc.setTextColor(
                  transposedChord ? colors.chord[0] : colors.textMuted[0],
                  transposedChord ? colors.chord[1] : colors.textMuted[1],
                  transposedChord ? colors.chord[2] : colors.textMuted[2]
                );
                doc.text(topLabel, chordX, currentY + 3.5);
              }

              doc.setFont('helvetica', 'normal');
              doc.setFontSize(lyricsSize);
              const lyricsWidth = doc.getTextWidth(item.lyrics || ' ');
              doc.setFont('courier', 'bold');
              doc.setFontSize(chordSize);
              const chordWidth = doc.getTextWidth(topLabel ? topLabel + ' ' : '');

              chordX += Math.max(lyricsWidth, chordWidth);
            });

            currentY += 4.5;
          }

          // Draw lyrics row
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(lyricsSize);
          doc.setTextColor(colors.text[0], colors.text[1], colors.text[2]);

          let textX = currentX;
          line.items.forEach(item => {
            if (item.lyrics) {
              doc.text(item.lyrics, textX, currentY + 3.5);
            }

            const lyricsWidth = doc.getTextWidth(item.lyrics || ' ');
            const transposedChord = options.showChords && item.chord
              ? transposeChord(item.chord, sectionOffset, options.notation, sectionRefKey)
              : '';
            const annText = item.annotation ? `(${item.annotation})` : '';
            const topLabel = [transposedChord, annText].filter(Boolean).join(' ');

            doc.setFont('courier', 'bold');
            doc.setFontSize(chordSize);
            const chordWidth = doc.getTextWidth(topLabel ? topLabel + ' ' : '');
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(lyricsSize);

            textX += Math.max(lyricsWidth, chordWidth);
          });

          currentY += 5.5 * scale;
        }
      }

      // Draw vertical side-bar for section
      doc.setDrawColor(secBorderColor[0], secBorderColor[1], secBorderColor[2]);
      doc.setLineWidth(1.2);
      doc.line(marginX, secStartY, marginX, currentY);

      currentY += 4;
    }

    // Draw legal footer for this song if CCLI or Copyright exists
    const effectiveCcli = (song.ccli || parsedData.ccli || '').trim();
    const effectiveCopyright = (song.copyright || parsedData.copyright || '').trim();
    if (effectiveCcli || effectiveCopyright) {
      if (currentY + 12 > pageHeight - marginY - 10) {
        doc.addPage();
        renderPageBackground();
        currentY = marginY + 4;
      }
      currentY += 3;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(colors.textMuted[0], colors.textMuted[1], colors.textMuted[2]);
      const legalParts: string[] = [];
      if (effectiveCopyright) legalParts.push(effectiveCopyright);
      if (effectiveCcli) legalParts.push(`Chant CCLI N° ${effectiveCcli}`);
      doc.text(legalParts.join('   •   '), marginX + 3, currentY + 3);
      currentY += 8;
    }
  }

  // ==========================================
  // 3. NUMBER ALL PAGES WITH TOTAL COUNT
  // ==========================================
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    renderFooter(i);
  }

  // Generate binary output
  const blob = doc.output('blob');
  const sanitizedName = (setlist.name || 'Setlist')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '-')
    .replace(/-+/g, '-');
  const dateSuffix = setlist.date ? `-${setlist.date}` : '';
  const fileName = `${sanitizedName}${dateSuffix}.pdf`;

  return { doc, blob, fileName };
}

/**
 * Share PDF file using Web Share API (WhatsApp, Telegram, AirDrop, etc.) with fallback to download
 */
export async function sharePdfFile(
  blob: Blob,
  fileName: string,
  title: string,
  text: string
): Promise<{ success: boolean; method: 'web-share' | 'download' | 'error'; message?: string }> {
  try {
    const file = new File([blob], fileName, { type: 'application/pdf' });

    // Check if device supports sharing files
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({
        title: title || 'Setlist MéloBook',
        text: text || 'Voici la partition/setlist au format PDF.',
        files: [file]
      });
      return { success: true, method: 'web-share' };
    }
  } catch (err: any) {
    if (err.name === 'AbortError') {
      return { success: false, method: 'web-share', message: 'Partage annulé par l\'utilisateur.' };
    }
    console.warn('Web Share API error, falling back to download:', err);
  }

  // Fallback: Trigger browser file download
  try {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    return { success: true, method: 'download' };
  } catch (err: any) {
    return { success: false, method: 'error', message: err.message };
  }
}
