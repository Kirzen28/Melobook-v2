import React from 'react';
import { ShieldCheck } from 'lucide-react';

interface SuperAdminEditBadgeButtonProps {
  isSuperAdmin: boolean;
  onClick: () => void;
  label?: string;
  title?: string;
  className?: string;
}

export const SuperAdminEditBadgeButton: React.FC<SuperAdminEditBadgeButtonProps> = ({
  isSuperAdmin,
  onClick,
  label = 'Admin Suprême · Gérer',
  title = 'Édition globale réservée à l’Admin Suprême',
  className = ''
}) => {
  if (!isSuperAdmin) return null;

  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-label={title}
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-500/12 hover:bg-amber-500/20 active:scale-[0.98] border border-amber-500/40 hover:border-amber-500/60 text-[11px] font-semibold text-amber-800 dark:text-amber-300 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/50 ${className}`}
    >
      <ShieldCheck className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
      <span>{label}</span>
    </button>
  );
};
