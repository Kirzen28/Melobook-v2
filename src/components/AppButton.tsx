import React from 'react';
import { Loader2 } from 'lucide-react';

export type AppButtonVariant = 'primary' | 'secondary' | 'subtle' | 'ghost' | 'danger' | 'warning';
export type AppButtonSize = 'xs' | 'sm' | 'md' | 'icon';

export interface AppButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: AppButtonVariant;
  size?: AppButtonSize;
  loading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

const VARIANT_CLASSES: Record<AppButtonVariant, string> = {
  primary:
    'app-accent-btn font-bold border border-transparent shadow-sm',
  secondary:
    'bg-slate-100 hover:bg-slate-200 dark:bg-[#1F1F26] dark:hover:bg-[#2A2A34] text-slate-800 dark:text-gray-200 border border-slate-200 dark:border-[#2F2F38] font-semibold',
  subtle:
    'bg-white hover:bg-slate-50 dark:bg-[#141417] dark:hover:bg-[#1F1F23] text-slate-700 dark:text-gray-200 border border-slate-200 dark:border-[#27272A] font-medium',
  ghost:
    'bg-transparent hover:bg-slate-100 dark:hover:bg-[#1F1F23] text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white border border-transparent font-medium',
  danger:
    'bg-rose-600 hover:bg-rose-500 text-white border border-transparent font-bold shadow-sm',
  warning:
    'bg-amber-600 hover:bg-amber-500 text-white border border-transparent font-bold shadow-sm',
};

const SIZE_CLASSES: Record<AppButtonSize, string> = {
  xs: 'min-h-[28px] px-2.5 py-1 text-[11px] rounded-md gap-1.5',
  sm: 'min-h-[34px] px-3 py-1.5 text-xs rounded-lg gap-1.5',
  md: 'min-h-[38px] px-4 py-2 text-xs sm:text-sm rounded-lg gap-2',
  icon: 'w-8 h-8 rounded-lg justify-center p-0',
};

/**
 * Shared styled button primitive tied to --app-accent branding tokens.
 * Matches AppSelect / AppMultiSelect sizing and focus styling.
 */
export const AppButton = React.forwardRef<HTMLButtonElement, AppButtonProps>(
  (
    {
      variant = 'secondary',
      size = 'sm',
      loading = false,
      leftIcon,
      rightIcon,
      disabled,
      type = 'button',
      className = '',
      children,
      ...rest
    },
    ref
  ) => {
    const isDisabled = disabled || loading;
    return (
      <button
        ref={ref}
        type={type}
        disabled={isDisabled}
        className={`inline-flex items-center justify-center whitespace-nowrap transition-all active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--app-accent)]/60 ${SIZE_CLASSES[size]} ${VARIANT_CLASSES[variant]} ${className}`}
        {...rest}
      >
        {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" /> : leftIcon}
        {children}
        {!loading && rightIcon}
      </button>
    );
  }
);

AppButton.displayName = 'AppButton';
