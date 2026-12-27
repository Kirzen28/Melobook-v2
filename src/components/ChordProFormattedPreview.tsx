import React, { useMemo } from 'react';
import { cleanImportedChordPro, parseChordPro } from '../utils/chordUtils';
import { getSectionTypeConfig } from '../utils/visualEditorUtils';

interface ChordProFormattedPreviewProps {
  chordPro: string;
  clean?: boolean;
  emptyText?: string;
}

export const ChordProFormattedPreview: React.FC<ChordProFormattedPreviewProps> = ({
  chordPro,
  clean = false,
  emptyText = 'Aucun contenu à afficher pour ce chant.'
}) => {
  const parsed = useMemo(() => {
    const source = chordPro ? (clean ? cleanImportedChordPro(chordPro) : chordPro) : '';
    return source ? parseChordPro(source) : null;
  }, [chordPro, clean]);

  if (!parsed || parsed.sections.length === 0) {
    return (
      <p className="text-xs text-slate-500 dark:text-gray-400 italic">
        {emptyText}
      </p>
    );
  }

  return (
    <div className="space-y-5 font-chord">
      {parsed.sections.map((section, sIdx) => {
        const typeConfig = getSectionTypeConfig(section.type, section.title);
        const sectionLabel = section.title?.trim() || (section.type !== 'general' ? typeConfig.label : '');
        return (
          <div key={sIdx} className="space-y-1.5">
            {sectionLabel && (
              <div className="flex items-center gap-2 pb-1">
                <span
                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border text-[11px] font-bold uppercase tracking-wider ${typeConfig.badgeBg} ${typeConfig.badgeBorder} ${typeConfig.badgeText}`}
                >
                  {sectionLabel}
                  {section.repeat && section.repeat > 1 ? ` ×${section.repeat}` : ''}
                </span>
              </div>
            )}

            <div className="space-y-1.5 leading-relaxed">
              {section.lines.map((line, lIdx) => {
                if (line.type === 'empty') {
                  return <div key={lIdx} className="h-2.5" />;
                }
                if (line.type === 'comment') {
                  return (
                    <p key={lIdx} className="text-xs sm:text-sm text-sky-700 dark:text-sky-300/90 font-medium">
                      {line.comment}
                    </p>
                  );
                }
                if (line.type === 'comment_italic') {
                  return (
                    <p key={lIdx} className="text-xs sm:text-sm italic text-cyan-700 dark:text-cyan-300/90">
                      {line.comment}
                    </p>
                  );
                }
                if (line.type === 'comment_box') {
                  return (
                    <div
                      key={lIdx}
                      className="inline-block px-2.5 py-1 rounded border border-amber-500/40 bg-amber-50 dark:bg-amber-950/20 text-xs sm:text-sm font-medium text-amber-700 dark:text-amber-200"
                    >
                      {line.comment}
                    </div>
                  );
                }
                if (line.type === 'tab_row') {
                  return (
                    <pre
                      key={lIdx}
                      className="font-mono text-xs text-sky-700 dark:text-sky-200/95 bg-white/70 dark:bg-[#101014]/70 border border-slate-200 dark:border-[#24242C] rounded px-2.5 py-1 overflow-x-auto leading-snug whitespace-pre"
                    >
                      {line.tabText}
                    </pre>
                  );
                }
                if (line.type === 'grid_row') {
                  return (
                    <div
                      key={lIdx}
                      className="font-mono text-xs sm:text-sm font-semibold text-blue-600 dark:text-blue-400 whitespace-pre-wrap tabular-nums"
                    >
                      {line.gridRaw}
                    </div>
                  );
                }

                const hasTopRow = line.items.some((it) => it.chord || it.annotation);
                return (
                  <div key={lIdx} className="flex flex-wrap items-end leading-snug">
                    {line.items.map((item, iIdx) => (
                      <span key={iIdx} className="inline-flex flex-col items-start">
                        {hasTopRow && (
                          <>
                            {item.annotation && (
                              <span className="text-[10px] italic text-amber-700 dark:text-amber-300/90 leading-none mb-0.5 pr-1">
                                ({item.annotation})
                              </span>
                            )}
                            <span
                              className={`font-mono text-xs font-bold text-blue-600 dark:text-blue-400 leading-none mb-0.5 pr-1.5 select-none ${
                                item.chord ? '' : 'opacity-0'
                              }`}
                            >
                              {item.chord || '\u00A0'}
                            </span>
                          </>
                        )}
                        <span className="text-sm text-slate-900 dark:text-[#E0E0E0] font-sans whitespace-pre">
                          {item.lyrics || (item.chord ? ' ' : '')}
                        </span>
                      </span>
                    ))}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
};
