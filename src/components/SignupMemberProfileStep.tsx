import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  Loader2,
  Mic2,
  Monitor,
  Music2,
  Phone,
  Plus,
  Users
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { collection, db, doc, getDocs, serverTimestamp, updateDoc } from '../firebase';
import { PlanningPole, PlanningTeam, PlanningTeamMember, VocalProfile } from '../types';
import { formatMemberDisplayName } from '../utils/memberNameUtils';
import { sanitizePhoneInput, validatePhoneInput } from '../utils/memberPhoneUtils';
import { resolveEffectiveRegieRoles } from '../utils/memberSkillsUtils';
import { PLANNING_POLE_META } from '../utils/planningUtils';
import { AppSelect } from './AppSelect';

interface SignupMemberProfileStepProps {
  initialPhone?: string;
  onComplete: () => void;
}

export const SignupMemberProfileStep: React.FC<SignupMemberProfileStepProps> = ({
  initialPhone = '',
  onComplete
}) => {
  const {
    currentUser,
    currentGroup,
    planningTeams,
    memberSkillsConfig,
    updateMemberDirectoryInfo,
    showNotification
  } = useApp();

  const [teams, setTeams] = useState<PlanningTeam[]>(planningTeams);
  const [loadingTeams, setLoadingTeams] = useState(false);
  const [selectedTeams, setSelectedTeams] = useState<Record<string, { pole: PlanningPole; roleLabel: string }>>({});
  const [customRoleTeams, setCustomRoleTeams] = useState<Record<string, boolean>>({});

  const [instruments, setInstruments] = useState<string[]>([]);
  const [customInstrument, setCustomInstrument] = useState('');

  const [voiceType, setVoiceType] = useState<string>('');
  const [vocalRoles, setVocalRoles] = useState<string[]>([]);
  const [customVocalRole, setCustomVocalRole] = useState('');

  const [regieRoles, setRegieRoles] = useState<string[]>([]);
  const [customRegieRole, setCustomRegieRole] = useState('');

  const [phone, setPhone] = useState(initialPhone || currentUser?.phone || '');
  const [errorMsg, setErrorMsg] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const effectiveRegieOptions = useMemo(
    () => resolveEffectiveRegieRoles(memberSkillsConfig, currentGroup),
    [memberSkillsConfig, currentGroup]
  );

  // Fetch teams directly so a brand-new member sees them immediately before snapshot settles.
  useEffect(() => {
    const groupId = currentGroup?.id;
    if (!groupId) return;
    let active = true;
    setLoadingTeams(true);
    getDocs(collection(db, 'groups', groupId, 'planning_teams'))
      .then((snap) => {
        if (!active) return;
        const loaded = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<PlanningTeam, 'id'>) }))
          .sort((a, b) => a.name.localeCompare(b.name, 'fr'));
        setTeams(loaded);
      })
      .catch(() => {
        if (active) setTeams(planningTeams);
      })
      .finally(() => {
        if (active) setLoadingTeams(false);
      });
    return () => {
      active = false;
    };
  }, [currentGroup?.id, planningTeams]);

  const toggleItem = (
    value: string,
    setter: React.Dispatch<React.SetStateAction<string[]>>
  ) => {
    setter(prev => (prev.includes(value) ? prev.filter(v => v !== value) : [...prev, value]));
  };

  const addCustomItem = (
    raw: string,
    max: number,
    current: string[],
    setter: React.Dispatch<React.SetStateAction<string[]>>,
    clearInput: () => void
  ) => {
    const clean = raw.trim().slice(0, 80);
    if (!clean || current.length >= max) return;
    if (!current.some(v => v.toLowerCase() === clean.toLowerCase())) {
      setter(prev => [...prev, clean]);
    }
    clearInput();
  };

  const getRoleOptionsForPole = (pole: PlanningPole): string[] => {
    const memberOptions =
      pole === 'musique'
        ? instruments
        : pole === 'chant'
          ? [...vocalRoles, ...(voiceType ? [voiceType] : [])]
          : regieRoles;
    const baseOptions =
      pole === 'regie'
        ? [...effectiveRegieOptions, ...PLANNING_POLE_META.regie.suggestedRoles]
        : PLANNING_POLE_META[pole].suggestedRoles;
    const seen = new Set<string>();
    const merged: string[] = [];
    for (const raw of [...memberOptions, ...baseOptions]) {
      const clean = raw.trim().slice(0, 80);
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(clean);
    }
    return merged.length > 0 ? merged : ['Membre'];
  };

  const inferTeamRole = (): { pole: PlanningPole; roleLabel: string } => {
    if (instruments.length > 0) return { pole: 'musique', roleLabel: instruments[0] };
    if (vocalRoles.length > 0) return { pole: 'chant', roleLabel: vocalRoles[0] };
    if (voiceType) return { pole: 'chant', roleLabel: voiceType };
    if (regieRoles.length > 0) return { pole: 'regie', roleLabel: regieRoles[0] };
    return { pole: 'musique', roleLabel: 'Membre' };
  };

  const toggleTeam = (teamId: string) => {
    setSelectedTeams(prev => {
      if (prev[teamId]) {
        const next = { ...prev };
        delete next[teamId];
        return next;
      }
      return { ...prev, [teamId]: inferTeamRole() };
    });
    setCustomRoleTeams(prev => {
      if (!prev[teamId]) return prev;
      const next = { ...prev };
      delete next[teamId];
      return next;
    });
  };

  const updateTeamPole = (teamId: string, nextPole: PlanningPole) => {
    const options = getRoleOptionsForPole(nextPole);
    setSelectedTeams(prev => ({
      ...prev,
      [teamId]: { pole: nextPole, roleLabel: options[0] || 'Membre' }
    }));
    setCustomRoleTeams(prev => ({ ...prev, [teamId]: false }));
  };

  const updateTeamRole = (teamId: string, nextRole: string) => {
    if (nextRole === '__custom__') {
      setCustomRoleTeams(prev => ({ ...prev, [teamId]: true }));
      return;
    }
    setCustomRoleTeams(prev => ({ ...prev, [teamId]: false }));
    setSelectedTeams(prev => {
      const current = prev[teamId] || inferTeamRole();
      return { ...prev, [teamId]: { ...current, roleLabel: nextRole.slice(0, 80) } };
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const cleanPhone = sanitizePhoneInput(phone);
    const phoneErr = validatePhoneInput(cleanPhone);
    if (phoneErr) {
      setErrorMsg(phoneErr);
      return;
    }

    if (!currentUser?.uid || !currentGroup?.id) {
      onComplete();
      return;
    }

    setIsSaving(true);
    try {
      const vocalProfile: VocalProfile | null = voiceType
        ? {
            gender: null,
            lowestMidi: null,
            lowestNote: null,
            highestMidi: null,
            highestNote: null,
            voiceType
          }
        : null;

      await updateMemberDirectoryInfo(currentUser.uid, {
        instruments,
        vocalRoles,
        regieRoles,
        vocalProfile,
        phone: cleanPhone || ''
      });

      const selectedTeamEntries = Object.entries(selectedTeams) as Array<
        [string, { pole: PlanningPole; roleLabel: string }]
      >;
      if (selectedTeamEntries.length > 0) {
        const displayName = formatMemberDisplayName(currentUser, 'Musicien').slice(0, 120) || 'Musicien';

        for (const [teamId, choice] of selectedTeamEntries) {
          const team = teams.find(t => t.id === teamId);
          if (!team) continue;
          const existingMembers = Array.isArray(team.members) ? team.members : [];
          if (existingMembers.length >= 100) continue;
          const alreadyInTeam = existingMembers.some(m => m.uid === currentUser.uid);
          if (alreadyInTeam) continue;

          const cleanRole = (choice.roleLabel || '').trim().slice(0, 80) || 'Membre';
          const newMember: PlanningTeamMember = {
            uid: currentUser.uid,
            displayName,
            pole: choice.pole,
            roleLabel: cleanRole
          };
          // Append strictly one entry so Firestore self-join rule validates size+1 and hasAll(existing).
          const nextMembers = [...existingMembers, newMember];
          try {
            await updateDoc(doc(db, 'groups', currentGroup.id, 'planning_teams', teamId), {
              members: nextMembers,
              updatedAt: serverTimestamp()
            });
          } catch (teamErr) {
            console.warn('Self-join planning team notice:', teamErr);
          }
        }
      }

      showNotification({
        title: 'Profil complété',
        message: 'Votre fiche membre est prête.',
        type: 'success'
      });
      onComplete();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Impossible d’enregistrer votre fiche membre.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-4">
      <div className="space-y-0.5">
        <h2 className="text-sm font-bold text-slate-900 dark:text-white">
          Complétez votre fiche membre
        </h2>
        <p className="text-[11px] text-slate-600 dark:text-gray-400">
          Bibliothèque : <strong className="text-slate-900 dark:text-white">{currentGroup?.name}</strong>
        </p>
      </div>

      {errorMsg && (
        <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Teams */}
      <div className="space-y-2">
        <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-gray-200">
          <Users className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
          <span>Équipe(s) dans la bibliothèque</span>
        </label>
        {loadingTeams ? (
          <div className="flex items-center gap-2 py-2 text-xs text-slate-500 dark:text-gray-400">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            <span>Chargement des équipes...</span>
          </div>
        ) : teams.length === 0 ? (
          <p className="text-[11px] text-slate-500 dark:text-gray-400 px-3 py-2 rounded-xl bg-[#F4F6F9] dark:bg-[#0D0D10] border border-slate-200 dark:border-[#222228]">
            Aucune équipe n’est encore créée dans cette bibliothèque. Vous pourrez en rejoindre une plus tard.
          </p>
        ) : (
          <div className="space-y-2">
            {teams.map(team => {
              const choice = selectedTeams[team.id];
              const selected = Boolean(choice);
              const isCustomRole = Boolean(customRoleTeams[team.id]);
              const roleOptions = choice ? getRoleOptionsForPole(choice.pole) : [];
              const selectRoleValue = isCustomRole
                ? '__custom__'
                : choice && roleOptions.includes(choice.roleLabel)
                  ? choice.roleLabel
                  : roleOptions[0] || '';
              return (
                <div
                  key={team.id}
                  className={`rounded-xl border transition-all ${
                    selected
                      ? 'bg-blue-600/10 border-blue-500/70'
                      : 'bg-slate-50 dark:bg-[#16161A] border-slate-300 dark:border-[#262630]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => toggleTeam(team.id)}
                    className="w-full p-2.5 text-left cursor-pointer flex items-center justify-between gap-2 rounded-xl hover:bg-blue-600/5 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">{team.name}</div>
                      <div className="text-[10px] text-slate-500 dark:text-gray-400 tabular-nums">
                        {(team.members || []).length} membre{(team.members || []).length > 1 ? 's' : ''}
                      </div>
                    </div>
                    <span
                      className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                        selected
                          ? 'bg-blue-600 border-blue-500 text-white'
                          : 'border-slate-400 dark:border-[#3A3A48] bg-white dark:bg-[#121216]'
                      }`}
                    >
                      {selected && <Check className="w-3 h-3 stroke-[3]" />}
                    </span>
                  </button>

                  {selected && choice && (
                    <div className="px-2.5 pb-2.5 pt-1 border-t border-blue-500/20 grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <span className="block text-[10px] font-semibold text-slate-600 dark:text-gray-400">
                          Pôle
                        </span>
                        <AppSelect
                          size="xs"
                          value={choice.pole}
                          onChange={(val) => updateTeamPole(team.id, val as PlanningPole)}
                          ariaLabel={`Pôle pour ${team.name}`}
                          options={(['musique', 'chant', 'regie'] as PlanningPole[]).map(pole => ({
                            value: pole,
                            label: PLANNING_POLE_META[pole].shortLabel
                          }))}
                        />
                      </div>

                      <div className="space-y-1">
                        <span className="block text-[10px] font-semibold text-slate-600 dark:text-gray-400">
                          Rôle
                        </span>
                        <AppSelect
                          size="xs"
                          value={selectRoleValue}
                          onChange={(val) => updateTeamRole(team.id, val)}
                          ariaLabel={`Rôle pour ${team.name}`}
                          options={[
                            ...roleOptions.map(role => ({ value: role, label: role })),
                            { value: '__custom__', label: 'Autre rôle...' }
                          ]}
                        />
                      </div>

                      {isCustomRole && (
                        <input
                          type="text"
                          value={choice.roleLabel}
                          onChange={(e) => {
                            const val = e.target.value.slice(0, 80);
                            setSelectedTeams(prev => ({
                              ...prev,
                              [team.id]: { ...choice, roleLabel: val }
                            }));
                          }}
                          placeholder="Précisez votre rôle..."
                          maxLength={80}
                          className="sm:col-span-2 w-full bg-white dark:bg-[#18181B] border border-slate-300 dark:border-[#2E2E33] focus:border-blue-500 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-500 focus:outline-none"
                        />
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Phone */}
      <div className="space-y-1.5">
        <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-gray-200">
          <Phone className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
          <span>Téléphone (appel &amp; WhatsApp)</span>
        </label>
        <input
          type="tel"
          placeholder="+33 6 12 34 56 78"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          maxLength={32}
          className="w-full bg-slate-50 dark:bg-[#18181B] border border-slate-300 dark:border-[#2E2E33] focus:border-blue-500 rounded-xl px-3.5 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-500 focus:outline-none transition-colors"
        />
      </div>

      {/* Instruments */}
      <div className="space-y-2">
        <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-gray-200">
          <Music2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
          <span>Instruments</span>
        </label>
        <div className="flex flex-wrap gap-1.5">
          {memberSkillsConfig.instruments.map(inst => {
            const active = instruments.includes(inst);
            return (
              <button
                key={inst}
                type="button"
                onClick={() => toggleItem(inst, setInstruments)}
                className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-blue-600 border-blue-500 text-white'
                    : 'bg-[#EDF1F5] dark:bg-[#1A1A20] border-slate-300 dark:border-[#2E2E38] text-slate-700 dark:text-gray-300 hover:border-blue-500/50'
                }`}
              >
                {inst}
              </button>
            );
          })}
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            value={customInstrument}
            onChange={(e) => setCustomInstrument(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addCustomItem(customInstrument, 20, instruments, setInstruments, () => setCustomInstrument(''));
              }
            }}
            placeholder="Autre instrument..."
            className="flex-1 bg-slate-50 dark:bg-[#18181B] border border-slate-300 dark:border-[#2E2E33] focus:border-blue-500 rounded-xl px-3 py-1.5 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => addCustomItem(customInstrument, 20, instruments, setInstruments, () => setCustomInstrument(''))}
            className="px-3 py-1.5 rounded-xl bg-[#EDF1F5] dark:bg-[#1C1C22] hover:bg-slate-200 dark:hover:bg-[#27272E] border border-slate-300 dark:border-[#333] text-xs font-semibold text-slate-800 dark:text-gray-200 flex items-center gap-1 cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Ajouter</span>
          </button>
        </div>
      </div>

      {/* Voice type & vocal roles */}
      <div className="space-y-2">
        <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-gray-200">
          <Mic2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
          <span>Voix &amp; rôles vocaux</span>
        </label>
        <AppSelect
          value={voiceType}
          onChange={setVoiceType}
          ariaLabel="Type de voix"
          placeholder="Choisir un type de voix (optionnel)"
          options={[
            { value: '', label: 'Aucun type de voix précisé' },
            ...memberSkillsConfig.voiceTypes.map(vt => ({ value: vt, label: vt }))
          ]}
        />
        <div className="flex flex-wrap gap-1.5">
          {memberSkillsConfig.vocalRoles.map(role => {
            const active = vocalRoles.includes(role);
            return (
              <button
                key={role}
                type="button"
                onClick={() => toggleItem(role, setVocalRoles)}
                className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-emerald-600 border-emerald-500 text-white'
                    : 'bg-[#EDF1F5] dark:bg-[#1A1A20] border-slate-300 dark:border-[#2E2E38] text-slate-700 dark:text-gray-300 hover:border-emerald-500/50'
                }`}
              >
                {role}
              </button>
            );
          })}
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            value={customVocalRole}
            onChange={(e) => setCustomVocalRole(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addCustomItem(customVocalRole, 10, vocalRoles, setVocalRoles, () => setCustomVocalRole(''));
              }
            }}
            placeholder="Autre rôle vocal..."
            className="flex-1 bg-slate-50 dark:bg-[#18181B] border border-slate-300 dark:border-[#2E2E33] focus:border-blue-500 rounded-xl px-3 py-1.5 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => addCustomItem(customVocalRole, 10, vocalRoles, setVocalRoles, () => setCustomVocalRole(''))}
            className="px-3 py-1.5 rounded-xl bg-[#EDF1F5] dark:bg-[#1C1C22] hover:bg-slate-200 dark:hover:bg-[#27272E] border border-slate-300 dark:border-[#333] text-xs font-semibold text-slate-800 dark:text-gray-200 flex items-center gap-1 cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Ajouter</span>
          </button>
        </div>
      </div>

      {/* Régie roles */}
      <div className="space-y-2">
        <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-gray-200">
          <Monitor className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
          <span>Rôles régie</span>
        </label>
        <div className="flex flex-wrap gap-1.5">
          {effectiveRegieOptions.map(role => {
            const active = regieRoles.includes(role);
            return (
              <button
                key={role}
                type="button"
                onClick={() => toggleItem(role, setRegieRoles)}
                className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-cyan-600 border-cyan-500 text-white'
                    : 'bg-[#EDF1F5] dark:bg-[#1A1A20] border-slate-300 dark:border-[#2E2E38] text-slate-700 dark:text-gray-300 hover:border-cyan-500/50'
                }`}
              >
                {role}
              </button>
            );
          })}
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            value={customRegieRole}
            onChange={(e) => setCustomRegieRole(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addCustomItem(customRegieRole, 15, regieRoles, setRegieRoles, () => setCustomRegieRole(''));
              }
            }}
            placeholder="Autre rôle régie..."
            className="flex-1 bg-slate-50 dark:bg-[#18181B] border border-slate-300 dark:border-[#2E2E33] focus:border-blue-500 rounded-xl px-3 py-1.5 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => addCustomItem(customRegieRole, 15, regieRoles, setRegieRoles, () => setCustomRegieRole(''))}
            className="px-3 py-1.5 rounded-xl bg-[#EDF1F5] dark:bg-[#1C1C22] hover:bg-slate-200 dark:hover:bg-[#27272E] border border-slate-300 dark:border-[#333] text-xs font-semibold text-slate-800 dark:text-gray-200 flex items-center gap-1 cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Ajouter</span>
          </button>
        </div>
      </div>

      {/* Actions */}
      <div className="flex items-center gap-2 pt-2 border-t border-slate-200 dark:border-[#222228]">
        <button
          type="button"
          disabled={isSaving}
          onClick={onComplete}
          className="flex-1 py-2.5 px-3 rounded-xl bg-[#EDF1F5] dark:bg-[#1A1A20] hover:bg-slate-200 dark:hover:bg-[#24242C] border border-slate-300 dark:border-[#30303A] text-slate-700 dark:text-gray-300 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
        >
          Passer
        </button>
        <button
          type="submit"
          disabled={isSaving}
          className="flex-[2] py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 border border-blue-500/40 text-white text-xs font-semibold shadow-md shadow-blue-900/30 transition-all active:scale-[0.99] disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
        >
          {isSaving ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <>
              <Check className="w-3.5 h-3.5" />
              <span>Terminer et entrer</span>
            </>
          )}
        </button>
      </div>
    </form>
  );
};
