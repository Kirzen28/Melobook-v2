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

export interface AppSelectOption {
  value: string;
  label: string;
  selectedLabel?: string;
  disabled?: boolean;
  searchText?: string;
}

export interface AppSelectGroup {
  label: string;
  options: AppSelectOption[];
}

export interface AppSelectProps {
  value: string;
  onChange: (value: string) => void;
  options?: AppSelectOption[];
  groups?: AppSelectGroup[];
  placeholder?: string;
  id?: string;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  title?: string;
  disabled?: boolean;
  size?: 'xs' | 'sm' | 'md';
  searchable?: boolean;
  searchPlaceholder?: string;
  emptySearchText?: string;
  className?: string;
  triggerClassName?: string;
  labelClassName?: string;
  leftIcon?: React.ReactNode;
  menuMinWidth?: number;
  menuAlign?: 'left' | 'right';
}

interface MenuCoords {
  left: number;
  width: number;
  top?: number;
  bottom?: number;
  maxHeight: number;
  placement: 'bottom' | 'top';
}

const SIZE_TRIGGER_CLASSES: Record<NonNullable<AppSelectProps['size']>, string> = {
  xs: 'px-2 py-1 text-xs rounded-md',
  sm: 'px-2.5 py-1.5 text-xs rounded-md',
  md: 'px-3 py-2 text-xs rounded-lg'
};

export const AppSelect: React.FC<AppSelectProps> = ({
  value,
  onChange,
  options = [],
  groups = [],
  placeholder = '— Choisir —',
  id,
  ariaLabel,
  ariaLabelledBy,
  title,
  disabled = false,
  size = 'sm',
  searchable,
  searchPlaceholder = 'Rechercher...',
  emptySearchText = 'Aucun résultat',
  className = 'w-full',
  triggerClassName,
  labelClassName,
  leftIcon,
  menuMinWidth = 200,
  menuAlign = 'left'
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [highlightedIdx, setHighlightedIdx] = useState<number>(-1);
  const [coords, setCoords] = useState<MenuCoords | null>(null);

  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const optionRefs = useRef<Map<number, HTMLButtonElement>>(new Map());
  const listboxId = useId();

  const allOptions = useMemo(() => {
    const flat: AppSelectOption[] = [...options];
    for (const g of groups) {
      flat.push(...g.options);
    }
    return flat;
  }, [options, groups]);

  const selectedOption = useMemo(
    () => allOptions.find(opt => opt.value === value),
    [allOptions, value]
  );

  const shouldShowSearch = searchable ?? allOptions.length >= 8;
  const normalizedQuery = searchQuery.trim().toLowerCase();

  const matchesQuery = useCallback(
    (opt: AppSelectOption) => {
      if (!normalizedQuery) return true;
      const hay = `${opt.label} ${opt.searchText || ''}`.toLowerCase();
      return hay.includes(normalizedQuery);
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
        .map(g => ({
          label: g.label,
          options: g.options.filter(matchesQuery)
        }))
        .filter(g => g.options.length > 0),
    [groups, matchesQuery]
  );

  const visibleFlatOptions = useMemo(() => {
    const flat: AppSelectOption[] = [...filteredTopOptions];
    for (const g of filteredGroups) {
      flat.push(...g.options);
    }
    return flat;
  }, [filteredTopOptions, filteredGroups]);

  const computePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 8;

    const width = Math.min(Math.max(rect.width, menuMinWidth, 260), vw - margin * 2);
    let left = menuAlign === 'right' ? rect.right - width : rect.left;
    left = Math.max(margin, Math.min(left, vw - width - margin));

    const spaceBelow = vh - rect.bottom - margin - 6;
    const spaceAbove = rect.top - margin - 6;
    const openAbove = spaceBelow < 220 && spaceAbove > spaceBelow;

    if (openAbove) {
      setCoords({
        left,
        width,
        bottom: vh - rect.top + 6,
        maxHeight: Math.min(340, Math.max(150, spaceAbove)),
        placement: 'top'
      });
    } else {
      setCoords({
        left,
        width,
        top: rect.bottom + 6,
        maxHeight: Math.min(340, Math.max(150, spaceBelow)),
        placement: 'bottom'
      });
    }
  }, [menuAlign, menuMinWidth]);

  useLayoutEffect(() => {
    if (!isOpen) return;
    computePosition();
  }, [isOpen, computePosition, visibleFlatOptions.length]);

  useEffect(() => {
    if (!isOpen) {
      setSearchQuery('');
      setHighlightedIdx(-1);
      return;
    }

    const selectedVisibleIdx = visibleFlatOptions.findIndex(
      opt => opt.value === value && !opt.disabled
    );
    setHighlightedIdx(selectedVisibleIdx);

    if (shouldShowSearch) {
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

  useEffect(() => {
    if (!isOpen || highlightedIdx < 0) return;
    optionRefs.current.get(highlightedIdx)?.scrollIntoView({ block: 'nearest' });
  }, [highlightedIdx, isOpen]);

  const moveHighlight = (dir: 1 | -1) => {
    if (visibleFlatOptions.length === 0) return;
    let next = highlightedIdx;
    for (let step = 0; step < visibleFlatOptions.length; step++) {
      next = (next + dir + visibleFlatOptions.length) % visibleFlatOptions.length;
      if (!visibleFlatOptions[next]?.disabled) {
        setHighlightedIdx(next);
        return;
      }
    }
  };

  const selectOption = (opt: AppSelectOption) => {
    if (opt.disabled) return;
    onChange(opt.value);
    setIsOpen(false);
    setSearchQuery('');
    triggerRef.current?.focus();
  };

  const handleMenuKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      moveHighlight(1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      moveHighlight(-1);
    } else if (e.key === 'Home') {
      e.preventDefault();
      const first = visibleFlatOptions.findIndex(o => !o.disabled);
      if (first >= 0) setHighlightedIdx(first);
    } else if (e.key === 'End') {
      e.preventDefault();
      for (let i = visibleFlatOptions.length - 1; i >= 0; i--) {
        if (!visibleFlatOptions[i].disabled) {
          setHighlightedIdx(i);
          break;
        }
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (highlightedIdx >= 0 && visibleFlatOptions[highlightedIdx]) {
        selectOption(visibleFlatOptions[highlightedIdx]);
      } else if (visibleFlatOptions.length === 1 && !visibleFlatOptions[0].disabled) {
        selectOption(visibleFlatOptions[0]);
      }
    }
  };

  const defaultTriggerCls = `w-full flex items-center justify-between gap-2 border font-medium text-left transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-default focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 ${
    SIZE_TRIGGER_CLASSES[size]
  } ${
    isOpen
      ? 'bg-[#EDF1F5] dark:bg-[#1C1C1E] border-blue-500 text-slate-900 dark:text-white'
      : 'bg-[#EDF1F5] dark:bg-[#1C1C1E] border-slate-300 dark:border-[#333] hover:border-slate-400 dark:hover:border-[#444] text-slate-900 dark:text-white'
  }`;

  const resolvedTriggerCls = triggerClassName
    ? `${triggerClassName} flex items-center justify-between gap-1.5 text-left transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-default focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 ${
        isOpen ? '!border-blue-500' : ''
      }`
    : defaultTriggerCls;

  const displayLabel = selectedOption
    ? (selectedOption.selectedLabel ?? selectedOption.label)
    : placeholder;
  const isPlaceholder = !selectedOption;

  let runningIndex = -1;
  optionRefs.current.clear();

  const renderOptionButton = (opt: AppSelectOption) => {
    runningIndex += 1;
    const idx = runningIndex;
    const isSelected = opt.value === value;
    const isHighlighted = idx === highlightedIdx;

    return (
      <button
        key={`${opt.value}-${idx}`}
        ref={(el) => {
          if (el) optionRefs.current.set(idx, el);
        }}
        type="button"
        role="option"
        aria-selected={isSelected}
        disabled={opt.disabled}
        onMouseEnter={() => {
          if (!opt.disabled) setHighlightedIdx(idx);
        }}
        onClick={() => selectOption(opt)}
        className={`w-full flex items-center justify-between gap-2 px-2.5 py-2.5 sm:py-1.5 rounded-xl sm:rounded-lg border text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 ${
          opt.disabled
            ? 'opacity-45 cursor-not-allowed bg-slate-50 dark:bg-[#101012] border-slate-200 dark:border-[#222228] text-slate-400 dark:text-gray-500'
            : isSelected
              ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-400/70 dark:border-blue-500/60 text-blue-800 dark:text-blue-200 font-semibold shadow-xs cursor-pointer'
              : isHighlighted
                ? 'bg-slate-200/80 dark:bg-[#22222C] border-slate-300 dark:border-[#343442] text-slate-900 dark:text-white font-medium cursor-pointer'
                : 'bg-white dark:bg-[#101014] border-slate-200/80 dark:border-[#262630] hover:bg-slate-100 dark:hover:bg-[#22222C] hover:border-slate-300 dark:hover:border-[#343442] text-slate-700 dark:text-gray-200 cursor-pointer'
        }`}
      >
        <span className="truncate">{opt.label}</span>
        <span
          className={`w-4 h-4 rounded-full shrink-0 flex items-center justify-center border transition-colors ${
            isSelected
              ? 'bg-blue-600 border-blue-500 text-white'
              : 'border-slate-300 dark:border-[#444] bg-[#EDF1F5] dark:bg-[#1C1C1E]'
          }`}
        >
          {isSelected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
        </span>
      </button>
    );
  };

  return (
    <div className={`relative min-w-0 ${className}`}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        title={title}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={isOpen ? listboxId : undefined}
        onClick={() => {
          if (disabled) return;
          setIsOpen(v => !v);
        }}
        onKeyDown={(e) => {
          if (disabled) return;
          if (!isOpen && (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            setIsOpen(true);
            return;
          }
          if (isOpen) {
            handleMenuKeyDown(e);
          }
        }}
        className={resolvedTriggerCls}
      >
        <span className="flex items-center gap-1.5 min-w-0 flex-1">
          {leftIcon && <span className="shrink-0 flex items-center">{leftIcon}</span>}
          <span
            className={`truncate ${labelClassName || ''} ${
              isPlaceholder ? 'text-slate-500 dark:text-gray-400 font-normal' : ''
            }`}
          >
            {displayLabel}
          </span>
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-gray-400 transition-transform duration-150 ${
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
            id={listboxId}
            role="listbox"
            data-app-select-portal="true"
            aria-label={ariaLabel || title || 'Options'}
            onKeyDown={handleMenuKeyDown}
            style={{
              position: 'fixed',
              left: coords.left,
              width: coords.width,
              top: coords.top,
              bottom: coords.bottom,
              maxHeight: coords.maxHeight
            }}
            className={`z-[9999] flex flex-col bg-slate-50 dark:bg-[#141416] border border-slate-300 dark:border-[#2A2A2D] rounded-lg shadow-2xl p-1.5 text-xs animate-in fade-in zoom-in-95 duration-100 ${
              coords.placement === 'top' ? 'origin-bottom' : 'origin-top'
            }`}
          >
            {shouldShowSearch && (
              <div className="relative mb-1.5 shrink-0">
                <Search className="w-3.5 h-3.5 text-slate-400 dark:text-gray-500 pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setHighlightedIdx(0);
                  }}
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

            <div className="overflow-y-auto flex-1 min-h-0 space-y-1 pr-0.5">
              {visibleFlatOptions.length === 0 ? (
                <div className="py-4 px-2 text-center text-slate-500 dark:text-gray-400 text-xs">
                  {emptySearchText}
                </div>
              ) : (
                <>
                  {filteredTopOptions.map(renderOptionButton)}
                  {filteredGroups.map((group) => (
                    <div key={group.label} className="pt-1.5 first:pt-0">
                      <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-gray-400 select-none">
                        {group.label}
                      </div>
                      <div className="space-y-0.5">
                        {group.options.map(renderOptionButton)}
                      </div>
                    </div>
                  ))}
                </>
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
