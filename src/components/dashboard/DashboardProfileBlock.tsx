import React from 'react';
import { UserProfile, VocalProfile } from '../../types';
import { UserAvatar } from '../../utils/avatarPresets';
import { formatMemberDisplayName } from '../../utils/memberNameUtils';
import { PHONE_MAX_LENGTH, buildTelHref, buildWhatsAppHref } from '../../utils/memberPhoneUtils';
import { MAX_MEMBER_REGIE_ROLES } from '../../utils/memberSkillsUtils';
import { formatVocalProfileSummary } from '../../utils/vocalRangeUtils';
import { MemberSkillsModalTab } from '../MemberSkillsModal';
import { SuperAdminEditBadgeButton } from '../SuperAdminEditBadgeButton';
import { Copy, MessageCircle, Mic2, Monitor, Pencil, Phone, Sliders } from 'lucide-react';

export interface DashboardProfileBlockProps {
  canAccessSettings: boolean;
  canEditRegieCatalog: boolean;
  currentMemberRecord: any;
  currentUser: UserProfile | null;
  customInstrumentInput: string;
  customRegieInput: string;
  customVocalInput: string;
  defaultInstruments: any;
  defaultRegieRoles: any;
  defaultVocalRoles: any;
  draftFirstName: string;
  draftInstruments: string[];
  draftLastName: string;
  draftPhone: string;
  draftRegieRoles: string[];
  draftVocalProfile: VocalProfile | null;
  draftVocalRoles: string[];
  effectiveHeight: any;
  effectiveWidth: any;
  handleCopyPhone: (phoneValue: string) => Promise<void>;
  handleSaveProfile: (e: React.FormEvent) => Promise<void>;
  index: number;
  isEditingProfile: boolean;
  isSavingProfile: boolean;
  isSuperAdmin: boolean;
  openProfileEditor: () => void;
  padClass: string;
  personalCaposCount: number;
  personalKeysCount: number;
  phoneError: string | null;
  renderBlockCustomizeBar: (index: number, effectiveWidth: any, effectiveHeight: any) => React.ReactNode;
  sectionHeightClass: string;
  setActiveTab: (tab: 'dashboard' | 'repertoire' | 'setlists' | 'planning' | 'members' | 'stage' | 'groups' | 'editor' | 'settings' | 'tuner' | 'presentation' | 'roadmap' | 'changelog' | 'superadmin') => void;
  setCustomInstrumentInput: React.Dispatch<React.SetStateAction<string>>;
  setCustomRegieInput: React.Dispatch<React.SetStateAction<string>>;
  setCustomVocalInput: React.Dispatch<React.SetStateAction<string>>;
  setDraftFirstName: React.Dispatch<React.SetStateAction<string>>;
  setDraftInstruments: React.Dispatch<React.SetStateAction<string[]>>;
  setDraftLastName: React.Dispatch<React.SetStateAction<string>>;
  setDraftPhone: React.Dispatch<React.SetStateAction<string>>;
  setDraftRegieRoles: React.Dispatch<React.SetStateAction<string[]>>;
  setDraftVocalRoles: React.Dispatch<React.SetStateAction<string[]>>;
  setIsEditingProfile: React.Dispatch<React.SetStateAction<boolean>>;
  setIsTessituraOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setPhoneError: React.Dispatch<React.SetStateAction<string | null>>;
  setSkillsModalTab: React.Dispatch<React.SetStateAction<MemberSkillsModalTab | null>>;
}

export const DashboardProfileBlock: React.FC<DashboardProfileBlockProps> = ({
  canAccessSettings,
  canEditRegieCatalog,
  currentMemberRecord,
  currentUser,
  customInstrumentInput,
  customRegieInput,
  customVocalInput,
  defaultInstruments,
  defaultRegieRoles,
  defaultVocalRoles,
  draftFirstName,
  draftInstruments,
  draftLastName,
  draftPhone,
  draftRegieRoles,
  draftVocalProfile,
  draftVocalRoles,
  effectiveHeight,
  effectiveWidth,
  handleCopyPhone,
  handleSaveProfile,
  index,
  isEditingProfile,
  isSavingProfile,
  isSuperAdmin,
  openProfileEditor,
  padClass,
  personalCaposCount,
  personalKeysCount,
  phoneError,
  renderBlockCustomizeBar,
  sectionHeightClass,
  setActiveTab,
  setCustomInstrumentInput,
  setCustomRegieInput,
  setCustomVocalInput,
  setDraftFirstName,
  setDraftInstruments,
  setDraftLastName,
  setDraftPhone,
  setDraftRegieRoles,
  setDraftVocalRoles,
  setIsEditingProfile,
  setIsTessituraOpen,
  setPhoneError,
  setSkillsModalTab,
}) => {
    return (
      <section
        className={`bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl ${padClass} space-y-4 ${sectionHeightClass}`}
      >
        {renderBlockCustomizeBar(index, effectiveWidth, effectiveHeight)}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <UserAvatar
              displayName={currentMemberRecord ? formatMemberDisplayName(currentMemberRecord) : undefined}
              sizeClass="w-10 h-10 text-sm"
              iconClass="w-4 h-4"
              fallbackClassName="bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] text-slate-900 dark:text-white"
            />
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                {currentMemberRecord ? formatMemberDisplayName(currentMemberRecord) : 'Mon profil'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-gray-400 truncate">
                {currentUser?.email}
              </p>
            </div>
          </div>

          {!isEditingProfile && (
            <button
              type="button"
              onClick={openProfileEditor}
              className="px-2.5 py-1.5 rounded-md bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#27272A] border border-slate-300 dark:border-[#333] text-xs font-semibold text-slate-800 dark:text-gray-200 flex items-center gap-1 cursor-pointer shrink-0"
            >
              <Pencil className="w-3 h-3" />
              <span>Modifier</span>
            </button>
          )}
        </div>

        {!isEditingProfile ? (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <div className="text-[11px] text-slate-500 dark:text-gray-400">Instruments</div>
                <div className="font-medium text-slate-900 dark:text-white mt-0.5">
                  {currentMemberRecord?.instruments && currentMemberRecord.instruments.length > 0
                    ? currentMemberRecord.instruments.join(', ')
                    : 'Non renseigné'}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 dark:text-gray-400">Voix & Tessiture</div>
                <div className="font-medium text-slate-900 dark:text-white mt-0.5">
                  {currentMemberRecord?.vocalRoles && currentMemberRecord.vocalRoles.length > 0
                    ? currentMemberRecord.vocalRoles.join(', ')
                    : 'Non renseigné'}
                  {currentMemberRecord?.vocalProfile
                    ? ` · ${formatVocalProfileSummary(currentMemberRecord.vocalProfile)}`
                    : ''}
                </div>
              </div>
              <div className="sm:col-span-2">
                <div className="text-[11px] text-slate-500 dark:text-gray-400">Régie</div>
                <div className="font-medium text-slate-900 dark:text-white mt-0.5">
                  {currentMemberRecord?.regieRoles && currentMemberRecord.regieRoles.length > 0
                    ? currentMemberRecord.regieRoles.join(', ')
                    : 'Non renseigné'}
                </div>
              </div>
              <div className="sm:col-span-2 pt-2 border-t border-slate-100 dark:border-[#1E1E24]">
                <div className="text-[11px] text-slate-500 dark:text-gray-400 mb-1.5">
                  Téléphone & WhatsApp
                </div>
                {(() => {
                  const myPhone = (currentMemberRecord?.phone || currentUser?.phone || '').trim();
                  const telHref = buildTelHref(myPhone);
                  const waHref = buildWhatsAppHref(myPhone);
                  if (!myPhone) {
                    return (
                      <button
                        type="button"
                        onClick={openProfileEditor}
                        className="px-2.5 py-1.5 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#27272A] border border-slate-300 dark:border-[#333] text-xs font-semibold text-slate-800 dark:text-gray-200 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <Phone className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                        <span>Ajouter mon numéro</span>
                      </button>
                    );
                  }
                  return (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-slate-900 dark:text-white tabular-nums">
                        {myPhone}
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {telHref && (
                          <a
                            href={telHref}
                            className="px-2.5 py-1 rounded-md bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#27272A] border border-slate-300 dark:border-[#333] text-[11px] font-semibold text-slate-800 dark:text-gray-200 inline-flex items-center gap-1 transition-colors"
                          >
                            <Phone className="w-3 h-3 text-blue-600 dark:text-blue-400" />
                            <span>Appeler</span>
                          </a>
                        )}
                        {waHref && (
                          <a
                            href={waHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2.5 py-1 rounded-md bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/35 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1 transition-colors"
                          >
                            <MessageCircle className="w-3 h-3" />
                            <span>WhatsApp</span>
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleCopyPhone(myPhone)}
                          className="px-2 py-1 rounded-md bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#27272A] border border-slate-300 dark:border-[#333] text-[11px] font-semibold text-slate-800 dark:text-gray-200 inline-flex items-center gap-1 cursor-pointer transition-colors"
                          aria-label="Copier mon numéro"
                        >
                          <Copy className="w-3 h-3" />
                          <span>Copier</span>
                        </button>
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>

            <div className="pt-2 border-t border-slate-200 dark:border-[#222224] flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-gray-400 tabular-nums">
              <span>
                {personalKeysCount} tonalité(s) perso · {personalCaposCount} capo(s) perso
              </span>
              {canAccessSettings && (
                <button
                  type="button"
                  onClick={() => setActiveTab('settings')}
                  className="px-2.5 py-1 rounded-md bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#27272A] border border-slate-300 dark:border-[#333] text-xs font-semibold text-blue-600 dark:text-blue-400 flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <Sliders className="w-3 h-3" />
                  <span>Réglages</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <form onSubmit={handleSaveProfile} className="space-y-3 pt-2 border-t border-slate-200 dark:border-[#222224]">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-gray-400 mb-1">
                  Prénom
                </label>
                <input
                  type="text"
                  value={draftFirstName}
                  onChange={(e) => setDraftFirstName(e.target.value)}
                  maxLength={80}
                  className="w-full bg-[#F4F6F9] dark:bg-[#18181B] border border-slate-300 dark:border-[#2A2A2D] rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-gray-400 mb-1">
                  Nom
                </label>
                <input
                  type="text"
                  value={draftLastName}
                  onChange={(e) => setDraftLastName(e.target.value)}
                  maxLength={80}
                  className="w-full bg-[#F4F6F9] dark:bg-[#18181B] border border-slate-300 dark:border-[#2A2A2D] rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-gray-400 mb-1">
                  Téléphone (Appel &amp; WhatsApp)
                </label>
                <input
                  type="tel"
                  value={draftPhone}
                  onChange={(e) => {
                    setDraftPhone(e.target.value);
                    if (phoneError) setPhoneError(null);
                  }}
                  maxLength={PHONE_MAX_LENGTH}
                  placeholder="Ex : +33 6 12 34 56 78 ou 06 12 34 56 78"
                  className={`w-full bg-[#F4F6F9] dark:bg-[#18181B] border rounded-md px-2.5 py-1.5 text-xs font-mono text-slate-900 dark:text-white focus:outline-none ${
                    phoneError
                      ? 'border-rose-500 focus:border-rose-500'
                      : 'border-slate-300 dark:border-[#2A2A2D] focus:border-blue-500'
                  }`}
                />
                {phoneError ? (
                  <p className="text-[11px] text-rose-600 dark:text-rose-400 mt-1">
                    {phoneError}
                  </p>
                ) : (
                  <p className="text-[11px] text-slate-500 dark:text-gray-400 mt-1">
                    Visible uniquement par les membres connectés de la bibliothèque.
                  </p>
                )}
              </div>
            </div>

            {/* Instruments */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="text-[11px] font-semibold text-slate-600 dark:text-gray-400">
                  Instruments
                </div>
                <SuperAdminEditBadgeButton
                  isSuperAdmin={isSuperAdmin}
                  onClick={() => setSkillsModalTab('instruments')}
                  label="Admin Suprême · Gérer"
                  title="Modifier la liste globale des instruments (Admin Suprême)"
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {Array.from(new Set([...defaultInstruments, ...draftInstruments])).map((inst) => {
                  const active = draftInstruments.includes(inst);
                  return (
                    <button
                      key={inst}
                      type="button"
                      onClick={() =>
                        setDraftInstruments((prev) =>
                          prev.includes(inst) ? prev.filter((x) => x !== inst) : [...prev, inst]
                        )
                      }
                      className={`px-2 py-1 rounded-md border text-[11px] font-medium cursor-pointer transition-colors ${
                        active
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-[#F4F6F9] dark:bg-[#18181B] border-slate-200 dark:border-[#2A2A2D] text-slate-700 dark:text-gray-300'
                      }`}
                    >
                      {inst}
                    </button>
                  );
                })}
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={customInstrumentInput}
                  onChange={(e) => setCustomInstrumentInput(e.target.value)}
                  placeholder="Autre instrument..."
                  className="flex-1 bg-[#F4F6F9] dark:bg-[#18181B] border border-slate-300 dark:border-[#2A2A2D] rounded-md px-2.5 py-1 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                />
                <button
                  type="button"
                  onClick={() => {
                    const val = customInstrumentInput.trim();
                    if (val && !draftInstruments.includes(val)) {
                      setDraftInstruments((prev) => [...prev, val].slice(0, 20));
                    }
                    setCustomInstrumentInput('');
                  }}
                  className="px-2.5 py-1 rounded-md bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] text-xs font-semibold cursor-pointer"
                >
                  Ajouter
                </button>
              </div>
            </div>

            {/* Rôles vocaux */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-gray-400">
                  Rôles vocaux &amp; Tessiture
                </span>
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setIsTessituraOpen(true)}
                    className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-purple-500/10 hover:bg-purple-500/20 border border-purple-500/30 text-purple-700 dark:text-purple-300 transition-colors inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Mic2 className="w-3 h-3" />
                    <span>
                      {draftVocalProfile
                        ? formatVocalProfileSummary(draftVocalProfile)
                        : 'Tester ma tessiture'}
                    </span>
                  </button>
                  <SuperAdminEditBadgeButton
                    isSuperAdmin={isSuperAdmin}
                    onClick={() => setSkillsModalTab('vocalRoles')}
                    label="Admin Suprême · Gérer"
                    title="Modifier la liste globale des voix (Admin Suprême)"
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {Array.from(new Set([...defaultVocalRoles, ...draftVocalRoles])).map((role) => {
                  const active = draftVocalRoles.includes(role);
                  return (
                    <button
                      key={role}
                      type="button"
                      onClick={() =>
                        setDraftVocalRoles((prev) =>
                          prev.includes(role) ? prev.filter((x) => x !== role) : [...prev, role]
                        )
                      }
                      className={`px-2 py-1 rounded-md border text-[11px] font-medium cursor-pointer transition-colors ${
                        active
                          ? 'bg-purple-600 text-white border-purple-600'
                          : 'bg-[#F4F6F9] dark:bg-[#18181B] border-slate-200 dark:border-[#2A2A2D] text-slate-700 dark:text-gray-300'
                      }`}
                    >
                      {role}
                    </button>
                  );
                })}
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={customVocalInput}
                  onChange={(e) => setCustomVocalInput(e.target.value)}
                  placeholder="Autre rôle vocal..."
                  className="flex-1 bg-[#F4F6F9] dark:bg-[#18181B] border border-slate-300 dark:border-[#2A2A2D] rounded-md px-2.5 py-1 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                />
                <button
                  type="button"
                  onClick={() => {
                    const val = customVocalInput.trim();
                    if (val && !draftVocalRoles.includes(val)) {
                      setDraftVocalRoles((prev) => [...prev, val].slice(0, 10));
                    }
                    setCustomVocalInput('');
                  }}
                  className="px-2.5 py-1 rounded-md bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] text-xs font-semibold cursor-pointer"
                >
                  Ajouter
                </button>
              </div>
            </div>

            {/* Rôles Régie */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-gray-400 flex items-center gap-1.5">
                  <Monitor className="w-3 h-3 text-cyan-600 dark:text-cyan-400" />
                  <span>Rôles Régie</span>
                </span>
                {canEditRegieCatalog && (
                  <button
                    type="button"
                    onClick={() => setSkillsModalTab('regieRoles')}
                    title="Modifier les rôles Régie de cette bibliothèque"
                    aria-label="Modifier les rôles Régie de cette bibliothèque"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-cyan-500/12 hover:bg-cyan-500/20 active:scale-[0.98] border border-cyan-500/40 hover:border-cyan-500/60 text-[11px] font-semibold text-cyan-800 dark:text-cyan-300 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500/50"
                  >
                    <Sliders className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />
                    <span>Gérer</span>
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {Array.from(new Set([...defaultRegieRoles, ...draftRegieRoles])).map((role) => {
                  const active = draftRegieRoles.some(r => r.toLowerCase() === role.toLowerCase());
                  return (
                    <button
                      key={role}
                      type="button"
                      onClick={() =>
                        setDraftRegieRoles((prev) =>
                          prev.some(r => r.toLowerCase() === role.toLowerCase())
                            ? prev.filter(r => r.toLowerCase() !== role.toLowerCase())
                            : [...prev, role].slice(0, MAX_MEMBER_REGIE_ROLES)
                        )
                      }
                      className={`px-2 py-1 rounded-md border text-[11px] font-medium cursor-pointer transition-colors ${
                        active
                          ? 'bg-cyan-600 text-white border-cyan-600'
                          : 'bg-[#F4F6F9] dark:bg-[#18181B] border-slate-200 dark:border-[#2A2A2D] text-slate-700 dark:text-gray-300'
                      }`}
                    >
                      {role}
                    </button>
                  );
                })}
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={customRegieInput}
                  onChange={(e) => setCustomRegieInput(e.target.value)}
                  placeholder="Autre rôle Régie..."
                  maxLength={80}
                  className="flex-1 bg-[#F4F6F9] dark:bg-[#18181B] border border-slate-300 dark:border-[#2A2A2D] rounded-md px-2.5 py-1 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                />
                <button
                  type="button"
                  onClick={() => {
                    const val = customRegieInput.trim().slice(0, 80);
                    if (val && !draftRegieRoles.some(r => r.toLowerCase() === val.toLowerCase())) {
                      setDraftRegieRoles((prev) => [...prev, val].slice(0, MAX_MEMBER_REGIE_ROLES));
                    }
                    setCustomRegieInput('');
                  }}
                  className="px-2.5 py-1 rounded-md bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] text-xs font-semibold cursor-pointer"
                >
                  Ajouter
                </button>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setIsEditingProfile(false);
                  setPhoneError(null);
                }}
                className="px-3 py-1.5 rounded-md bg-[#F4F6F9] dark:bg-[#18181C] border border-slate-300 dark:border-[#2E2E36] text-xs font-semibold text-slate-700 dark:text-gray-300 hover:bg-slate-200/70 dark:hover:bg-[#23232A] cursor-pointer transition-colors"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={isSavingProfile}
                className="px-3 py-1.5 rounded-md bg-blue-600 hover:bg-blue-500 border border-blue-500 text-white text-xs font-semibold cursor-pointer disabled:opacity-60 transition-colors"
              >
                {isSavingProfile ? 'Enregistrement...' : 'Enregistrer'}
              </button>
            </div>
          </form>
        )}
      </section>
    );
};
