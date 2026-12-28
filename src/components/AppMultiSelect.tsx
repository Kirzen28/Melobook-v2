import React, {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState
} from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import { canAutoFocusSearch } from '../utils/autoFocusUtils';

export interface AppMultiSelectOption {
  value: string;
  label: string;
  count?: number;
  dotClass?: string;
  accent?: 'blue' | 'purple' | 'cyan';
  searchText?: string;
  trailingAction?: {
    ariaLabel: string;
    title?: string;
    icon: React.ReactNode;
    onClick: () => void;
  };
}

export interface AppMultiSelectGroup {
  label: string;
  options: AppMultiSelectOption[];
}

export interface AppMultiSelectProps {
  selectedValues: string[];
  onToggleValue: (value: string) => void;
  onClearAll: () => void;
  options?: AppMultiSelectOption[];
  groups?: AppMultiSelectGroup[];
  allLabel: string;
  allCount?: number;
  multipleLabel: string;
  triggerLabel?: React.ReactNode;
  ariaLabel: string;
  menuLabel: string;
  emptyText?: string;
  searchable?: boolean;
  searchPlaceholder?: string;
  className?: string;
  menuMinWidth?: number;
  menuAlign?: 'left' | 'right';
  footer?: (close: () => void) => React.ReactNode;
}

interface MenuCoords {
  left: number;
  width: number;
  top?: number;
  bottom?: number;
  maxHeight: number;
  placement: 'bottom' | 'top';
}

const ACCENT_ACTIVE_CLASSES = {
  blue: {
    btn: 'bg-blue-50 dark:bg-blue-950/50 border-blue-400/70 dark:border-blue-500/60 text-blue-800 dark:text-blue-200 font-semibold shadow-xs',
    check: 'bg-blue-600 border-blue-500 text-white'
  },
  purple: {
    btn: 'bg-purple-50 dark:bg-purple-950/50 border-purple-400/70 dark:border-purple-500/60 text-purple-800 dark:text-purple-200 font-semibold shadow-xs',
    check: 'bg-purple-600 border-purple-500 text-white'
  },
  cyan: {
    btn: 'bg-cyan-50 dark:bg-cyan-950/50 border-cyan-400/70 dark:border-cyan-500/60 text-cyan-800 dark:text-cyan-200 font-semibold shadow-xs',
    check: 'bg-cyan-600 border-cyan-500 text-white'
  }
} as const;

export const AppMultiSelect: React.FC<AppMultiSelectProps> = ({
  selectedValues,
  onToggleValue,
  onClearAll,
  options = [],
  groups = [],
  allLabel,
  allCount,
  multipleLabel,
  triggerLabel,
  ariaLabel,
  menuLabel,
  emptyText = 'Aucune option disponible',
  searchable,
  searchPlaceholder = 'Rechercher...',
  className = 'w-full',
  menuMinWidth = 264,
  menuAlign = 'left',
  footer
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [coords, setCoords] = useState<MenuCoords | null>(null);

  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const menuId = useId();

  const allOptions = useMemo(() => {
    const flat: AppMultiSelectOption[] = [...options];
    for (const g of groups) flat.push(...g.options);
    return flat;
  }, [options, groups]);

  const shouldShowSearch = searchable ?? allOptions.length >= 8;
  const normalizedQuery = searchQuery.trim().toLowerCase();

  const matchesQuery = useCallback(
    (opt: AppMultiSelectOption) => {
      if (!normalizedQuery) return true;
      return `${opt.label} ${opt.searchText || ''}`.toLowerCase().includes(normalizedQuery);
    },
    [normalizedQuery]
  );

  const filteredTopOptions = useMemo(
    () => options.filter(matchesQuery),
    [options, matchesQuery]
  );

  const filteredGroups = useMemo(
    () =>
      groups
        .map(g => ({ label: g.label, options: g.options.filter(matchesQuery) }))
        .filter(g => g.options.length > 0),
    [groups, matchesQuery]
  );

  const visibleCount =
    filteredTopOptions.length + filteredGroups.reduce((sum, g) => sum + g.options.length, 0);

  const computePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 8;

    const width = Math.min(Math.max(rect.width, menuMinWidth), vw - margin * 2);
    let left = menuAlign === 'right' ? rect.right - width : rect.left;
    left = Math.max(margin, Math.min(left, vw - width - margin));

    const spaceBelow = vh - rect.bottom - margin - 6;
    const spaceAbove = rect.top - margin - 6;
    const openAbove = spaceBelow < 240 && spaceAbove > spaceBelow;

    if (openAbove) {
      setCoords({
        left,
        width,
        bottom: vh - rect.top + 6,
        maxHeight: Math.min(360, Math.max(160, spaceAbove)),
        placement: 'top'
      });
    } else {
      setCoords({
        left,
        width,
        top: rect.bottom + 6,
        maxHeight: Math.min(360, Math.max(160, spaceBelow)),
        placement: 'bottom'
      });
    }
  }, [menuAlign, menuMinWidth]);

  useLayoutEffect(() => {
    if (!isOpen) return;
    computePosition();
  }, [isOpen, computePosition, visibleCount]);

  useEffect(() => {
    if (!isOpen) {
      setSearchQuery('');
      return;
    }
    if (shouldShowSearch && canAutoFocusSearch()) {
      const raf = requestAnimationFrame(() => {
        searchInputRef.current?.focus({ preventScroll: true });
      });
      return () => cancelAnimationFrame(raf);
    }
  }, [isOpen, shouldShowSearch]);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target)) return;
      if (menuRef.current?.contains(target)) return;
      setIsOpen(false);
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };
    let rafId = 0;
    const handleReposition = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(computePosition);
    };
    document.addEventListener('mousedown', handleOutside, true);
    window.addEventListener('keydown', handleKey, true);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    return () => {
      cancelAnimationFrame(rafId);
      document.removeEventListener('mousedown', handleOutside, true);
      window.removeEventListener('keydown', handleKey, true);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [isOpen, computePosition]);

  const closeMenu = useCallback(() => setIsOpen(false), []);

  const isSelected = (val: string) =>
    selectedValues.some(s => s.toLowerCase() === val.toLowerCase());

  const renderOption = (opt: AppMultiSelectOption) => {
    const active = isSelected(opt.value);
    const accentStyle = ACCENT_ACTIVE_CLASSES[opt.accent || 'blue'];
    return (
      <div key={opt.value} className="flex items-center gap-1">
        <button
          type="button"
          role="menuitemcheckbox"
          aria-checked={active}
          onClick={() => onToggleValue(opt.value)}
          className={`flex-1 min-w-0 px-2.5 py-2 sm:py-1.5 rounded-xl sm:rounded-lg border text-left text-xs flex items-center justify-between gap-2 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 ${
            active
              ? accentStyle.btn
              : 'bg-white dark:bg-[#101014] border-slate-200/80 dark:border-[#262630] hover:bg-slate-100 dark:hover:bg-[#22222C] hover:border-slate-300 dark:hover:border-[#343442] text-slate-700 dark:text-gray-200'
          }`}
        >
          <span className="min-w-0 flex items-center gap-2 truncate">
            <span
              className={`w-4 h-4 rounded-full shrink-0 flex items-center justify-center border transition-colors ${
                active
                  ? accentStyle.check
                  : 'border-slate-300 dark:border-[#444] bg-[#EDF1F5] dark:bg-[#1C1C1E]'
              }`}
            >
              {active && <Check className="w-2.5 h-2.5 stroke-[3]" />}
            </span>
            {opt.dotClass && <span className={`w-2 h-2 rounded-full shrink-0 ${opt.dotClass}`} />}
            <span className="truncate">{opt.label}</span>
          </span>
          {opt.count !== undefined && (
            <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-gray-400 shrink-0">
              {opt.count}
            </span>
          )}
        </button>

        {opt.trailingAction && (
          <button
            type="button"
            onClick={() => {
              opt.trailingAction?.onClick();
              closeMenu();
            }}
            aria-label={opt.trailingAction.ariaLabel}
            title={opt.trailingAction.title}
            className="w-8 h-8 rounded-lg bg-white dark:bg-[#101014] border border-slate-200/80 dark:border-[#262630] hover:bg-slate-100 dark:hover:bg-[#22222C] hover:border-slate-300 dark:hover:border-[#3A3A48] text-slate-500 dark:text-gray-400 hover:text-blue-600 dark:hover:text-blue-400 flex items-center justify-center shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60"
          >
            {opt.trailingAction.icon}
          </button>
        )}
      </div>
    );
  };

  const defaultTriggerLabel =
    selectedValues.length === 0 ? (
      <span className="truncate">{allLabel}</span>
    ) : selectedValues.length === 1 ? (
      <span className="truncate">
        {allOptions.find(o => o.value.toLowerCase() === selectedValues[0].toLowerCase())?.label ||
          selectedValues[0]}
      </span>
    ) : (
      <>
        <span className="truncate">{multipleLabel}</span>
        <span className="text-[11px] font-mono tabular-nums text-blue-600 dark:text-blue-400 shrink-0">
          ({selectedValues.length})
        </span>
      </>
    );

  return (
    <div className={`relative min-w-0 ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setIsOpen(v => !v)}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-controls={isOpen ? menuId : undefined}
        aria-label={ariaLabel}
        className={`w-full bg-[#EDF1F5] dark:bg-[#1C1C1E] border rounded-lg px-3 py-2 text-xs font-medium flex items-center justify-between gap-2 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 whitespace-nowrap ${
          isOpen || selectedValues.length > 0
            ? 'border-blue-500 text-slate-900 dark:text-white'
            : 'border-slate-300 dark:border-[#333] text-slate-800 dark:text-gray-200 hover:border-slate-400 dark:hover:border-[#444]'
        }`}
      >
        <span className="min-w-0 flex items-center gap-1.5 truncate">
          {triggerLabel ?? defaultTriggerLabel}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 text-slate-500 dark:text-gray-400 transition-transform duration-150 ${
            isOpen ? 'rotate-180 text-blue-600 dark:text-blue-400' : ''
          }`}
        />
      </button>

      {isOpen &&
        coords &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            id={menuId}
            role="menu"
            data-app-select-portal="true"
            aria-label={menuLabel}
            style={{
              position: 'fixed',
              left: coords.left,
              width: coords.width,
              top: coords.top,
              bottom: coords.bottom,
              maxHeight: coords.maxHeight
            }}
            className={`z-[9999] flex flex-col bg-slate-50 dark:bg-[#141416] border border-slate-300 dark:border-[#2A2A2D] rounded-xl shadow-2xl p-1.5 text-xs animate-in fade-in zoom-in-95 duration-100 ${
              coords.placement === 'top' ? 'origin-bottom' : 'origin-top'
            }`}
          >
            <div className="pb-1.5 mb-1.5 border-b border-slate-200 dark:border-[#26262E] space-y-1.5 shrink-0">
              <button
                type="button"
                role="menuitemcheckbox"
                aria-checked={selectedValues.length === 0}
                onClick={() => {
                  onClearAll();
                  closeMenu();
                }}
                className={`w-full px-2.5 py-2 sm:py-1.5 rounded-xl sm:rounded-lg border text-left text-xs flex items-center justify-between gap-2 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 ${
                  selectedValues.length === 0
                    ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-400/70 dark:border-blue-500/60 text-blue-800 dark:text-blue-200 font-semibold shadow-xs'
                    : 'bg-white dark:bg-[#101014] border-slate-200/80 dark:border-[#262630] hover:bg-slate-100 dark:hover:bg-[#22222C] hover:border-slate-300 dark:hover:border-[#343442] text-slate-700 dark:text-gray-200'
                }`}
              >
                <span className="truncate flex items-center gap-2">
                  <span
                    className={`w-4 h-4 rounded-full shrink-0 flex items-center justify-center border transition-colors ${
                      selectedValues.length === 0
                        ? 'bg-blue-600 border-blue-500 text-white'
                        : 'border-slate-300 dark:border-[#444] bg-[#EDF1F5] dark:bg-[#1C1C1E]'
                    }`}
                  >
                    {selectedValues.length === 0 && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                  </span>
                  <span className="truncate">{allLabel}</span>
                </span>
                {allCount !== undefined && (
                  <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-gray-400 shrink-0">
                    {allCount}
                  </span>
                )}
              </button>

              {shouldShowSearch && (
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 dark:text-gray-500 pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={searchPlaceholder}
                    className="w-full bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-md pl-7 pr-7 py-1.5 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-500 focus:outline-none focus:border-blue-500"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        searchInputRef.current?.focus();
                      }}
                      aria-label="Effacer la recherche"
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-md bg-white dark:bg-[#141418] border border-slate-300 dark:border-[#2E2E38] text-slate-500 hover:text-slate-900 dark:hover:text-white flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="overflow-y-auto flex-1 min-h-0 space-y-1 pr-0.5">
              {visibleCount === 0 ? (
                <div className="py-4 px-2 text-center text-[11px] text-slate-500 dark:text-gray-400">
                  {emptyText}
                </div>
              ) : (
                <>
                  {filteredTopOptions.map(renderOption)}
                  {filteredGroups.map(group => (
                    <div key={group.label} className="pt-1.5 first:pt-0 space-y-1">
                      <div className="px-2.5 pt-0.5 text-[11px] font-semibold text-slate-500 dark:text-gray-400 select-none">
                        {group.label}
                      </div>
                      <div className="space-y-1">{group.options.map(renderOption)}</div>
                    </div>
                  ))}
                </>
              )}
            </div>

            {footer && (
              <div className="pt-1.5 mt-1.5 border-t border-slate-200 dark:border-[#26262E] shrink-0">
                {footer(closeMenu)}
              </div>
            )}
          </div>,
          document.body
        )}
    </div>
  );
};
