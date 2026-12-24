import React from 'react';
import { Check, Monitor, Music, Shield } from 'lucide-react';
import { AccessPermission } from '../types';
import { ACCESS_DEFINITIONS, JOINABLE_ACCESSES } from '../utils/accessUtils';

export function evaluatePasswordStrength(password: string) {
  const checks = {
    minLength: password.length >= 8,
    hasUpper: /[A-Z]/.test(password),
    hasLower: /[a-z]/.test(password),
    hasNumber: /[0-9]/.test(password),
    hasSpecial: /[^A-Za-z0-9]/.test(password)
  };
  const corePassedCount = [
    checks.minLength,
    checks.hasUpper,
    checks.hasLower,
    checks.hasNumber
  ].filter(Boolean).length;
  const isStrongEnough = corePassedCount === 4;

  let strength = {
    level: 0,
    label: '',
    color: 'bg-[#EDF1F5] dark:bg-[#262630]',
    textColor: 'text-slate-600 dark:text-gray-400',
    feedback: ''
  };
  if (password) {
    if (password.length < 6 || corePassedCount <= 1) {
      strength = {
        level: 1,
        label: 'Faible',
        color: 'bg-rose-500',
        textColor: 'text-rose-600 dark:text-rose-400',
        feedback: 'Mot de passe trop faible : utilisez au moins 8 caractères, une majuscule, une minuscule et un chiffre.'
      };
    } else if (corePassedCount <= 3) {
      strength = {
        level: 2,
        label: 'Moyen',
        color: 'bg-amber-500',
        textColor: 'text-amber-600 dark:text-amber-400',
        feedback: 'Presque bon : complétez tous les critères ci-dessous.'
      };
    } else if (checks.hasSpecial || password.length >= 12) {
      strength = {
        level: 4,
        label: 'Très fort',
        color: 'bg-emerald-500',
        textColor: 'text-emerald-600 dark:text-emerald-400',
        feedback: 'Mot de passe très sécurisé.'
      };
    } else {
      strength = {
        level: 3,
        label: 'Valide',
        color: 'bg-blue-500',
        textColor: 'text-blue-600 dark:text-blue-400',
        feedback: 'Mot de passe valide (ajoutez un caractère spécial pour le renforcer).'
      };
    }
  }

  return { checks, isStrongEnough, strength };
}

export const SignupStepper: React.FC<{ activeStep: 1 | 2 | 3 }> = ({ activeStep }) => {
  const steps: Array<{ num: 1 | 2 | 3; label: string }> = [
    { num: 1, label: 'Identité' },
    { num: 2, label: 'Bibliothèque' },
    { num: 3, label: 'Profil' }
  ];
  return (
    <div className="mb-4 pb-3 border-b border-slate-200 dark:border-[#1E1E22]" aria-label="Étapes de création de compte">
      <div className="grid grid-cols-3 gap-2">
        {steps.map(({ num, label }) => {
          const done = num < activeStep;
          const current = num === activeStep;
          return (
            <div
              key={num}
              className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors ${
                current
                  ? 'bg-blue-600/15 border-blue-500 text-blue-700 dark:text-blue-300'
                  : done
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                    : 'bg-[#F4F6F9] dark:bg-[#0D0D10] border-slate-200 dark:border-[#222228] text-slate-500 dark:text-gray-500'
              }`}
            >
              <span
                className={`w-4 h-4 rounded-md flex items-center justify-center text-[10px] shrink-0 ${
                  current
                    ? 'bg-blue-600 text-white'
                    : done
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-200 dark:bg-[#222228] text-slate-600 dark:text-gray-400'
                }`}
              >
                {done ? <Check className="w-2.5 h-2.5 stroke-[3]" /> : num}
              </span>
              <span className="truncate">{label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const PasswordStrengthMeter: React.FC<{ password: string; showFeedback?: boolean }> = ({
  password,
  showFeedback = false
}) => {
  const { checks, strength } = evaluatePasswordStrength(password);
  return (
    <div className="mt-2 p-2.5 rounded-xl bg-[#F4F6F9] dark:bg-[#0D0D10] border border-slate-200 dark:border-[#222228] space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex-1 grid grid-cols-4 gap-1">
          {[1, 2, 3, 4].map((step) => (
            <span
              key={step}
              className={`h-1 rounded-full transition-colors ${
                strength.level >= step ? strength.color : 'bg-[#EDF1F5] dark:bg-[#262630]'
              }`}
            />
          ))}
        </div>
        {password && (
          <span className={`text-[10px] font-semibold ${strength.textColor}`}>
            {strength.label}
          </span>
        )}
      </div>

      <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[10px]">
        {[
          { ok: checks.minLength, label: '8 caractères min.' },
          { ok: checks.hasUpper, label: '1 majuscule (A-Z)' },
          { ok: checks.hasLower, label: '1 minuscule (a-z)' },
          { ok: checks.hasNumber, label: '1 chiffre (0-9)' }
        ].map((rule) => (
          <div
            key={rule.label}
            className={`flex items-center gap-1 transition-colors ${
              rule.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-600 dark:text-gray-400'
            }`}
          >
            <Check className={`w-3 h-3 shrink-0 ${rule.ok ? 'opacity-100' : 'opacity-30'}`} />
            <span>{rule.label}</span>
          </div>
        ))}
      </div>

      {showFeedback && password && (
        <p className={`text-[10px] leading-snug ${strength.textColor}`}>
          {strength.feedback}
        </p>
      )}
    </div>
  );
};

export const JoinAccessSelector: React.FC<{
  selectedAccesses: AccessPermission[];
  onToggle: (acc: AccessPermission) => void;
  compact?: boolean;
}> = ({ selectedAccesses, onToggle, compact = false }) => (
  <div className="pt-2 border-t border-slate-200 dark:border-[#222228] space-y-2">
    <label className="block text-[11px] font-semibold text-slate-800 dark:text-gray-200">
      Choisissez vos accès
    </label>
    <div className="grid grid-cols-2 gap-2">
      {JOINABLE_ACCESSES.map(acc => {
        const isSelected = selectedAccesses.includes(acc);
        const meta = ACCESS_DEFINITIONS[acc];
        const isMembre = acc === 'membre';
        return (
          <button
            key={acc}
            type="button"
            onClick={() => onToggle(acc)}
            className={`${compact ? 'p-2 rounded-lg' : 'p-2.5 rounded-lg'} border text-left transition-all cursor-pointer ${
              isSelected
                ? isMembre
                  ? 'bg-emerald-600/15 border-emerald-500 text-slate-900 dark:text-white ring-1 ring-emerald-500/30'
                  : 'bg-cyan-600/15 border-cyan-500 text-slate-900 dark:text-white ring-1 ring-cyan-500/30'
                : 'bg-slate-50 dark:bg-[#16161A] border-slate-300 dark:border-[#262630] text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <div className="flex items-center justify-between gap-1.5 mb-0.5">
              <span className="flex items-center gap-1 text-[11px] font-bold">
                {isMembre ? (
                  <Music className={`w-3 h-3 ${isSelected ? 'text-emerald-600 dark:text-emerald-400' : 'text-gray-500'}`} />
                ) : (
                  <Monitor className={`w-3 h-3 ${isSelected ? 'text-cyan-700 dark:text-cyan-400' : 'text-gray-500'}`} />
                )}
                <span>{meta.label}</span>
              </span>
              <span
                className={`w-3.5 h-3.5 rounded border flex items-center justify-center shrink-0 ${
                  isSelected
                    ? isMembre
                      ? 'bg-emerald-600 border-emerald-500 text-white'
                      : 'bg-cyan-600 border-cyan-500 text-white'
                    : 'border-slate-400 dark:border-[#3A3A48]'
                }`}
              >
                {isSelected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
              </span>
            </div>
            {!compact && (
              <p className="text-[10px] text-slate-600 dark:text-gray-400 leading-tight">
                {isMembre ? 'Chants, setlists & planning' : 'Projections grand écran'}
              </p>
            )}
          </button>
        );
      })}
    </div>
    <p className="text-[10px] text-slate-500 dark:text-gray-400 flex items-center gap-1.5">
      <Shield className="w-3 h-3 shrink-0 text-blue-500" />
      <span>
        {compact
          ? 'L’accès Admin est attribué par un administrateur.'
          : 'L’accès Admin est attribué par un administrateur du groupe.'}
      </span>
    </p>
  </div>
);
