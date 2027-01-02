import React, { useState, useEffect, useMemo, useCallback, useRef, useImperativeHandle } from 'react';
import { BiblePassageData, BibleVerseItem } from '../types';
import { PresentationSlide, cleanBibleVerseText } from '../utils/presentationUtils';
import { canAutoFocusSearch } from '../utils/autoFocusUtils';
import {
  BIBLE_BOOKS,
  BibleBookInfo,
  parseScriptureReference,
  findBookByAliasOrName,
  normalizeSearchString
} from '../data/bibleBooksData';
import {
  BIBLE_TRANSLATIONS,
  BibleTranslationInfo,
  DEFAULT_TRANSLATION,
  getChapterVerses,
  getPassageData,
  searchBibleKeywords
} from '../services/bibleService';
import { includesIgnoreAccents } from '../utils/songSearchUtils';
import {
  BookOpen,
  Search,
  Zap,
  ChevronRight,
  ChevronLeft,
  Clock,
  Sparkles,
  Check,
  RotateCcw,
  Square,
  ListPlus,
  Bookmark,
  Book,
  ArrowRight,
  ChevronDown,
  Globe,
  Columns,
  ArrowLeftRight,
  X,
  Loader2,
  Rows2
} from 'lucide-react';
import { safeStorageGet, safeStorageSet } from '../utils/safeStorage';

export interface BibleProjectionHandle {
  projectCurrent: () => void;
  addCurrentToQueue: () => void;
  setBilingualFormat: (format: 'stacked' | 'columns') => void;
}

interface BibleProjectionModuleProps {
  onProjectLive: (passage: BiblePassageData, secondaryPassage?: BiblePassageData | null, format?: 'stacked' | 'columns') => void;
  onAddToQueue: (passage: BiblePassageData, secondaryPassage?: BiblePassageData | null, format?: 'stacked' | 'columns') => void;
  activeLiveBibleRef?: string | null;
  liveSlides?: PresentationSlide[];
  liveSlideIndex?: number;
  onSelectLiveSlide?: (index: number) => void;
  onStopLive?: () => void;
  onNextLiveVerse?: () => void;
  onPrevLiveVerse?: () => void;
  onBilingualStateChange?: (enabled: boolean, format: 'stacked' | 'columns') => void;
  onCanAddToQueueChange?: (canAdd: boolean) => void;
  className?: string;
}

const BOOK_CATEGORY_COLORS: Record<string, string> = {
  Pentateuque: '#EF4444', // Rouge (Genèse à Deutéronome)
  Historique: '#F97316',  // Orange (Josué à Esther)
  Poétique: '#F59E0B',    // Ambre (Job à Cantique des Cantiques)
  Prophètes: '#10B981',   // Émeraude (Ésaïe à Malachie)
  Évangiles: '#0EA5E9',   // Bleu ciel (Matthieu à Jean)
  Actes: '#06B6D4',       // Cyan (Actes)
  Épîtres: '#8B5CF6',     // Violet (Romains à Jude)
  Apocalypse: '#EC4899',  // Rose (Apocalypse)
};

const THEMATIC_PASSAGES = [
  { label: 'Le Salut', ref: 'Jean 3:16' },
  { label: 'La Grâce', ref: 'Éphésiens 2:8-9' },
  { label: 'Toutes choses concourent', ref: 'Romains 8:28' },
  { label: 'Le Berger', ref: 'Psaumes 23:1-4' },
  { label: 'L\'Abri du Très-Haut', ref: 'Psaumes 91:1-2' },
  { label: 'Je puis tout', ref: 'Philippiens 4:13' },
  { label: 'Les aigles', ref: 'Ésaïe 40:31' },
  { label: 'La Foi', ref: 'Hébreux 11:1' },
  { label: 'L\'Amour', ref: '1 Corinthiens 13:4-8' },
  { label: 'Paix & Prière', ref: 'Philippiens 4:6-7' },
  { label: 'Nouvelle créature', ref: '2 Corinthiens 5:17' },
  { label: 'Confession', ref: 'Romains 10:9' }
];

export const LanguageFlagIcon: React.FC<{ language: string; className?: string }> = ({
  language,
  className = 'w-4 h-3'
}) => {
  if (language === 'Français' || language === 'FR') {
    return (
      <svg
        className={`${className} inline-block shrink-0 rounded-xs shadow-xs overflow-hidden border border-slate-200 dark:border-white/15`}
        viewBox="0 0 3 2"
        role="img"
        aria-label="Drapeau Français"
      >
        <rect width="1" height="2" fill="#002395" />
        <rect width="1" height="2" x="1" fill="#FFFFFF" />
        <rect width="1" height="2" x="2" fill="#ED2939" />
      </svg>
    );
  }

  if (language === 'English' || language === 'EN') {
    return (
      <svg
        className={`${className} inline-block shrink-0 rounded-xs shadow-xs overflow-hidden border border-slate-200 dark:border-white/15`}
        viewBox="0 0 60 30"
        role="img"
        aria-label="Drapeau Anglais"
      >
        <clipPath id="uk-flag-clip">
          <rect width="60" height="30" />
        </clipPath>
        <g clipPath="url(#uk-flag-clip)">
          <path d="M0 0 v30 h60 v-30 z" fill="#012169" />
          <path d="M0 0 L60 30 M60 0 L0 30" stroke="#fff" strokeWidth="6" />
          <path d="M0 0 L60 30 M60 0 L0 30" stroke="#C8102E" strokeWidth="2" />
          <path d="M30 0 v30 M0 15 h60" stroke="#fff" strokeWidth="10" />
          <path d="M30 0 v30 M0 15 h60" stroke="#C8102E" strokeWidth="6" />
        </g>
      </svg>
    );
  }

  if (language === 'Español' || language === 'ES') {
    return (
      <svg
        className={`${className} inline-block shrink-0 rounded-xs shadow-xs overflow-hidden border border-slate-200 dark:border-white/15`}
        viewBox="0 0 3 2"
        role="img"
        aria-label="Drapeau Espagnol"
      >
        <rect width="3" height="0.5" y="0" fill="#AA151B" />
        <rect width="3" height="1" y="0.5" fill="#F1BF00" />
        <rect width="3" height="0.5" y="1.5" fill="#AA151B" />
      </svg>
    );
  }

  return null;
};

type TranslationLangFilter = 'all' | 'Français' | 'English' | 'Español';

const TRANSLATION_LANG_TABS: { id: TranslationLangFilter; label: string; full: string }[] = [
  { id: 'all', label: 'Toutes', full: 'Toutes les langues' },
  { id: 'Français', label: 'FR', full: 'Français' },
  { id: 'English', label: 'EN', full: 'English (Anglais)' },
  { id: 'Español', label: 'ES', full: 'Español (Espagnol)' }
];

const DROPDOWN_ACCENT_CLASSES = {
  amber: {
    container: 'border-slate-300 dark:border-[#2D2D3D]',
    headerTitle: 'text-slate-700 dark:text-gray-300',
    count: 'text-amber-700 dark:text-amber-400',
    inputFocus: 'focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20',
    tabActive: 'bg-amber-500/20 border-amber-500/50 text-amber-800 dark:text-amber-200 font-bold',
    optionActive: 'bg-amber-500/15 border-amber-500/45 text-amber-900 dark:text-amber-100 font-semibold',
    badgeActive: 'bg-amber-500 text-black',
    check: 'text-amber-600 dark:text-amber-400',
    reset: 'text-amber-700 dark:text-amber-300 border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20'
  },
  cyan: {
    container: 'border-cyan-500/40',
    headerTitle: 'text-cyan-700 dark:text-cyan-300',
    count: 'text-cyan-700 dark:text-cyan-400',
    inputFocus: 'focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20',
    tabActive: 'bg-cyan-500/20 border-cyan-500/50 text-cyan-800 dark:text-cyan-200 font-bold',
    optionActive: 'bg-cyan-500/15 border-cyan-500/45 text-cyan-900 dark:text-cyan-100 font-semibold',
    badgeActive: 'bg-cyan-500 text-black',
    check: 'text-cyan-600 dark:text-cyan-400',
    reset: 'text-cyan-700 dark:text-cyan-300 border-cyan-500/40 bg-cyan-500/10 hover:bg-cyan-500/20'
  }
} as const;

function filterBibleTranslations(query: string, langFilter: TranslationLangFilter): BibleTranslationInfo[] {
  const q = query.trim();
  return BIBLE_TRANSLATIONS.filter(t => {
    if (langFilter !== 'all' && t.language !== langFilter) return false;
    if (!q) return true;
    return (
      includesIgnoreAccents(t.name, q) ||
      includesIgnoreAccents(t.shortName, q) ||
      includesIgnoreAccents(t.language, q) ||
      includesIgnoreAccents(t.id, q) ||
      includesIgnoreAccents(t.apiCode, q) ||
      Boolean(t.aliases?.some(a => includesIgnoreAccents(a, q))) ||
      Boolean(t.year && t.year.includes(q))
    );
  });
}

// Surlignage insensible aux accents/casse via nœuds React (sans HTML brut)
function highlightSearchTerm(text: string, query: string): React.ReactNode {
  const normalizedQuery = normalizeSearchString(query);
  if (!normalizedQuery || normalizedQuery.length < 2) return text;

  let norm = '';
  const origStart: number[] = [];
  const origEnd: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const cleaned = text[i].normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    for (let j = 0; j < cleaned.length; j++) {
      norm += cleaned[j];
      origStart.push(i);
      origEnd.push(i + 1);
    }
  }

  const parts: React.ReactNode[] = [];
  let cursor = 0;
  let searchPos = 0;
  let matchIdx = 0;

  while (searchPos <= norm.length - normalizedQuery.length) {
    const found = norm.indexOf(normalizedQuery, searchPos);
    if (found === -1) break;
    const start = origStart[found];
    const end = origEnd[found + normalizedQuery.length - 1];
    if (start > cursor) parts.push(text.slice(cursor, start));
    parts.push(
      <mark
        key={`m-${matchIdx++}`}
        className="bg-amber-200/85 dark:bg-amber-500/30 text-amber-950 dark:text-amber-100 rounded-xs px-0.5 font-semibold"
      >
        {text.slice(start, end)}
      </mark>
    );
    cursor = end;
    searchPos = found + normalizedQuery.length;
  }

  if (parts.length === 0) return text;
  if (cursor < text.length) parts.push(text.slice(cursor));
  return parts;
}

interface TranslationDropdownMenuProps {
  accent: 'amber' | 'cyan';
  title: string;
  placeholder: string;
  selectedId: string;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  langFilter: TranslationLangFilter;
  onLangFilterChange: (lang: TranslationLangFilter) => void;
  translations: BibleTranslationInfo[];
  langOrder: ('Français' | 'English' | 'Español')[];
  onSelect: (id: string) => void;
  onClose: () => void;
  alignClassName?: string;
}

const TranslationDropdownMenu: React.FC<TranslationDropdownMenuProps> = ({
  accent,
  title,
  placeholder,
  selectedId,
  searchQuery,
  onSearchChange,
  langFilter,
  onLangFilterChange,
  translations,
  langOrder,
  onSelect,
  onClose,
  alignClassName = 'left-0 sm:left-auto sm:right-0'
}) => {
  const styles = DROPDOWN_ACCENT_CLASSES[accent];
  const visibleLanguages = langFilter === 'all' ? langOrder : [langFilter];

  return (
    <div
      role="listbox"
      aria-label={title}
      className={`absolute ${alignClassName} top-full mt-1.5 w-[min(21rem,calc(100vw-2rem))] sm:w-[22rem] bg-white dark:bg-[#14141B] border ${styles.container} rounded-2xl shadow-2xl p-2 z-50 flex flex-col max-h-[26rem] animate-in fade-in zoom-in-95 duration-100`}
    >
      {/* En-tête */}
      <div className="px-2 pb-1.5 border-b border-slate-200 dark:border-[#22222E] flex items-center justify-between gap-2 mb-2 shrink-0">
        <span className={`text-[10px] font-bold uppercase tracking-wider ${styles.headerTitle}`}>
          {title}
        </span>
        <span className={`text-[10px] font-mono font-semibold ${styles.count}`}>
          {translations.length} / {BIBLE_TRANSLATIONS.length}
        </span>
      </div>

      {/* Champ de filtre */}
      <div className="relative mb-2 shrink-0">
        <Search className="w-3.5 h-3.5 text-slate-500 dark:text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation();
              onClose();
            }
          }}
          placeholder={placeholder}
          className={`w-full h-8 bg-[#EDF1F5] dark:bg-[#181822] border border-slate-300 dark:border-[#2D2D3D] rounded-lg pl-8 pr-8 text-xs text-slate-900 dark:text-white placeholder:text-slate-500 dark:placeholder:text-gray-500 focus:outline-none transition-all font-sans ${styles.inputFocus}`}
          autoFocus={canAutoFocusSearch()}
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => onSearchChange('')}
            className="absolute right-1.5 top-1/2 -translate-y-1/2 h-5 w-5 rounded-md text-slate-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-[#2A2A3A] inline-flex items-center justify-center cursor-pointer transition-colors"
            title="Effacer le filtre"
          >
            <X className="w-3 h-3" />
          </button>
        )}
      </div>

      {/* Onglets rapides de langue */}
      <div className="grid grid-cols-4 gap-1 mb-2 shrink-0" role="tablist" aria-label="Filtrer par langue">
        {TRANSLATION_LANG_TABS.map(tab => {
          const isActive = langFilter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              title={tab.full}
              onClick={() => onLangFilterChange(tab.id)}
              className={`h-7 px-1.5 rounded-lg text-[11px] border inline-flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                isActive
                  ? styles.tabActive
                  : 'bg-[#EDF1F5] dark:bg-[#1C1C28] border-slate-300/80 dark:border-[#2B2B3B] text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:border-slate-400 dark:hover:border-[#3D3D52]'
              }`}
            >
              {tab.id !== 'all' && <LanguageFlagIcon language={tab.id} className="w-3.5 h-2.5 shrink-0" />}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Liste des traductions */}
      <div className="overflow-y-auto custom-scrollbar flex-1 min-h-0 pr-0.5 space-y-2">
        {translations.length === 0 ? (
          <div className="py-6 px-3 text-center text-xs text-slate-600 dark:text-gray-400 space-y-2">
            <p className="font-medium text-slate-800 dark:text-gray-200">Aucune version trouvée</p>
            {searchQuery.trim() && (
              <p className="text-[11px] text-slate-500 dark:text-gray-500">pour « {searchQuery.trim()} »</p>
            )}
            <button
              type="button"
              onClick={() => {
                onSearchChange('');
                onLangFilterChange('all');
              }}
              className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${styles.reset}`}
            >
              Réinitialiser les filtres
            </button>
          </div>
        ) : (
          visibleLanguages.map(lang => {
            const translationsInLang = translations.filter(t => t.language === lang);
            if (translationsInLang.length === 0) return null;
            const langTitle = lang === 'Français' ? 'Français' : lang === 'English' ? 'English (Anglais)' : 'Español (Espagnol)';

            return (
              <div key={lang} className="space-y-1">
                {langFilter === 'all' && (
                  <div className="px-2 py-0.5 text-[10px] font-bold text-slate-500 dark:text-gray-400 uppercase tracking-wide flex items-center gap-1.5">
                    <LanguageFlagIcon language={lang} className="w-3.5 h-2.5" />
                    <span>{langTitle}</span>
                  </div>
                )}
                <div className="space-y-0.5">
                  {translationsInLang.map(tr => {
                    const isSelected = selectedId === tr.id;
                    return (
                      <button
                        key={tr.id}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => {
                          onSelect(tr.id);
                          onClose();
                        }}
                        className={`w-full text-left px-2 py-1.5 rounded-lg text-xs border transition-colors flex items-center gap-2 cursor-pointer ${
                          isSelected
                            ? styles.optionActive
                            : 'bg-transparent border-transparent hover:bg-[#EDF1F5] dark:hover:bg-[#1E1E2B] hover:border-slate-300/80 dark:hover:border-[#2E2E40] text-slate-800 dark:text-gray-200'
                        }`}
                      >
                        <span
                          className={`w-14 text-center py-0.5 rounded-md text-[10px] font-mono font-bold uppercase tracking-wide shrink-0 ${
                            isSelected
                              ? styles.badgeActive
                              : 'bg-[#EDF1F5] dark:bg-[#232332] border border-slate-300/70 dark:border-[#323246] text-slate-700 dark:text-gray-200'
                          }`}
                        >
                          {tr.shortName}
                        </span>
                        <span className="min-w-0 flex-1 flex items-baseline gap-1.5">
                          <span className="truncate font-medium">{tr.name}</span>
                          {tr.year && (
                            <span className="text-[10px] text-slate-500 dark:text-gray-400 font-mono shrink-0">
                              {tr.year}
                            </span>
                          )}
                        </span>
                        <span className="flex items-center gap-1.5 shrink-0">
                          {tr.isOfflineReady ? (
                            <span
                              title="Domaine public — disponible hors-ligne"
                              className="w-5 h-5 rounded-md text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-500/30 inline-flex items-center justify-center"
                            >
                              <Zap className="w-2.5 h-2.5" />
                            </span>
                          ) : (
                            <span
                              title="Sous licence — chargement en ligne via API"
                              className="w-5 h-5 rounded-md text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60 border border-blue-500/30 inline-flex items-center justify-center"
                            >
                              <Globe className="w-2.5 h-2.5" />
                            </span>
                          )}
                          <span className="w-4 inline-flex items-center justify-center">
                            {isSelected && <Check className={`w-3.5 h-3.5 ${styles.check}`} />}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Légende compacte */}
      <div className="mt-2 pt-2 border-t border-slate-200 dark:border-[#22222E] px-2 flex items-center justify-between gap-2 text-[10px] text-slate-600 dark:text-gray-400 shrink-0">
        <span className="inline-flex items-center gap-1">
          <span className="w-4 h-4 rounded text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-500/30 inline-flex items-center justify-center">
            <Zap className="w-2.5 h-2.5" />
          </span>
          <span>Hors-ligne</span>
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="w-4 h-4 rounded text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60 border border-blue-500/30 inline-flex items-center justify-center">
            <Globe className="w-2.5 h-2.5" />
          </span>
          <span>En ligne (API)</span>
        </span>
      </div>
    </div>
  );
};

export const BibleProjectionModule = React.forwardRef<BibleProjectionHandle, BibleProjectionModuleProps>(({
  onProjectLive,
  onAddToQueue,
  activeLiveBibleRef,
  liveSlides,
  liveSlideIndex = 0,
  onSelectLiveSlide,
  onStopLive,
  onNextLiveVerse,
  onPrevLiveVerse,
  onBilingualStateChange,
  onCanAddToQueueChange,
  className
}, ref) => {
  // Traduction courante (LSG par défaut)
  const [selectedTranslation, setSelectedTranslation] = useState<string>(() => {
    try {
      return safeStorageGet('bible_selected_translation') || DEFAULT_TRANSLATION;
    } catch {
      return DEFAULT_TRANSLATION;
    }
  });

  const handleSelectTranslation = (tr: string) => {
    setSelectedTranslation(tr);
    try {
      safeStorageSet('bible_selected_translation', tr);
    } catch {}
  };

  // Liste déroulante des versions de la Bible
  const [isTranslationDropdownOpen, setIsTranslationDropdownOpen] = useState(false);
  const [translationSearchQuery, setTranslationSearchQuery] = useState('');
  const [translationLangFilter, setTranslationLangFilter] = useState<TranslationLangFilter>('all');
  const translationDropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (translationDropdownRef.current && !translationDropdownRef.current.contains(e.target as Node)) {
        setIsTranslationDropdownOpen(false);
      }
    };
    if (isTranslationDropdownOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
    } else {
      setTranslationSearchQuery('');
      setTranslationLangFilter('all');
    }
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
    };
  }, [isTranslationDropdownOpen]);

  const currentTranslation = useMemo(() => {
    return BIBLE_TRANSLATIONS.find(t => t.id === selectedTranslation) || BIBLE_TRANSLATIONS[0];
  }, [selectedTranslation]);

  // Filtrage des versions de la Bible selon la requête et l'onglet de langue
  const filteredTranslations = useMemo(
    () => filterBibleTranslations(translationSearchQuery, translationLangFilter),
    [translationSearchQuery, translationLangFilter]
  );

  // Mode Bilingue pour le Module Bible
  const [isBilingual, setIsBilingual] = useState<boolean>(() => {
    try {
      return safeStorageGet('bible_bilingual_enabled') === 'true';
    } catch {
      return false;
    }
  });

  const [secondaryTranslation, setSecondaryTranslation] = useState<string>(() => {
    try {
      return safeStorageGet('bible_secondary_translation') || 'kjv';
    } catch {
      return 'kjv';
    }
  });

  const [bilingualFormat, setBilingualFormat] = useState<'stacked' | 'columns'>(() => {
    try {
      return (safeStorageGet('bible_bilingual_format') as 'stacked' | 'columns') || 'stacked';
    } catch {
      return 'stacked';
    }
  });

  useEffect(() => {
    onBilingualStateChange?.(isBilingual, bilingualFormat);
  }, [isBilingual, bilingualFormat, onBilingualStateChange]);

  const handleToggleBilingual = () => {
    setIsBilingual(prev => {
      const next = !prev;
      try {
        safeStorageSet('bible_bilingual_enabled', String(next));
      } catch {}
      return next;
    });
  };

  const handleSelectSecondaryTranslation = (tr: string) => {
    setSecondaryTranslation(tr);
    try {
      safeStorageSet('bible_secondary_translation', tr);
    } catch {}
  };


  const handleSwapTranslations = () => {
    const temp = selectedTranslation;
    setSelectedTranslation(secondaryTranslation);
    setSecondaryTranslation(temp);
    try {
      safeStorageSet('bible_selected_translation', secondaryTranslation);
      safeStorageSet('bible_secondary_translation', temp);
    } catch {}
  };

  // Liste déroulante de la 2ème version (secondaire)
  const [isSecondaryDropdownOpen, setIsSecondaryDropdownOpen] = useState(false);
  const [secondarySearchQuery, setSecondarySearchQuery] = useState('');
  const [secondaryLangFilter, setSecondaryLangFilter] = useState<TranslationLangFilter>('all');
  const secondaryDropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (secondaryDropdownRef.current && !secondaryDropdownRef.current.contains(e.target as Node)) {
        setIsSecondaryDropdownOpen(false);
      }
    };
    if (isSecondaryDropdownOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
    } else {
      setSecondarySearchQuery('');
      setSecondaryLangFilter('all');
    }
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
    };
  }, [isSecondaryDropdownOpen]);

  const currentSecondaryTranslation = useMemo(() => {
    return BIBLE_TRANSLATIONS.find(t => t.id === secondaryTranslation) || BIBLE_TRANSLATIONS[1] || BIBLE_TRANSLATIONS[0];
  }, [secondaryTranslation]);

  const filteredSecondaryTranslations = useMemo(
    () => filterBibleTranslations(secondarySearchQuery, secondaryLangFilter),
    [secondarySearchQuery, secondaryLangFilter]
  );

  // Barre de saisie rapide / commande
  const [quickSearchInput, setQuickSearchInput] = useState('');
  const [keywordResults, setKeywordResults] = useState<{
    book: BibleBookInfo;
    chapter: number;
    verse: number;
    text: string;
    referenceText: string;
  }[]>([]);
  const [isSearchingKeywords, setIsSearchingKeywords] = useState(false);

  // Livre, chapitre et versets sélectionnés dans le navigateur visuel
  const [selectedBook, setSelectedBook] = useState<BibleBookInfo>(() => BIBLE_BOOKS.find(b => b.id === 43) || BIBLE_BOOKS[0]); // Jean par défaut
  const [selectedChapter, setSelectedChapter] = useState<number>(3);
  const [selectedVerseStart, setSelectedVerseStart] = useState<number | null>(null);
  const [selectedVerseEnd, setSelectedVerseEnd] = useState<number | null>(null);

  // Référence pour auto-scroll sur le livre sélectionné
  const selectedBookItemRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    selectedBookItemRef.current?.scrollIntoView({ block: 'nearest' });
  }, [selectedBook.id]);



  // Versets du chapitre actuellement chargé
  const [chapterVerses, setChapterVerses] = useState<BibleVerseItem[]>([]);
  const [isLoadingChapter, setIsLoadingChapter] = useState<boolean>(false);

  // Versets de la version secondaire pour le mode bilingue
  const [secondaryChapterVerses, setSecondaryChapterVerses] = useState<BibleVerseItem[]>([]);
  const [isLoadingSecondary, setIsLoadingSecondary] = useState<boolean>(false);

  // Historique des versets projetés pendant la séance de culte
  const [recentSermonVerses, setRecentSermonVerses] = useState<BiblePassageData[]>(() => {
    try {
      const saved = safeStorageGet('bible_sermon_history');
      if (saved) return JSON.parse(saved);
    } catch {}
    return [];
  });

  // Mode auto : projection automatique dès qu'un verset est cliqué
  const [autoProject, setAutoProject] = useState<boolean>(() => {
    try {
      return safeStorageGet('bible_auto_project_mode') === 'true';
    } catch {
      return false;
    }
  });

  const handleToggleAutoProject = () => {
    setAutoProject(prev => {
      const next = !prev;
      try {
        safeStorageSet('bible_auto_project_mode', String(next));
      } catch {}
      return next;
    });
  };

  const addToRecentHistory = useCallback((passage: BiblePassageData) => {
    setRecentSermonVerses(prev => {
      const filtered = prev.filter(p => p.referenceText !== passage.referenceText || p.version !== passage.version);
      const next = [passage, ...filtered].slice(0, 12);
      try {
        safeStorageSet('bible_sermon_history', JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  // Détection en direct de la référence tapée dans l'input
  const detectedRef = useMemo(() => {
    return parseScriptureReference(quickSearchInput);
  }, [quickSearchInput]);

  // Synchronisation automatique de la recherche ultra rapide avec le sélecteur (livre, chapitre, verset)
  useEffect(() => {
    if (detectedRef) {
      setSelectedBook(detectedRef.book);
      setSelectedChapter(detectedRef.chapter);
      const vStart = detectedRef.verseStart || null;
      const vEnd = detectedRef.verseEnd || vStart;
      setSelectedVerseStart(vStart);
      setSelectedVerseEnd(vEnd);
      return;
    }

    const trimmed = quickSearchInput.trim();
    if (trimmed.length >= 2) {
      const matchedBook = findBookByAliasOrName(trimmed);
      if (matchedBook) {
        setSelectedBook(matchedBook);
        setSelectedChapter(1);
        setSelectedVerseStart(null);
        setSelectedVerseEnd(null);
        onStopLive?.();
      }
    }
  }, [detectedRef, quickSearchInput, onStopLive]);

  // Chargement asynchrone des versets du chapitre dès que book, chapter ou translation changent
  useEffect(() => {
    let isMounted = true;
    setIsLoadingChapter(true);
    getChapterVerses(selectedBook.id, selectedChapter, selectedTranslation)
      .then(verses => {
        if (isMounted) {
          setChapterVerses(verses);
          setIsLoadingChapter(false);
        }
      })
      .catch(() => {
        if (isMounted) setIsLoadingChapter(false);
      });
    return () => {
      isMounted = false;
    };
  }, [selectedBook.id, selectedChapter, selectedTranslation]);

  // Chargement asynchrone des versets de la version secondaire quand le mode bilingue est actif
  useEffect(() => {
    if (!isBilingual) return;
    let isMounted = true;
    setIsLoadingSecondary(true);
    getChapterVerses(selectedBook.id, selectedChapter, secondaryTranslation)
      .then(verses => {
        if (isMounted) {
          setSecondaryChapterVerses(verses);
          setIsLoadingSecondary(false);
        }
      })
      .catch(() => {
        if (isMounted) setIsLoadingSecondary(false);
      });
    return () => {
      isMounted = false;
    };
  }, [isBilingual, selectedBook.id, selectedChapter, secondaryTranslation]);

  // Si l'utilisateur tape une recherche par mot-clé (sans référence book/chapter valide)
  useEffect(() => {
    const q = quickSearchInput.trim();
    if (detectedRef || q.length < 3) {
      setKeywordResults([]);
      setIsSearchingKeywords(false);
      return;
    }

    const timer = setTimeout(async () => {
      setIsSearchingKeywords(true);
      try {
        const results = await searchBibleKeywords(q, selectedTranslation);
        setKeywordResults(results);
      } catch {
        setKeywordResults([]);
      } finally {
        setIsSearchingKeywords(false);
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [quickSearchInput, detectedRef, selectedTranslation]);

  // Sélection d'un livre : réinitialise le verset et éteint la projection pour afficher un écran noir
  const handleSelectBook = (book: BibleBookInfo) => {
    setSelectedBook(book);
    setSelectedChapter(1);
    setSelectedVerseStart(null);
    setSelectedVerseEnd(null);
    onStopLive?.();
  };

  // Sélection d'un chapitre : réinitialise le verset et éteint la projection pour afficher un écran noir
  const handleSelectChapter = (ch: number) => {
    setSelectedChapter(ch);
    setSelectedVerseStart(null);
    setSelectedVerseEnd(null);
    onStopLive?.();
  };

  // Sélection d'un verset : projette automatiquement si le mode auto / projection est activé
  const handleSelectVerse = useCallback((verseNum: number, isShiftKey: boolean = false) => {
    let vStart = verseNum;
    let vEnd = verseNum;
    if (isShiftKey && selectedVerseStart !== null) {
      // Sélection de plage avec Shift
      if (verseNum >= selectedVerseStart) {
        vStart = selectedVerseStart;
        vEnd = verseNum;
      } else {
        vStart = verseNum;
        vEnd = selectedVerseStart;
      }
    }
    setSelectedVerseStart(vStart);
    setSelectedVerseEnd(vEnd);

    // Si le mode auto est activé, projeter directement le verset cliqué
    if (autoProject) {
      const versesSlice = chapterVerses.filter(
        v => v.verseNumber >= vStart && v.verseNumber <= vEnd
      );
      const transObj = BIBLE_TRANSLATIONS.find(t => t.id === selectedTranslation) || BIBLE_TRANSLATIONS[0];
      let refText = `${selectedBook.name} ${selectedChapter}:${vStart}`;
      if (vEnd > vStart) {
        refText = `${selectedBook.name} ${selectedChapter}:${vStart}-${vEnd}`;
      }

      const passage: BiblePassageData = {
        bookId: selectedBook.id,
        bookName: selectedBook.name,
        chapter: selectedChapter,
        verseStart: vStart,
        verseEnd: vEnd,
        version: transObj.shortName,
        referenceText: refText,
        text: versesSlice.map(v => `${v.verseNumber}. ${v.text}`).join('\n\n'),
        verses: versesSlice.length > 0 ? versesSlice : [{ verseNumber: vStart, text: 'Chargement...' }]
      };

      let secPassage: BiblePassageData | undefined = undefined;
      if (isBilingual) {
        const secSlice = secondaryChapterVerses.filter(
          v => v.verseNumber >= vStart && v.verseNumber <= vEnd
        );
        const secTransObj = BIBLE_TRANSLATIONS.find(t => t.id === secondaryTranslation) || BIBLE_TRANSLATIONS[1] || BIBLE_TRANSLATIONS[0];
        secPassage = {
          bookId: selectedBook.id,
          bookName: selectedBook.name,
          chapter: selectedChapter,
          verseStart: vStart,
          verseEnd: vEnd,
          version: secTransObj.shortName,
          referenceText: refText,
          text: secSlice.map(v => `${v.verseNumber}. ${v.text}`).join('\n\n'),
          verses: secSlice.length > 0 ? secSlice : [{ verseNumber: vStart, text: 'Chargement...' }]
        };
      }

      addToRecentHistory(passage);
      onProjectLive(passage, isBilingual ? secPassage : null, bilingualFormat);
    }
  }, [selectedVerseStart, autoProject, chapterVerses, secondaryChapterVerses, selectedTranslation, secondaryTranslation, isBilingual, bilingualFormat, selectedBook, selectedChapter, addToRecentHistory, onProjectLive]);

  // Navigation au verset suivant (raccourcis clavier Flèche Droite / Bas / Espace)
  const handleNextVerse = useCallback(async () => {
    if (selectedVerseStart === null) {
      const firstNum = chapterVerses.length > 0 ? chapterVerses[0].verseNumber : 1;
      handleSelectVerse(firstNum);
      return;
    }

    const currentV = selectedVerseEnd || selectedVerseStart;
    const maxInChapter = chapterVerses.length > 0
      ? chapterVerses[chapterVerses.length - 1].verseNumber
      : chapterVerses.length;

    if (currentV < maxInChapter) {
      handleSelectVerse(currentV + 1);
    } else if (selectedChapter < selectedBook.chapters) {
      // Passer au chapitre suivant, verset 1
      const nextCh = selectedChapter + 1;
      setSelectedChapter(nextCh);
      setSelectedVerseStart(1);
      setSelectedVerseEnd(1);

      try {
        const nextVerses = await getChapterVerses(selectedBook.id, nextCh, selectedTranslation);
        setChapterVerses(nextVerses);
        if (autoProject) {
          const transObj = BIBLE_TRANSLATIONS.find(t => t.id === selectedTranslation) || BIBLE_TRANSLATIONS[0];
          const v1 = nextVerses.find(v => v.verseNumber === 1);
          const passage: BiblePassageData = {
            bookId: selectedBook.id,
            bookName: selectedBook.name,
            chapter: nextCh,
            verseStart: 1,
            verseEnd: 1,
            version: transObj.shortName,
            referenceText: `${selectedBook.name} ${nextCh}:1`,
            text: v1 ? `1. ${v1.text}` : '',
            verses: v1 ? [v1] : [{ verseNumber: 1, text: 'Chargement...' }]
          };

          let secPassage: BiblePassageData | undefined = undefined;
          if (isBilingual) {
            try {
              const secNextVerses = await getChapterVerses(selectedBook.id, nextCh, secondaryTranslation);
              setSecondaryChapterVerses(secNextVerses);
              const secTransObj = BIBLE_TRANSLATIONS.find(t => t.id === secondaryTranslation) || BIBLE_TRANSLATIONS[1];
              const secV1 = secNextVerses.find(v => v.verseNumber === 1);
              secPassage = {
                bookId: selectedBook.id,
                bookName: selectedBook.name,
                chapter: nextCh,
                verseStart: 1,
                verseEnd: 1,
                version: secTransObj.shortName,
                referenceText: `${selectedBook.name} ${nextCh}:1`,
                text: secV1 ? `1. ${secV1.text}` : '',
                verses: secV1 ? [secV1] : [{ verseNumber: 1, text: 'Chargement...' }]
              };
            } catch {}
          }

          addToRecentHistory(passage);
          onProjectLive(passage, isBilingual ? secPassage : null, bilingualFormat);
        }
      } catch {}
    }
  }, [selectedVerseStart, selectedVerseEnd, chapterVerses, selectedBook, selectedChapter, selectedTranslation, secondaryTranslation, isBilingual, bilingualFormat, autoProject, handleSelectVerse, addToRecentHistory, onProjectLive]);

  // Navigation au verset précédent (raccourcis clavier Flèche Gauche / Haut / PageUp)
  const handlePrevVerse = useCallback(async () => {
    if (selectedVerseStart === null) {
      const firstNum = chapterVerses.length > 0 ? chapterVerses[0].verseNumber : 1;
      handleSelectVerse(firstNum);
      return;
    }

    if (selectedVerseStart > 1) {
      handleSelectVerse(selectedVerseStart - 1);
    } else if (selectedChapter > 1) {
      // Revenir au chapitre précédent, dernier verset
      const prevCh = selectedChapter - 1;
      setSelectedChapter(prevCh);
      try {
        const prevVerses = await getChapterVerses(selectedBook.id, prevCh, selectedTranslation);
        setChapterVerses(prevVerses);
        const lastVNum = prevVerses.length > 0 ? prevVerses[prevVerses.length - 1].verseNumber : 1;
        setSelectedVerseStart(lastVNum);
        setSelectedVerseEnd(lastVNum);

        if (autoProject) {
          const transObj = BIBLE_TRANSLATIONS.find(t => t.id === selectedTranslation) || BIBLE_TRANSLATIONS[0];
          const lastV = prevVerses.find(v => v.verseNumber === lastVNum);
          const passage: BiblePassageData = {
            bookId: selectedBook.id,
            bookName: selectedBook.name,
            chapter: prevCh,
            verseStart: lastVNum,
            verseEnd: lastVNum,
            version: transObj.shortName,
            referenceText: `${selectedBook.name} ${prevCh}:${lastVNum}`,
            text: lastV ? `${lastVNum}. ${lastV.text}` : '',
            verses: lastV ? [lastV] : [{ verseNumber: lastVNum, text: 'Chargement...' }]
          };

          let secPassage: BiblePassageData | undefined = undefined;
          if (isBilingual) {
            try {
              const secPrevVerses = await getChapterVerses(selectedBook.id, prevCh, secondaryTranslation);
              setSecondaryChapterVerses(secPrevVerses);
              const secTransObj = BIBLE_TRANSLATIONS.find(t => t.id === secondaryTranslation) || BIBLE_TRANSLATIONS[1];
              const secLastV = secPrevVerses.find(v => v.verseNumber === lastVNum);
              secPassage = {
                bookId: selectedBook.id,
                bookName: selectedBook.name,
                chapter: prevCh,
                verseStart: lastVNum,
                verseEnd: lastVNum,
                version: secTransObj.shortName,
                referenceText: `${selectedBook.name} ${prevCh}:${lastVNum}`,
                text: secLastV ? `${lastVNum}. ${secLastV.text}` : '',
                verses: secLastV ? [secLastV] : [{ verseNumber: lastVNum, text: 'Chargement...' }]
              };
            } catch {}
          }

          addToRecentHistory(passage);
          onProjectLive(passage, isBilingual ? secPassage : null, bilingualFormat);
        }
      } catch {}
    }
  }, [selectedVerseStart, chapterVerses, selectedBook, selectedChapter, selectedTranslation, secondaryTranslation, isBilingual, bilingualFormat, autoProject, handleSelectVerse, addToRecentHistory, onProjectLive]);

  const liveTotalSlides = liveSlides?.length || 0;
  const hasLiveMultiSlides = Boolean(activeLiveBibleRef && liveTotalSlides > 1);

  const handleSmartNext = useCallback(() => {
    if (hasLiveMultiSlides && liveSlideIndex < liveTotalSlides - 1) {
      if (onSelectLiveSlide) {
        onSelectLiveSlide(liveSlideIndex + 1);
      } else {
        onNextLiveVerse?.();
      }
      return;
    }
    handleNextVerse();
  }, [hasLiveMultiSlides, liveSlideIndex, liveTotalSlides, onSelectLiveSlide, onNextLiveVerse, handleNextVerse]);

  const handleSmartPrev = useCallback(() => {
    if (hasLiveMultiSlides && liveSlideIndex > 0) {
      if (onSelectLiveSlide) {
        onSelectLiveSlide(liveSlideIndex - 1);
      } else {
        onPrevLiveVerse?.();
      }
      return;
    }
    handlePrevVerse();
  }, [hasLiveMultiSlides, liveSlideIndex, onSelectLiveSlide, onPrevLiveVerse, handlePrevVerse]);

  // Écoute des raccourcis clavier pour naviguer entre les slides d'un long verset puis entre les versets
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(target?.tagName)) return;
      if (target?.isContentEditable) return;
      if (isTranslationDropdownOpen || isSecondaryDropdownOpen) return;

      if (['ArrowRight', 'ArrowDown', 'PageDown', ' '].includes(e.key)) {
        e.preventDefault();
        handleSmartNext();
      } else if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(e.key)) {
        e.preventDefault();
        handleSmartPrev();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleSmartNext, handleSmartPrev, isTranslationDropdownOpen, isSecondaryDropdownOpen]);

  // Défilement automatique dans la liste pour garder le verset sélectionné visible
  useEffect(() => {
    if (selectedVerseStart !== null) {
      const el = document.getElementById(`bible-verse-btn-${selectedVerseStart}`);
      el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [selectedVerseStart]);

  // Défilement automatique vers le chapitre sélectionné
  useEffect(() => {
    const el = document.getElementById(`bible-chapter-btn-${selectedChapter}`);
    el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [selectedChapter]);

  // Récupération de l'objet BiblePassageData pour la sélection courante (ou null si aucun verset sélectionné)
  const currentSelectedPassage = useMemo<BiblePassageData | null>(() => {
    if (selectedVerseStart === null) return null;
    const vEnd = selectedVerseEnd || selectedVerseStart;
    const versesSlice = chapterVerses.filter(
      v => v.verseNumber >= selectedVerseStart && v.verseNumber <= vEnd
    );
    const transObj = BIBLE_TRANSLATIONS.find(t => t.id === selectedTranslation) || BIBLE_TRANSLATIONS[0];

    let refText = `${selectedBook.name} ${selectedChapter}:${selectedVerseStart}`;
    if (vEnd > selectedVerseStart) {
      refText = `${selectedBook.name} ${selectedChapter}:${selectedVerseStart}-${vEnd}`;
    }

    return {
      bookId: selectedBook.id,
      bookName: selectedBook.name,
      chapter: selectedChapter,
      verseStart: selectedVerseStart,
      verseEnd: vEnd,
      version: transObj.shortName,
      referenceText: refText,
      text: versesSlice.map(v => `${v.verseNumber}. ${v.text}`).join('\n\n'),
      verses: versesSlice.length > 0 ? versesSlice : [{ verseNumber: selectedVerseStart, text: 'Chargement...' }]
    };
  }, [selectedBook, selectedChapter, selectedVerseStart, selectedVerseEnd, selectedTranslation, chapterVerses]);

  // Récupération de l'objet BiblePassageData pour la version secondaire (mode bilingue)
  const currentSecondaryPassage = useMemo<BiblePassageData | null>(() => {
    if (!isBilingual || selectedVerseStart === null) return null;
    const vEnd = selectedVerseEnd || selectedVerseStart;
    const versesSlice = secondaryChapterVerses.filter(
      v => v.verseNumber >= selectedVerseStart && v.verseNumber <= vEnd
    );
    const transObj = BIBLE_TRANSLATIONS.find(t => t.id === secondaryTranslation) || BIBLE_TRANSLATIONS[1] || BIBLE_TRANSLATIONS[0];

    let refText = `${selectedBook.name} ${selectedChapter}:${selectedVerseStart}`;
    if (vEnd > selectedVerseStart) {
      refText = `${selectedBook.name} ${selectedChapter}:${selectedVerseStart}-${vEnd}`;
    }

    return {
      bookId: selectedBook.id,
      bookName: selectedBook.name,
      chapter: selectedChapter,
      verseStart: selectedVerseStart,
      verseEnd: vEnd,
      version: transObj.shortName,
      referenceText: refText,
      text: versesSlice.map(v => `${v.verseNumber}. ${v.text}`).join('\n\n'),
      verses: versesSlice.length > 0 ? versesSlice : [{ verseNumber: selectedVerseStart, text: 'Chargement...' }]
    };
  }, [isBilingual, selectedBook, selectedChapter, selectedVerseStart, selectedVerseEnd, secondaryTranslation, secondaryChapterVerses]);

  // Vérifier si le passage courant est actuellement en diffusion directe
  const isCurrentlyLive = Boolean(
    activeLiveBibleRef &&
    currentSelectedPassage && (
      activeLiveBibleRef === `${currentSelectedPassage.referenceText} (${currentSelectedPassage.version})` ||
      activeLiveBibleRef.startsWith(currentSelectedPassage.referenceText)
    )
  );

  const handleSelectBilingualFormat = useCallback((fmt: 'stacked' | 'columns') => {
    setBilingualFormat(fmt);
    try {
      safeStorageSet('bible_bilingual_format', fmt);
    } catch {}
    if ((isCurrentlyLive || activeLiveBibleRef) && currentSelectedPassage) {
      onProjectLive(currentSelectedPassage, isBilingual ? currentSecondaryPassage : null, fmt);
    }
  }, [isCurrentlyLive, activeLiveBibleRef, currentSelectedPassage, isBilingual, currentSecondaryPassage, onProjectLive]);

  // Bouton unique fusionné : active directement le mode auto et projette immédiatement le passage
  const handleToggleProject = useCallback(() => {
    if (isCurrentlyLive || (autoProject && Boolean(activeLiveBibleRef))) {
      // Arrêt de la diffusion et désactivation
      setAutoProject(false);
      try {
        safeStorageSet('bible_auto_project_mode', 'false');
      } catch {}
      onStopLive?.();
      return;
    }

    // Activer directement le mode auto
    setAutoProject(true);
    try {
      safeStorageSet('bible_auto_project_mode', 'true');
    } catch {}

    // Si un verset est sélectionné, le projeter immédiatement
    if (currentSelectedPassage) {
      addToRecentHistory(currentSelectedPassage);
      onProjectLive(currentSelectedPassage, isBilingual ? currentSecondaryPassage : null, bilingualFormat);
    }
  }, [isCurrentlyLive, autoProject, activeLiveBibleRef, currentSelectedPassage, isBilingual, currentSecondaryPassage, bilingualFormat, addToRecentHistory, onProjectLive, onStopLive]);

  // Ajouter à la file de projection la sélection courante
  const handleAddToQueueCurrent = useCallback(() => {
    if (!currentSelectedPassage) return;
    addToRecentHistory(currentSelectedPassage);
    onAddToQueue(currentSelectedPassage, isBilingual ? currentSecondaryPassage : null, bilingualFormat);
  }, [currentSelectedPassage, isBilingual, currentSecondaryPassage, bilingualFormat, addToRecentHistory, onAddToQueue]);

  useEffect(() => {
    onCanAddToQueueChange?.(Boolean(currentSelectedPassage));
  }, [currentSelectedPassage, onCanAddToQueueChange]);

  useImperativeHandle(ref, () => ({
    projectCurrent: () => {
      if (currentSelectedPassage) {
        setAutoProject(true);
        try {
          safeStorageSet('bible_auto_project_mode', 'true');
        } catch {}
        addToRecentHistory(currentSelectedPassage);
        onProjectLive(currentSelectedPassage, isBilingual ? currentSecondaryPassage : null, bilingualFormat);
      } else {
        handleToggleProject();
      }
    },
    addCurrentToQueue: handleAddToQueueCurrent,
    setBilingualFormat: handleSelectBilingualFormat
  }));

  // Valider et projeter la référence tapée dans la recherche rapide
  const handleExecuteQuickRef = useCallback(async (projectLive: boolean = true) => {
    if (!detectedRef) return;
    const { book, chapter, verseStart, verseEnd } = detectedRef;
    setSelectedBook(book);
    setSelectedChapter(chapter);
    if (verseStart) {
      setSelectedVerseStart(verseStart);
      setSelectedVerseEnd(verseEnd || verseStart);
    } else {
      setSelectedVerseStart(1);
      setSelectedVerseEnd(1);
    }

    const passage = await getPassageData(book, chapter, verseStart, verseEnd, selectedTranslation);
    let secPassage: BiblePassageData | undefined = undefined;
    if (isBilingual) {
      secPassage = await getPassageData(book, chapter, verseStart, verseEnd, secondaryTranslation);
    }
    addToRecentHistory(passage);
    if (projectLive) {
      setAutoProject(true);
      try {
        safeStorageSet('bible_auto_project_mode', 'true');
      } catch {}
      onProjectLive(passage, isBilingual ? secPassage : null, bilingualFormat);
    } else {
      onAddToQueue(passage, isBilingual ? secPassage : null, bilingualFormat);
    }
    setQuickSearchInput('');
  }, [detectedRef, selectedTranslation, secondaryTranslation, isBilingual, bilingualFormat, addToRecentHistory, onProjectLive, onAddToQueue]);

  // Gestion de la touche Entrée dans la barre de commande
  const handleKeyDownInput = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (detectedRef) {
        handleExecuteQuickRef(true);
      } else if (keywordResults.length > 0) {
        const first = keywordResults[0];
        handleSelectKeywordResult(first, true);
      }
    }
  };

  // Sélection d'un résultat de recherche par mot-clé
  const handleSelectKeywordResult = async (item: {
    book: BibleBookInfo;
    chapter: number;
    verse: number;
  }, projectLive: boolean = false) => {
    setSelectedBook(item.book);
    setSelectedChapter(item.chapter);
    setSelectedVerseStart(item.verse);
    setSelectedVerseEnd(item.verse);
    setKeywordResults([]);

    const passage = await getPassageData(item.book, item.chapter, item.verse, item.verse, selectedTranslation);
    let secPassage: BiblePassageData | undefined = undefined;
    if (isBilingual) {
      secPassage = await getPassageData(item.book, item.chapter, item.verse, item.verse, secondaryTranslation);
    }
    addToRecentHistory(passage);
    if (projectLive) {
      setAutoProject(true);
      try {
        safeStorageSet('bible_auto_project_mode', 'true');
      } catch {}
      onProjectLive(passage, isBilingual ? secPassage : null, bilingualFormat);
    }
  };

  // Sélection d'un passage thématique prédéfini
  const handleSelectThematicPassage = async (refStr: string, projectLive: boolean = false) => {
    const parsed = parseScriptureReference(refStr);
    if (!parsed) return;
    setSelectedBook(parsed.book);
    setSelectedChapter(parsed.chapter);
    setSelectedVerseStart(parsed.verseStart || 1);
    setSelectedVerseEnd(parsed.verseEnd || parsed.verseStart || 1);

    const passage = await getPassageData(
      parsed.book,
      parsed.chapter,
      parsed.verseStart,
      parsed.verseEnd,
      selectedTranslation
    );
    let secPassage: BiblePassageData | undefined = undefined;
    if (isBilingual) {
      secPassage = await getPassageData(
        parsed.book,
        parsed.chapter,
        parsed.verseStart,
        parsed.verseEnd,
        secondaryTranslation
      );
    }
    addToRecentHistory(passage);
    if (projectLive) {
      setAutoProject(true);
      try {
        safeStorageSet('bible_auto_project_mode', 'true');
      } catch {}
      onProjectLive(passage, isBilingual ? secPassage : null, bilingualFormat);
    }
  };



  return (
    <div className={className ? `flex flex-col gap-4 text-slate-800 dark:text-gray-200 ${className}` : "bg-white dark:bg-[#121216] border border-slate-200 dark:border-[#23232C] rounded-2xl p-4 sm:p-5 shadow-xl flex flex-col gap-4 text-slate-800 dark:text-gray-200"}>
      
      {/* 1. Barre de Commande Rapide, Contrôle Direct & Versions regroupées */}
      <div className="space-y-2">
        {/* Ligne unique : Recherche à gauche + Versions à droite (+ Contrôle Direct si actif), retour auto sur mobile */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-slate-500 dark:text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="bible-quick-search-input"
              type="text"
              value={quickSearchInput}
              onChange={(e) => setQuickSearchInput(e.target.value)}
              onKeyDown={handleKeyDownInput}
              placeholder="Référence (ex: Jean 3:16, Ps 23) ou mot-clé…"
              className="w-full h-[38px] bg-slate-50 dark:bg-[#161621] border border-slate-300 dark:border-[#2B2B3B] focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 rounded-xl pl-9 pr-9 text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-500 dark:placeholder:text-gray-500 focus:outline-none transition-all shadow-inner font-sans"
              autoComplete="off"
              aria-label="Recherche rapide de passage ou mot-clé biblique"
            />
            {isSearchingKeywords ? (
              <Loader2 className="w-3.5 h-3.5 text-amber-500 animate-spin absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            ) : quickSearchInput ? (
              <button
                type="button"
                onClick={() => setQuickSearchInput('')}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 h-6 w-6 rounded-lg text-slate-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-[#262636] inline-flex items-center justify-center cursor-pointer transition-colors"
                title="Effacer la recherche"
                aria-label="Effacer la recherche"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            ) : null}
          </div>

          {/* Sélecteurs de version unifiés (initiales courtes) + Mode Bilingue */}
          <div className="bg-slate-50 dark:bg-[#161621] border border-slate-300 dark:border-[#2B2B3B] rounded-xl p-1 flex flex-wrap items-center gap-1.5 shrink-0 max-w-full">
            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              {/* Version Principale */}
              <div className="relative shrink-0" ref={translationDropdownRef}>
                <button
                  type="button"
                  id="bible-translation-dropdown-btn"
                  onClick={() => setIsTranslationDropdownOpen(prev => !prev)}
                  aria-haspopup="listbox"
                  aria-expanded={isTranslationDropdownOpen}
                  className={`flex items-center gap-1.5 h-7 px-2.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                    isTranslationDropdownOpen
                      ? 'bg-[#EDF1F5] dark:bg-[#222232] border-amber-500/70 text-slate-900 dark:text-white'
                      : 'bg-[#EDF1F5] dark:bg-[#1D1D2B] border-slate-300 dark:border-[#2E2E40] hover:border-amber-500/50 text-slate-800 dark:text-gray-200'
                  }`}
                  title={`${currentTranslation.name} — Changer la version principale`}
                >
                  <LanguageFlagIcon language={currentTranslation.language} className="w-3.5 h-2.5 shrink-0" />
                  <span className="font-mono font-bold tracking-wide text-amber-700 dark:text-amber-300 shrink-0">
                    {currentTranslation.shortName}
                  </span>
                  <ChevronDown className={`w-3.5 h-3.5 text-slate-600 dark:text-gray-400 transition-transform duration-150 shrink-0 ${isTranslationDropdownOpen ? 'rotate-180 text-amber-600 dark:text-amber-400' : ''}`} />
                </button>

                {isTranslationDropdownOpen && (
                  <TranslationDropdownMenu
                    accent="amber"
                    title="Versions de la Bible"
                    placeholder="Filtrer (ex: LSG, DRB, Segond, KJV)..."
                    selectedId={selectedTranslation}
                    searchQuery={translationSearchQuery}
                    onSearchChange={setTranslationSearchQuery}
                    langFilter={translationLangFilter}
                    onLangFilterChange={setTranslationLangFilter}
                    translations={filteredTranslations}
                    langOrder={['Français', 'English', 'Español']}
                    onSelect={handleSelectTranslation}
                    onClose={() => setIsTranslationDropdownOpen(false)}
                  />
                )}
              </div>

              {!isBilingual ? (
                <button
                  type="button"
                  onClick={handleToggleBilingual}
                  className="flex items-center gap-1.5 h-7 px-2.5 rounded-lg text-xs font-medium text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white bg-[#EDF1F5] dark:bg-[#1D1D2B] hover:bg-indigo-600/20 border border-slate-300 dark:border-[#2E2E40] hover:border-indigo-500/50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  title="Activer le mode bilingue (2 versions de la Bible en simultané)"
                >
                  <Columns className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                  <span>+ Bilingue</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={handleSwapTranslations}
                    className="h-7 w-7 rounded-lg bg-[#EDF1F5] dark:bg-[#1D1D2B] border border-slate-300 dark:border-[#2E2E40] text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:border-slate-400 dark:hover:border-[#42425A] inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
                    title="Permuter les deux versions"
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5" />
                  </button>

                  {/* Version Secondaire + bouton retirer */}
                  <div className="relative flex items-center shrink-0" ref={secondaryDropdownRef}>
                    <div
                      className={`flex items-center h-7 rounded-lg border transition-colors ${
                        isSecondaryDropdownOpen
                          ? 'bg-[#EDF1F5] dark:bg-[#222232] border-cyan-400'
                          : 'bg-[#EDF1F5] dark:bg-[#1D1D2B] border-cyan-500/40 hover:border-cyan-400/75'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setIsSecondaryDropdownOpen(v => !v)}
                        aria-haspopup="listbox"
                        aria-expanded={isSecondaryDropdownOpen}
                        className="flex items-center gap-1.5 h-full px-2.5 text-xs font-medium text-slate-800 dark:text-gray-200 cursor-pointer whitespace-nowrap"
                        title={`${currentSecondaryTranslation.name} — Changer la 2ème version`}
                      >
                        <LanguageFlagIcon language={currentSecondaryTranslation.language} className="w-3.5 h-2.5 shrink-0" />
                        <span className="font-mono font-bold tracking-wide text-cyan-700 dark:text-cyan-300 shrink-0">
                          {currentSecondaryTranslation.shortName}
                        </span>
                        <ChevronDown className={`w-3.5 h-3.5 text-cyan-700 dark:text-cyan-400 transition-transform duration-150 shrink-0 ${isSecondaryDropdownOpen ? 'rotate-180' : ''}`} />
                      </button>

                      <button
                        type="button"
                        onClick={handleToggleBilingual}
                        className="h-full px-1.5 text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-white/10 border-l border-slate-300 dark:border-[#2E2E40] rounded-r-lg inline-flex items-center transition-colors cursor-pointer shrink-0"
                        title="Retirer la 2ème version (repasser en 1 langue)"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {isSecondaryDropdownOpen && (
                      <TranslationDropdownMenu
                        accent="cyan"
                        title="2ème version (Traduction)"
                        placeholder="Filtrer (ex: KJV, RVR60, Segond)..."
                        selectedId={secondaryTranslation}
                        searchQuery={secondarySearchQuery}
                        onSearchChange={setSecondarySearchQuery}
                        langFilter={secondaryLangFilter}
                        onLangFilterChange={setSecondaryLangFilter}
                        translations={filteredSecondaryTranslations}
                        langOrder={['English', 'Français', 'Español']}
                        onSelect={handleSelectSecondaryTranslation}
                        onClose={() => setIsSecondaryDropdownOpen(false)}
                        alignClassName="right-0"
                      />
                    )}
                  </div>

                  <div className="w-px h-4 bg-slate-300 dark:bg-[#2E2E40] shrink-0" aria-hidden="true" />

                  {/* Sélecteur compact de mise en page bilingue (Empilé / 2 Colonnes) */}
                  <div
                    className="flex items-center gap-0.5 shrink-0"
                    role="group"
                    aria-label="Disposition bilingue"
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectBilingualFormat('stacked')}
                      aria-label="Affichage empilé"
                      aria-pressed={bilingualFormat === 'stacked'}
                      title="Empilé (Version 1 au-dessus, Version 2 en dessous)"
                      className={`h-7 w-7 rounded-lg border inline-flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                        bilingualFormat === 'stacked'
                          ? 'bg-indigo-600 border-indigo-500 text-white'
                          : 'bg-[#EDF1F5] dark:bg-[#1D1D2B] border-slate-300 dark:border-[#2E2E40] text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:border-indigo-500/50'
                      }`}
                    >
                      <Rows2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectBilingualFormat('columns')}
                      aria-label="Affichage en 2 colonnes"
                      aria-pressed={bilingualFormat === 'columns'}
                      title="2 Colonnes (Versions côte-à-côte)"
                      className={`h-7 w-7 rounded-lg border inline-flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                        bilingualFormat === 'columns'
                          ? 'bg-indigo-600 border-indigo-500 text-white'
                          : 'bg-[#EDF1F5] dark:bg-[#1D1D2B] border-slate-300 dark:border-[#2E2E40] text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:border-indigo-500/50'
                      }`}
                    >
                      <Columns className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>

          {activeLiveBibleRef && (
            <div className="flex items-center gap-1.5 shrink-0 max-w-full">
              <div className="flex items-center gap-1 bg-slate-50 dark:bg-[#1D1812] border border-amber-500/45 rounded-xl p-1 shadow-md max-w-full">
                <div className="flex items-center gap-1.5 px-2 text-xs font-semibold text-amber-700 dark:text-amber-200 min-w-0"
                  title={`Diffusion en direct : ${activeLiveBibleRef}`}
                >
                  <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse shrink-0" />
                  <span className="truncate max-w-[120px] sm:max-w-[190px]">
                    {activeLiveBibleRef}
                  </span>
                  {hasLiveMultiSlides && (
                    <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-amber-500/25 border border-amber-400/40 text-amber-700 dark:text-amber-200 shrink-0">
                      {liveSlideIndex + 1}/{liveTotalSlides}
                    </span>
                  )}
                </div>

                <div className="w-px h-4 bg-amber-500/25 shrink-0" />

                <button
                  type="button"
                  onClick={handleSmartPrev}
                  className="p-1.5 rounded-lg hover:bg-white/10 text-amber-700 dark:text-amber-200 flex items-center justify-center cursor-pointer transition-colors shrink-0"
                  title={hasLiveMultiSlides && liveSlideIndex > 0 ? 'Slide précédente (Flèche Gauche)' : 'Verset précédent (Flèche Gauche / Flèche Haut)'}
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleSmartNext}
                  className="p-1.5 rounded-lg bg-amber-600/85 hover:bg-amber-500 text-white flex items-center justify-center cursor-pointer transition-colors shrink-0"
                  title={hasLiveMultiSlides && liveSlideIndex < liveTotalSlides - 1 ? `Slide suivante (${liveSlideIndex + 2}/${liveTotalSlides}) · Espace / Flèche Droite` : 'Verset suivant (Flèche Droite / Espace)'}
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>

                {onStopLive && (
                  <button
                    type="button"
                    onClick={() => {
                      if (autoProject) {
                        setAutoProject(false);
                        try {
                          safeStorageSet('bible_auto_project_mode', 'false');
                        } catch {}
                      }
                      onStopLive();
                    }}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-600/85 hover:bg-red-600 text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    title="Arrêter la diffusion biblique"
                  >
                    <Square className="w-3 h-3 fill-current shrink-0" />
                    <span>Arrêter</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>


        {/* Indicateur de détection en temps réel */}
        {detectedRef && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-500/35 text-amber-800 dark:text-amber-200 animate-in fade-in duration-150">
            <span className="flex items-center gap-2 min-w-0">
              <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
              <span className="truncate">
                Passage détecté :{' '}
                <strong className="font-bold text-amber-950 dark:text-amber-100">
                  {detectedRef.book.name} {detectedRef.chapter}:{detectedRef.verseStart || 1}{detectedRef.verseEnd && detectedRef.verseEnd !== detectedRef.verseStart ? `-${detectedRef.verseEnd}` : ''}
                </strong>
                <span className="ml-1.5 text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-amber-800 dark:text-amber-300">
                  {currentTranslation.shortName}
                </span>
              </span>
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-[11px] text-amber-700/85 dark:text-amber-300/80 hidden sm:inline mr-1">
                <kbd className="px-1.5 py-0.5 rounded-md bg-white/70 dark:bg-black/35 border border-amber-500/40 font-mono text-[10px]">Entrée</kbd>
              </span>
              <button
                type="button"
                onClick={() => {
                  const { book, chapter, verseStart, verseEnd } = detectedRef;
                  setSelectedBook(book);
                  setSelectedChapter(chapter);
                  setSelectedVerseStart(verseStart || 1);
                  setSelectedVerseEnd(verseEnd || verseStart || 1);
                  setQuickSearchInput('');
                }}
                className="h-7 px-2.5 rounded-lg bg-white/80 dark:bg-[#1D1A15] hover:bg-amber-100 dark:hover:bg-amber-900/40 border border-amber-500/40 text-amber-900 dark:text-amber-200 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
              >
                <BookOpen className="w-3 h-3" />
                <span>Ouvrir</span>
              </button>
              <button
                type="button"
                onClick={() => handleExecuteQuickRef(true)}
                className="h-7 px-2.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition-colors shadow-xs"
              >
                <Zap className="w-3 h-3 fill-current" />
                <span>Projeter</span>
              </button>
            </div>
          </div>
        )}

        {/* Résultats de recherche par mots-clés */}
        {!detectedRef && keywordResults.length > 0 && (
          <div className="bg-slate-50 dark:bg-[#161620] border border-slate-300 dark:border-[#2B2B3B] rounded-xl p-2 max-h-60 overflow-y-auto space-y-1 custom-scrollbar shadow-xl">
            <div className="px-2 py-1 flex items-center justify-between gap-2 border-b border-slate-200 dark:border-[#242432] mb-1">
              <span className="text-[10px] uppercase font-bold tracking-wider text-slate-600 dark:text-gray-400">
                Résultats · {keywordResults.length}
              </span>
              <span className="text-[10px] font-mono font-semibold text-amber-700 dark:text-amber-400">
                {currentTranslation.shortName}
              </span>
            </div>
            {keywordResults.map((kr, idx) => (
              <div
                key={`${kr.book.id}-${kr.chapter}-${kr.verse}-${idx}`}
                className="flex items-center justify-between gap-2.5 p-2 rounded-lg border border-transparent hover:bg-white dark:hover:bg-[#1F1F2D] hover:border-slate-300/80 dark:hover:border-[#323246] text-xs group transition-colors"
              >
                <button
                  type="button"
                  onClick={() => handleSelectKeywordResult(kr, false)}
                  className="min-w-0 flex-1 text-left cursor-pointer space-y-0.5"
                  title="Ouvrir ce verset dans le lecteur"
                >
                  <span className="flex items-center gap-1.5">
                    <span className="font-bold text-amber-700 dark:text-amber-300">
                      {kr.referenceText}
                    </span>
                    <ArrowRight className="w-3 h-3 text-slate-400 opacity-0 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all" />
                  </span>
                  <p className="text-[11px] leading-snug text-slate-600 dark:text-gray-400 line-clamp-2 group-hover:text-slate-900 dark:group-hover:text-gray-200">
                    {highlightSearchTerm(kr.text, quickSearchInput)}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleSelectKeywordResult(kr, true);
                  }}
                  className="h-7 px-2.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-bold text-[11px] shrink-0 cursor-pointer inline-flex items-center gap-1 shadow-xs transition-colors"
                  title="Projeter immédiatement ce verset"
                >
                  <Zap className="w-3 h-3 fill-current" />
                  <span>Projeter</span>
                </button>
              </div>
            ))}
          </div>
        )}

        {/* État vide recherche mot-clé */}
        {!detectedRef && !isSearchingKeywords && quickSearchInput.trim().length >= 3 && keywordResults.length === 0 && (
          <div className="px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#161620] border border-slate-200 dark:border-[#262635] text-xs text-slate-600 dark:text-gray-400 flex items-center justify-between gap-2">
            <span>
              Aucun verset trouvé pour <strong className="text-slate-800 dark:text-gray-200">« {quickSearchInput.trim()} »</strong> en {currentTranslation.shortName}.
            </span>
            <button
              type="button"
              onClick={() => setQuickSearchInput('')}
              className="h-6 px-2 rounded-md border border-slate-300 dark:border-[#323246] bg-white dark:bg-[#1E1E2B] text-[11px] text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white cursor-pointer shrink-0 transition-colors"
            >
              Effacer
            </button>
          </div>
        )}
      </div>

      {/* Contrôle intuitif des slides multiples pour les versets longs (ex: Esther 8:9) */}
      {hasLiveMultiSlides && liveSlides && (
        <div className="bg-amber-50 dark:bg-amber-950/25 border border-amber-500/40 rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2 animate-in fade-in duration-150">
          <div className="flex items-center gap-2 flex-wrap min-w-0 flex-1">
            <span className="text-[11px] font-bold text-amber-700 dark:text-amber-300 uppercase tracking-wider shrink-0">
              Verset long · Slide {liveSlideIndex + 1}/{liveTotalSlides}
            </span>
            <div className="flex items-center gap-1.5 flex-wrap min-w-0">
              {liveSlides.map((sl, idx) => {
                const isActive = idx === liveSlideIndex;
                const rawPreview = cleanBibleVerseText(sl.lines[0] || '');
                const shortPreview = rawPreview.length > 36 ? `${rawPreview.slice(0, 36).trim()}…` : rawPreview;
                return (
                  <button
                    key={sl.id || idx}
                    type="button"
                    onClick={() => onSelectLiveSlide?.(idx)}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs border transition-all cursor-pointer max-w-[230px] ${
                      isActive
                        ? 'bg-amber-500 text-black border-amber-400 font-bold shadow-xs'
                        : 'bg-[#EDF1F5] dark:bg-[#171722] hover:bg-slate-200 dark:hover:bg-[#222232] text-slate-700 dark:text-gray-300 border-slate-300 dark:border-[#2D2D3F]'
                    }`}
                    title={rawPreview}
                  >
                    <span className={`font-mono font-extrabold text-[11px] shrink-0 ${isActive ? 'text-black' : 'text-amber-600 dark:text-amber-400'}`}>
                      {idx + 1}
                    </span>
                    <span className="truncate text-[11px] opacity-90 hidden sm:inline">
                      {shortPreview}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {liveSlideIndex < liveTotalSlides - 1 ? (
              <button
                type="button"
                onClick={() => onSelectLiveSlide?.(liveSlideIndex + 1)}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-bold text-xs transition-colors cursor-pointer shadow-sm whitespace-nowrap"
              >
                <span>Slide suivante ({liveSlideIndex + 2}/{liveTotalSlides})</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleNextVerse}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#EDF1F5] dark:bg-[#232334] hover:bg-slate-200 dark:hover:bg-[#2E2E42] border border-amber-500/35 text-amber-700 dark:text-amber-200 font-semibold text-xs transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>Verset suivant</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* 4. Navigateur Visuel : 3 Colonnes (Livres -> Chapitres -> Versets avec preview texte) */}
      <div className="flex flex-col gap-3 pt-1 border-t border-slate-200 dark:border-[#22222C]">
        <div className="grid grid-cols-[minmax(0,1fr)_4.5rem] md:flex md:flex-row gap-2.5 md:gap-3 md:h-[480px]">
          
          {/* Colonne 1 : Sélecteur de Livres */}
          <div className="w-full min-w-0 md:w-52 shrink-0 flex flex-col gap-1.5 h-48 md:h-full">
            <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-gray-400 px-0.5 shrink-0 py-0.5">
              <span className="font-semibold text-slate-700 dark:text-gray-300 flex items-center gap-1.5">
                <Book className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                <span>Livres ({BIBLE_BOOKS.length})</span>
              </span>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto rounded-xl border border-slate-300 dark:border-[#252533] bg-slate-50 dark:bg-[#14141B] divide-y divide-slate-200 dark:divide-[#20202C] custom-scrollbar shadow-inner">
              {BIBLE_BOOKS.map(bk => {
                  const isSelected = selectedBook.id === bk.id;
                  const lineColor = BOOK_CATEGORY_COLORS[bk.category] || '#F59E0B';
                  return (
                    <button
                      key={bk.id}
                      ref={isSelected ? selectedBookItemRef : undefined}
                      type="button"
                      onClick={() => handleSelectBook(bk)}
                      className={`relative flex items-center justify-between w-full pl-3.5 pr-2.5 py-2 text-left text-xs transition-colors cursor-pointer select-none group ${
                        isSelected
                          ? 'bg-[#EDF1F5] dark:bg-[#252538] text-slate-900 dark:text-white font-bold shadow-xs'
                          : 'bg-slate-50 dark:bg-[#151520] hover:bg-slate-200/70 dark:hover:bg-[#1E1E2C] text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                      title={`${bk.name} (${bk.category} - ${bk.chapters} chapitres)`}
                    >
                      <span
                        className="absolute left-0 top-0 bottom-0 w-[3px]"
                        style={{ backgroundColor: lineColor }}
                      />
                      <div className="flex items-center gap-2 min-w-0 pr-1">
                        <span className="truncate">{bk.name}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
          </div>

          {/* Colonne 2 : Chapitres (liste verticale défilable de numéros) */}
          <div className="w-full min-w-0 md:w-16 shrink-0 flex flex-col gap-1.5 h-48 md:h-full">
            <div className="flex items-center justify-center text-[11px] text-slate-600 dark:text-gray-400 px-0.5 shrink-0 py-0.5">
              <span className="font-semibold text-slate-700 dark:text-gray-300">Chap.</span>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto rounded-xl border border-slate-300 dark:border-[#252533] bg-slate-50 dark:bg-[#14141B] divide-y divide-slate-200 dark:divide-[#20202C] custom-scrollbar shadow-inner">
              {Array.from({ length: selectedBook.chapters }, (_, i) => i + 1).map(ch => {
                const isCurrent = selectedChapter === ch;
                return (
                  <button
                    key={ch}
                    id={`bible-chapter-btn-${ch}`}
                    type="button"
                    onClick={() => handleSelectChapter(ch)}
                    className={`w-full py-2 text-center text-xs font-mono font-bold transition-all cursor-pointer select-none ${
                      isCurrent
                        ? 'bg-[#EDF1F5] dark:bg-[#252538] text-slate-900 dark:text-white border-l-2 border-amber-500 font-extrabold shadow-xs'
                        : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#1C1C28]'
                    }`}
                    title={`Chapitre ${ch}`}
                  >
                    {ch}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Colonne 3 : Versets avec preview du texte (prend le plus de place) */}
          <div className="col-span-2 w-full md:flex-1 min-w-0 flex flex-col gap-1.5 h-80 md:h-full">
            <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-gray-400 px-1 shrink-0 py-0.5">
              <span className="font-semibold text-slate-700 dark:text-gray-300 flex items-center gap-1.5 truncate">
                <BookOpen className="w-3.5 h-3.5 text-pink-500 shrink-0" />
                <span className="truncate">{selectedBook.name} {selectedChapter} — {chapterVerses.length} versets</span>
              </span>
              <span className="text-[10px] font-mono text-slate-600 dark:text-gray-400 bg-black/40 px-1.5 py-0.2 rounded border border-slate-200 dark:border-white/10 shrink-0">
                {isBilingual && currentSecondaryPassage
                  ? `${currentTranslation.shortName} • ${currentSecondaryTranslation.shortName}`
                  : currentTranslation.shortName}
              </span>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto rounded-xl border border-slate-300 dark:border-[#252533] bg-slate-50 dark:bg-[#14141B] divide-y divide-slate-200 dark:divide-[#1E1E2A] custom-scrollbar shadow-inner">
              {isLoadingChapter ? (
                <div className="py-16 text-center text-xs text-gray-500 font-mono animate-pulse flex flex-col items-center gap-2">
                  <div className="w-5 h-5 border-2 border-pink-500 border-t-transparent rounded-full animate-spin" />
                  <span>Chargement des versets...</span>
                </div>
              ) : chapterVerses.length === 0 ? (
                <div className="py-16 text-center text-xs text-gray-500">
                  Versets non disponibles pour ce chapitre.
                </div>
              ) : (
                chapterVerses.map(v => {
                  const inRange = selectedVerseStart !== null && v.verseNumber >= selectedVerseStart && v.verseNumber <= (selectedVerseEnd || selectedVerseStart);
                  const isBoundary = selectedVerseStart !== null && (v.verseNumber === selectedVerseStart || v.verseNumber === (selectedVerseEnd || selectedVerseStart));
                  const secVerse = isBilingual && secondaryChapterVerses.length > 0 
                    ? secondaryChapterVerses.find(sv => sv.verseNumber === v.verseNumber) 
                    : null;

                  return (
                    <div
                      key={v.verseNumber}
                      id={`bible-verse-btn-${v.verseNumber}`}
                      onClick={(e) => handleSelectVerse(v.verseNumber, e.shiftKey)}
                      className={`relative flex items-start gap-3 px-3.5 py-2.5 text-left transition-colors cursor-pointer select-none group ${
                        isBoundary || inRange
                          ? 'bg-[#EDF1F5] dark:bg-[#282938] text-slate-900 dark:text-white border-l-2 border-pink-500 shadow-xs'
                          : 'hover:bg-slate-200/70 dark:hover:bg-[#1A1A24] text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                      title={autoProject ? `Verset ${v.verseNumber} (projette directement)` : `Verset ${v.verseNumber} (Shift+clic pour plage)`}
                    >
                      <span className="font-mono font-bold text-xs sm:text-sm text-pink-500 min-w-[28px] shrink-0 pt-0.5 text-right select-none">
                        {v.verseNumber}
                      </span>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs sm:text-[13px] leading-relaxed select-text text-slate-800 dark:text-gray-200">
                          {v.text}
                        </p>
                        {secVerse && (
                          <p className="text-[11px] text-cyan-700 dark:text-cyan-300/90 italic mt-1 leading-snug pl-2 border-l border-cyan-500/30">
                            <span className="text-[9px] font-mono font-bold uppercase text-cyan-700 dark:text-cyan-400 mr-1.5">{currentSecondaryTranslation.shortName}:</span>
                            {secVerse.text}
                          </p>
                        )}
                        {isCurrentlyLive && inRange && hasLiveMultiSlides && liveSlides && (
                          <div
                            className="mt-2 flex flex-wrap items-center gap-1.5"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {liveSlides.map((sl, sIdx) => {
                              const isSlideActive = sIdx === liveSlideIndex;
                              return (
                                <button
                                  key={sl.id || sIdx}
                                  type="button"
                                  onClick={() => onSelectLiveSlide?.(sIdx)}
                                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition-colors cursor-pointer ${
                                    isSlideActive
                                      ? 'bg-amber-500 text-black border-amber-400'
                                      : 'bg-[#EDF1F5] dark:bg-[#1D1D2B] hover:bg-slate-200 dark:hover:bg-[#28283B] text-amber-700 dark:text-amber-200 border-amber-500/35'
                                  }`}
                                >
                                  Slide {sIdx + 1}/{liveTotalSlides}
                                </button>
                              );
                            })}
                            {liveSlideIndex < liveTotalSlides - 1 && (
                              <button
                                type="button"
                                onClick={() => onSelectLiveSlide?.(liveSlideIndex + 1)}
                                className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-600 hover:bg-amber-500 text-white transition-colors cursor-pointer"
                              >
                                <span>Suite</span>
                                <ChevronRight className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

      </div>
    </div>
  );
});
