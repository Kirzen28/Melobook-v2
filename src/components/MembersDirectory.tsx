import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Calendar,
  Check,
  ChevronDown,
  Edit3,
  GitBranch,
  Layers,
  Mail,
  Mic2,
  Monitor,
  Music2,
  Plus,
  Search,
  Settings2,
  Shield,
  Sliders,
  Trash2,
  UserPlus,
  Users,
  X
} from 'lucide-react';
import {
  AccessPermission,
  MemberGroupColor,
  PlanningPole,
  PlanningTeam,
  UserProfile,
  VocalProfile
} from '../types';
import { useApp } from '../context/AppContext';
import { MembersOrgChart } from './MembersOrgChart';
import { VocalTessituraModal } from './VocalTessituraModal';
import { MemberSkillsModal, MemberSkillsModalTab } from './MemberSkillsModal';
import { SuperAdminEditBadgeButton } from './SuperAdminEditBadgeButton';
import { AppSelect } from './AppSelect';
import {
  MAX_MEMBER_REGIE_ROLES,
  applySkillsMutationToProfile,
  resolveEffectiveRegieRoles
} from '../utils/memberSkillsUtils';
import {
  STANDARD_TESSITURAS,
  buildManualVocalProfile,
  formatVocalProfileSummary,
  formatVocalRangeSpan,
  isStandardTessitura,
  normalizeTessituraName
} from '../utils/vocalRangeUtils';
import {
  ACCESS_DEFINITIONS,
  ACCESS_ORDER,
  formatAccessSummary,
  resolveMemberAccesses,
  toggleAccessInList
} from '../utils/accessUtils';
import {
  PLANNING_POLE_ORDER,
  buildPlanningPoleMetaMap,
  formatPlanningDateFr,
  getTodayIsoDate,
  isValidIsoDate,
  resolvePlanningLocationAddress
} from '../utils/planningUtils';
import { PlanningLocationSelector } from './PlanningLogisticsControls';
import { MODAL_BACKDROP_MOTION, MODAL_PANEL_MOTION } from '../utils/motionPresets';
import { UserAvatar } from '../utils/avatarPresets';
import { includesAllTokensIgnoreAccents } from '../utils/songSearchUtils';
import {
  MEMBER_GROUP_COLORS,
  MEMBER_GROUP_COLOR_ORDER,
  buildPlanningTeamMembersFromUids,
  buildPlanningTeamsByUid,
  countActiveMembersInTeam,
  inferPrimaryMemberRoleForTeam,
  matchesAnyAccessFilter,
  matchesAnySkillFilter,
  matchesAnyTeamFilter,
  normalizeMemberGroupColor,
  toggleMultiFilterValue
} from '../utils/memberGroupsUtils';
import { updateMemberTeamRoleEntry } from '../utils/orgChartUtils';
import {
  compareMembersByFirstName,
  formatMemberDisplayName,
  splitMemberNameParts
} from '../utils/memberNameUtils';

export const MembersDirectory: React.FC = () => {
  const {
    currentUser,
    isSuperAdmin,
    currentGroup,
    allUsers,
    memberSkillsConfig,
    planningAssignments,
    planningTeams,
    planningLocations,
    canManagePlanning,
    canManageGroups,
    updateMemberDirectoryInfo,
    updateUserAccesses,
    createPlanningTeam,
    updatePlanningTeam,
    deletePlanningTeam,
    setActiveTab,
    setSelectedPlanningTargetId
  } = useApp();

  const defaultInstruments = memberSkillsConfig?.instruments || [];
  const defaultVocalRoles = memberSkillsConfig?.vocalRoles || [];
  const defaultVoiceTypes = memberSkillsConfig?.voiceTypes ?? [...STANDARD_TESSITURAS];
  const defaultRegieRoles = useMemo(
    () => resolveEffectiveRegieRoles(memberSkillsConfig, currentGroup),
    [memberSkillsConfig, currentGroup]
  );
  const canEditRegieCatalog = Boolean(
    currentGroup && (isSuperAdmin || canManageGroups || currentGroup.ownerId === currentUser?.uid)
  );

  const [membersSubTab, setMembersSubTab] = useState<'directory' | 'org'>('directory');
  const [orgAddModalTrigger, setOrgAddModalTrigger] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [accessFilters, setAccessFilters] = useState<AccessPermission[]>([]);
  const [skillFilters, setSkillFilters] = useState<string[]>([]);
  const [teamFilters, setTeamFilters] = useState<string[]>([]);
  const [openFilterMenu, setOpenFilterMenu] = useState<'skills' | 'teams' | 'access' | null>(null);
  const filterMenusRef = useRef<HTMLDivElement | null>(null);

  // Detail & Edit modal state
  const [inspectingMember, setInspectingMember] = useState<UserProfile | null>(null);
  const [editingMember, setEditingMember] = useState<UserProfile | null>(null);
  const [draftFirstName, setDraftFirstName] = useState('');
  const [draftLastName, setDraftLastName] = useState('');
  const [draftInstruments, setDraftInstruments] = useState<string[]>([]);
  const [draftVocalRoles, setDraftVocalRoles] = useState<string[]>([]);
  const [draftRegieRoles, setDraftRegieRoles] = useState<string[]>([]);
  const [draftVocalProfile, setDraftVocalProfile] = useState<VocalProfile | null>(null);
  const [isTessituraModalOpen, setIsTessituraModalOpen] = useState(false);
  const [skillsModalTab, setSkillsModalTab] = useState<MemberSkillsModalTab | null>(null);
  const [draftTeamIds, setDraftTeamIds] = useState<string[]>([]);
  const [draftTeamRoles, setDraftTeamRoles] = useState<
    Record<string, { pole: PlanningPole; roleLabel: string }>
  >({});
  const [draftAccesses, setDraftAccesses] = useState<AccessPermission[]>([]);
  const [customInstrumentInput, setCustomInstrumentInput] = useState('');
  const [customVocalInput, setCustomVocalInput] = useState('');
  const [customRegieInput, setCustomRegieInput] = useState('');
  const [identityError, setIdentityError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // Unified Teams quick-manager modal state
  const [isTeamsModalOpen, setIsTeamsModalOpen] = useState(false);
  const [editingTeamId, setEditingTeamId] = useState<string | null>(null);
  const [teamDraftName, setTeamDraftName] = useState('');
  const [teamDraftDesc, setTeamDraftDesc] = useState('');
  const [teamDraftColor, setTeamDraftColor] = useState<MemberGroupColor>('blue');
  const [teamDraftDefaultLocation, setTeamDraftDefaultLocation] = useState('');
  const [teamDraftDefaultLocationAddress, setTeamDraftDefaultLocationAddress] = useState('');
  const [teamDraftMemberIds, setTeamDraftMemberIds] = useState<string[]>([]);
  const [teamMemberSearch, setTeamMemberSearch] = useState('');
  const [isSavingTeam, setIsSavingTeam] = useState(false);
  const [confirmDeleteTeamId, setConfirmDeleteTeamId] = useState<string | null>(null);

  const todayIso = getTodayIsoDate();

  const canManageTeams = canManagePlanning;

  const canEditMember = (member: UserProfile) =>
    Boolean(
      currentUser &&
        (member.uid === currentUser.uid || canManagePlanning || canManageGroups)
    );

  const canEditEditingMemberIdentity = Boolean(
    editingMember &&
      currentUser &&
      (editingMember.uid === currentUser.uid || canManageGroups)
  );

  const usersByUid = useMemo(() => new Map(allUsers.map(u => [u.uid, u])), [allUsers]);
  const activeUserUids = useMemo(() => new Set(allUsers.map(u => u.uid)), [allUsers]);
  const planningTeamsByUid = useMemo(() => buildPlanningTeamsByUid(planningTeams), [planningTeams]);
  const poleMetaMap = useMemo(
    () => buildPlanningPoleMetaMap(memberSkillsConfig, currentGroup),
    [memberSkillsConfig, currentGroup]
  );

  // Build dynamic list of all instruments, vocal roles, tessituras, and regie roles present across members
  const { availableInstruments, availableVocalRoles, availableTessituras, availableRegieRoles } = useMemo(() => {
    const instSet = new Set<string>();
    const vocalRoleSet = new Set<string>();
    const tessituraSet = new Set<string>();
    const regieSet = new Set<string>();
    for (const u of allUsers) {
      for (const inst of u.instruments || []) {
        if (inst.trim()) instSet.add(inst.trim());
      }
      for (const v of u.vocalRoles || []) {
        if (v.trim() && !isStandardTessitura(v)) vocalRoleSet.add(v.trim());
      }
      for (const r of u.regieRoles || []) {
        if (r.trim()) regieSet.add(r.trim());
      }
      const vt = u.vocalProfile?.voiceType?.trim();
      if (vt) tessituraSet.add(vt);
    }
    return {
      availableInstruments: Array.from(instSet).sort((a, b) => a.localeCompare(b, 'fr')),
      availableVocalRoles: Array.from(vocalRoleSet).sort((a, b) => a.localeCompare(b, 'fr')),
      availableTessituras: Array.from(tessituraSet).sort((a, b) => a.localeCompare(b, 'fr')),
      availableRegieRoles: Array.from(regieSet).sort((a, b) => a.localeCompare(b, 'fr'))
    };
  }, [allUsers]);

  // Compute upcoming scheduled slots per uid
  const upcomingServicesByUid = useMemo(() => {
    const map = new Map<string, Array<{ targetId: string; date: string; title: string; roleLabel: string }>>();
    for (const pa of planningAssignments) {
      if (!isValidIsoDate(pa.date) || pa.date < todayIso) continue;
      for (const slot of pa.slots || []) {
        if (!slot.uid) continue;
        const list = map.get(slot.uid) || [];
        list.push({
          targetId: pa.setlistId || pa.id,
          date: pa.date,
          title: pa.title,
          roleLabel: slot.roleLabel
        });
        map.set(slot.uid, list);
      }
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.date.localeCompare(b.date));
    }
    return map;
  }, [planningAssignments, todayIso]);

  // Access counts for filter tabs
  const accessCounts = useMemo(() => {
    const counts: Record<'all' | AccessPermission, number> = {
      all: allUsers.length,
      admin: 0,
      setlists: 0,
      chants: 0,
      pupitre: 0,
      regie: 0
    };
    for (const u of allUsers) {
      const accs = resolveMemberAccesses(currentGroup, u.uid, u.role, u.accesses);
      for (const key of ACCESS_ORDER) {
        if (accs.includes(key)) counts[key] += 1;
      }
    }
    return counts;
  }, [allUsers, currentGroup]);

  // Filtered & sorted members (owner / self / alphabetical)
  const filteredMembers = useMemo(() => {
    const q = searchQuery.trim();
    return allUsers
      .filter(u => {
        const accs = resolveMemberAccesses(currentGroup, u.uid, u.role, u.accesses);
        if (!matchesAnyAccessFilter(accs, accessFilters)) {
          return false;
        }
        const allSkills = [
          ...(u.instruments || []),
          ...(u.vocalRoles || []),
          ...(u.regieRoles || []),
          ...(u.vocalProfile?.voiceType ? [u.vocalProfile.voiceType] : [])
        ];
        if (!matchesAnySkillFilter(allSkills, skillFilters)) {
          return false;
        }
        const uTeams = planningTeamsByUid.get(u.uid) || [];
        if (
          !matchesAnyTeamFilter(
            uTeams.map(t => t.id),
            teamFilters
          )
        ) {
          return false;
        }
        if (q) {
          const formattedName = formatMemberDisplayName(u, '');
          const haystack = [
            formattedName,
            u.firstName,
            u.lastName,
            u.displayName,
            u.email,
            ...(u.instruments || []),
            ...(u.vocalRoles || []),
            ...(u.regieRoles || []),
            u.vocalProfile?.voiceType,
            formatVocalRangeSpan(u.vocalProfile),
            ...uTeams.map(t => t.name),
            formatAccessSummary(accs)
          ].join(' ');
          if (!includesAllTokensIgnoreAccents(haystack, q)) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => {
        if (a.uid === currentUser?.uid) return -1;
        if (b.uid === currentUser?.uid) return 1;
        return compareMembersByFirstName(a, b);
      });
  }, [
    allUsers,
    currentGroup,
    accessFilters,
    skillFilters,
    teamFilters,
    searchQuery,
    planningTeamsByUid,
    currentUser?.uid
  ]);

  const hasActiveFilter = Boolean(
    accessFilters.length > 0 ||
      skillFilters.length > 0 ||
      teamFilters.length > 0 ||
      searchQuery.trim()
  );

  const resetAllFilters = () => {
    setAccessFilters([]);
    setSkillFilters([]);
    setTeamFilters([]);
    setSearchQuery('');
    setOpenFilterMenu(null);
  };

  useEffect(() => {
    if (teamFilters.length === 0) return;
    const validIds = new Set(planningTeams.map(t => t.id));
    const pruned = teamFilters.filter(id => validIds.has(id));
    if (pruned.length !== teamFilters.length) {
      setTeamFilters(pruned);
    }
  }, [teamFilters, planningTeams]);

  // Keep inspectingMember synced with updated allUsers
  useEffect(() => {
    if (!inspectingMember) return;
    const fresh = allUsers.find(u => u.uid === inspectingMember.uid);
    if (fresh) setInspectingMember(fresh);
  }, [allUsers, inspectingMember]);

  // Escape key closes topmost overlay
  useEffect(() => {
    if (!openFilterMenu && !editingMember && !inspectingMember && !isTeamsModalOpen && !isTessituraModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (openFilterMenu) setOpenFilterMenu(null);
      else if (isTessituraModalOpen) setIsTessituraModalOpen(false);
      else if (isTeamsModalOpen) setIsTeamsModalOpen(false);
      else if (editingMember) setEditingMember(null);
      else if (inspectingMember) setInspectingMember(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openFilterMenu, editingMember, inspectingMember, isTeamsModalOpen, isTessituraModalOpen]);

  // Outside click closes active filter dropdown menu
  useEffect(() => {
    if (!openFilterMenu) return;
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      if (filterMenusRef.current && !filterMenusRef.current.contains(e.target as Node)) {
        setOpenFilterMenu(null);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
    };
  }, [openFilterMenu]);

  const openEditModal = (member: UserProfile) => {
    const parts = splitMemberNameParts(member);
    const fallbackRole = inferPrimaryMemberRoleForTeam(member, currentGroup);
    const initialRoles: Record<string, { pole: PlanningPole; roleLabel: string }> = {};
    for (const team of planningTeams) {
      const existingEntry = (team.members || []).find(m => m.uid === member.uid);
      initialRoles[team.id] = existingEntry
        ? { pole: existingEntry.pole, roleLabel: existingEntry.roleLabel || fallbackRole.roleLabel }
        : { pole: fallbackRole.pole, roleLabel: fallbackRole.roleLabel };
    }
    setEditingMember(member);
    setDraftFirstName(parts.firstName);
    setDraftLastName(parts.lastName);
    setIdentityError(null);
    setDraftInstruments(member.instruments || []);
    setDraftVocalRoles(member.vocalRoles || []);
    setDraftRegieRoles(member.regieRoles || []);
    setDraftVocalProfile(member.vocalProfile ?? null);
    setIsTessituraModalOpen(false);
    setDraftTeamIds((planningTeamsByUid.get(member.uid) || []).map(t => t.id));
    setDraftTeamRoles(initialRoles);
    setDraftAccesses(
      resolveMemberAccesses(currentGroup, member.uid, member.role, member.accesses)
    );
    setCustomInstrumentInput('');
    setCustomVocalInput('');
    setCustomRegieInput('');
  };

  const resetTeamEditorToNew = () => {
    setEditingTeamId(null);
    setTeamDraftName('');
    setTeamDraftDesc('');
    setTeamDraftColor('blue');
    setTeamDraftDefaultLocation('');
    setTeamDraftDefaultLocationAddress('');
    setTeamDraftMemberIds([]);
    setTeamMemberSearch('');
    setConfirmDeleteTeamId(null);
  };

  const loadTeamIntoEditor = (team: PlanningTeam) => {
    setEditingTeamId(team.id);
    setTeamDraftName(team.name || '');
    setTeamDraftDesc(team.description || '');
    setTeamDraftColor(normalizeMemberGroupColor(team.color));
    setTeamDraftDefaultLocation(team.defaultLocation || '');
    setTeamDraftDefaultLocationAddress(
      team.defaultLocationAddress ||
        resolvePlanningLocationAddress(team.defaultLocation, null, planningLocations) ||
        ''
    );
    const uniqueUids = Array.from(
      new Set((team.members || []).map(m => m.uid).filter(uid => activeUserUids.has(uid)))
    );
    setTeamDraftMemberIds(uniqueUids);
    setTeamMemberSearch('');
    setConfirmDeleteTeamId(null);
  };

  const openTeamsModal = (target?: PlanningTeam | 'new') => {
    setOpenFilterMenu(null);
    if (target === 'new') {
      resetTeamEditorToNew();
    } else if (target) {
      loadTeamIntoEditor(target);
    } else if (teamFilters.length > 0) {
      const filteredTeam = planningTeams.find(t => t.id === teamFilters[0]);
      if (filteredTeam) {
        loadTeamIntoEditor(filteredTeam);
      } else if (planningTeams.length > 0) {
        loadTeamIntoEditor(planningTeams[0]);
      } else {
        resetTeamEditorToNew();
      }
    } else if (planningTeams.length > 0) {
      loadTeamIntoEditor(planningTeams[0]);
    } else {
      resetTeamEditorToNew();
    }
    setIsTeamsModalOpen(true);
  };

  const singleSelectedTeam = useMemo(
    () => (teamFilters.length === 1 ? planningTeams.find(t => t.id === teamFilters[0]) || null : null),
    [teamFilters, planningTeams]
  );

  const toggleMemberInTeamDraft = (uid: string) => {
    setTeamDraftMemberIds(prev =>
      prev.includes(uid) ? prev.filter(id => id !== uid) : [...prev, uid]
    );
  };

  const handleSaveTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageTeams || isSavingTeam) return;
    const cleanName = teamDraftName.trim();
    if (!cleanName) return;

    setIsSavingTeam(true);
    try {
      const existingTeam = editingTeamId ? planningTeams.find(t => t.id === editingTeamId) : undefined;
      const nextMembers = buildPlanningTeamMembersFromUids({
        selectedUids: teamDraftMemberIds,
        existingMembers: existingTeam?.members,
        usersByUid,
        currentGroup
      });

      if (editingTeamId) {
        await updatePlanningTeam(editingTeamId, {
          name: cleanName,
          description: teamDraftDesc,
          color: teamDraftColor,
          defaultLocation: teamDraftDefaultLocation.trim() || null,
          defaultLocationAddress: teamDraftDefaultLocationAddress.trim() || null,
          members: nextMembers
        });
      } else {
        const createdId = await createPlanningTeam({
          name: cleanName,
          description: teamDraftDesc,
          color: teamDraftColor,
          defaultLocation: teamDraftDefaultLocation.trim() || null,
          defaultLocationAddress: teamDraftDefaultLocationAddress.trim() || null,
          members: nextMembers
        });
        if (createdId) {
          setEditingTeamId(createdId);
        }
      }
      setConfirmDeleteTeamId(null);
    } finally {
      setIsSavingTeam(false);
    }
  };

  const handleDeleteTeam = async (id: string) => {
    if (!canManageTeams) return;
    if (confirmDeleteTeamId !== id) {
      setConfirmDeleteTeamId(id);
      return;
    }
    await deletePlanningTeam(id);
    setConfirmDeleteTeamId(null);
    const remaining = planningTeams.filter(t => t.id !== id);
    if (remaining.length > 0) {
      loadTeamIntoEditor(remaining[0]);
    } else {
      resetTeamEditorToNew();
    }
  };

  const filteredModalMembers = useMemo(() => {
    const q = teamMemberSearch.trim();
    const sorted = [...allUsers].sort(compareMembersByFirstName);
    if (!q) return sorted;
    return sorted.filter(u => {
      const haystack = [
        formatMemberDisplayName(u, ''),
        u.firstName,
        u.lastName,
        u.displayName,
        u.email,
        ...(u.instruments || []),
        ...(u.vocalRoles || []),
        ...(u.regieRoles || []),
        u.vocalProfile?.voiceType || ''
      ].join(' ');
      return includesAllTokensIgnoreAccents(haystack, q);
    });
  }, [allUsers, teamMemberSearch]);

  const toggleItem = (list: string[], value: string): string[] => {
    const exists = list.some(item => item.toLowerCase() === value.toLowerCase());
    if (exists) return list.filter(item => item.toLowerCase() !== value.toLowerCase());
    return [...list, value];
  };

  const handleAddCustomInstrument = () => {
    const trimmed = customInstrumentInput.trim().slice(0, 80);
    if (!trimmed) return;
    if (!draftInstruments.some(i => i.toLowerCase() === trimmed.toLowerCase())) {
      setDraftInstruments(prev => [...prev, trimmed]);
    }
    setCustomInstrumentInput('');
  };

  const handleAddCustomVocal = () => {
    const trimmed = customVocalInput.trim().slice(0, 80);
    if (!trimmed) return;
    const matchedTessitura = normalizeTessituraName(trimmed);
    if (matchedTessitura) {
      setDraftVocalProfile(prev => buildManualVocalProfile(matchedTessitura, prev));
      setCustomVocalInput('');
      return;
    }
    if (!draftVocalRoles.some(v => v.toLowerCase() === trimmed.toLowerCase())) {
      setDraftVocalRoles(prev => [...prev, trimmed]);
    }
    setCustomVocalInput('');
  };

  const handleAddCustomRegie = () => {
    const trimmed = customRegieInput.trim().slice(0, 80);
    if (!trimmed) return;
    if (!draftRegieRoles.some(r => r.toLowerCase() === trimmed.toLowerCase())) {
      setDraftRegieRoles(prev => [...prev, trimmed].slice(0, MAX_MEMBER_REGIE_ROLES));
    }
    setCustomRegieInput('');
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMember || isSaving) return;
    if (canEditEditingMemberIdentity && !draftFirstName.trim() && !draftLastName.trim()) {
      setIdentityError('Veuillez saisir au moins un prénom ou un nom.');
      return;
    }
    setIdentityError(null);
    setIsSaving(true);
    try {
      await updateMemberDirectoryInfo(editingMember.uid, {
        instruments: draftInstruments,
        vocalRoles: draftVocalRoles,
        regieRoles: draftRegieRoles,
        vocalProfile: draftVocalProfile,
        ...(canEditEditingMemberIdentity
          ? {
              firstName: draftFirstName.trim(),
              lastName: draftLastName.trim()
            }
          : {})
      });
      if (canManageTeams && planningTeams.length > 0) {
        const resolvedName = canEditEditingMemberIdentity
          ? [draftFirstName.trim(), draftLastName.trim()].filter(Boolean).join(' ')
          : formatMemberDisplayName(editingMember, 'Membre');
        const wantedSet = new Set(draftTeamIds);
        const fallbackRole = inferPrimaryMemberRoleForTeam(
          {
            ...editingMember,
            instruments: draftInstruments,
            vocalRoles: draftVocalRoles,
            regieRoles: draftRegieRoles,
            vocalProfile: draftVocalProfile
          },
          currentGroup
        );
        const teamUpdates: Promise<void>[] = [];
        for (const team of planningTeams) {
          const currentMembers = team.members || [];
          const existingEntry = currentMembers.find(m => m.uid === editingMember.uid);
          const shouldBeInTeam = wantedSet.has(team.id);

          if (existingEntry && !shouldBeInTeam) {
            teamUpdates.push(
              updatePlanningTeam(team.id, {
                members: currentMembers.filter(m => m.uid !== editingMember.uid)
              })
            );
          } else if (shouldBeInTeam) {
            const roleDraft = draftTeamRoles[team.id] || fallbackRole;
            const cleanRole = roleDraft.roleLabel.trim().slice(0, 80) || fallbackRole.roleLabel;
            const changed =
              !existingEntry ||
              existingEntry.pole !== roleDraft.pole ||
              (existingEntry.roleLabel || '') !== cleanRole ||
              existingEntry.displayName !== resolvedName;
            if (changed) {
              teamUpdates.push(
                updatePlanningTeam(team.id, {
                  members: updateMemberTeamRoleEntry({
                    existingMembers: currentMembers,
                    uid: editingMember.uid,
                    displayName: resolvedName || formatMemberDisplayName(editingMember, 'Membre'),
                    nextPole: roleDraft.pole,
                    nextRoleLabel: cleanRole
                  })
                })
              );
            }
          }
        }
        if (teamUpdates.length > 0) {
          await Promise.all(teamUpdates);
        }
      }
      if (canManageGroups) {
        const currentAccesses = resolveMemberAccesses(
          currentGroup,
          editingMember.uid,
          editingMember.role,
          editingMember.accesses
        );
        const accessesChanged =
          currentAccesses.length !== draftAccesses.length ||
          currentAccesses.some(a => !draftAccesses.includes(a));
        if (accessesChanged) {
          await updateUserAccesses(editingMember.uid, draftAccesses);
        }
      }
      setEditingMember(null);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-5 text-slate-900 dark:text-[#E0E0E0]">
      {/* Compact Sub-tabs, Counter & Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center gap-1 bg-white dark:bg-[#111112] p-1 rounded-lg border border-slate-200 dark:border-[#222224] flex-wrap">
            <button
              type="button"
              onClick={() => {
                setMembersSubTab('directory');
              }}
              className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                membersSubTab === 'directory'
                  ? 'bg-[#EDF1F5] dark:bg-[#1C1C1E] text-slate-900 dark:text-white border border-slate-300 dark:border-[#333]'
                  : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Users className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              <span>Membres</span>
              <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-gray-400">
                {allUsers.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMembersSubTab('org');
                setOpenFilterMenu(null);
              }}
              className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                membersSubTab === 'org'
                  ? 'bg-[#EDF1F5] dark:bg-[#1C1C1E] text-slate-900 dark:text-white border border-slate-300 dark:border-[#333]'
                  : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <GitBranch className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              <span>Organigrammes</span>
              <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-gray-400">
                {planningTeams.length}
              </span>
            </button>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-gray-400">
            {membersSubTab === 'directory'
              ? hasActiveFilter
                ? `${filteredMembers.length} / ${allUsers.length} affiché${filteredMembers.length > 1 ? 's' : ''}`
                : `${allUsers.length} au total`
              : `${allUsers.length} membre${allUsers.length > 1 ? 's' : ''} · ${planningTeams.length} équipe${planningTeams.length > 1 ? 's' : ''}`}
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {membersSubTab === 'org' && canManageTeams && (
            <button
              type="button"
              onClick={() => openTeamsModal('new')}
              className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#111112] hover:bg-slate-100 dark:hover:bg-[#1C1C22] border border-slate-200 dark:border-[#222224] text-xs font-semibold text-slate-800 dark:text-gray-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Nouvelle équipe</span>
            </button>
          )}

          {membersSubTab === 'org' && (canManageTeams || canManageGroups || Boolean(currentGroup?.inviteCode)) && (
            <button
              type="button"
              onClick={() => setOrgAddModalTrigger(n => n + 1)}
              className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>{canManageTeams ? 'Ajouter / Inviter' : 'Inviter un membre'}</span>
            </button>
          )}

          {membersSubTab === 'directory' && currentUser && (
            <button
              type="button"
              onClick={() => {
                const me = allUsers.find(u => u.uid === currentUser.uid) || currentUser;
                openEditModal(me);
              }}
              className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Ma fiche musicale</span>
            </button>
          )}

          {canManageGroups && (
            <button
              type="button"
              onClick={() => setActiveTab('groups')}
              className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#111112] hover:bg-slate-100 dark:hover:bg-[#1C1C22] border border-slate-200 dark:border-[#222224] text-xs font-semibold text-slate-700 dark:text-gray-300 flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Settings2 className="w-3.5 h-3.5 text-slate-500 dark:text-gray-400" />
              <span>Invitations &amp; Bibliothèque</span>
            </button>
          )}
        </div>
      </div>

      {membersSubTab === 'directory' ? (
        <>

      {/* Search & Filter Toolbar */}
      <div className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl p-3 sm:p-4 space-y-2.5">
        <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
          {/* Fast Search Input */}
          <div className="relative lg:flex-1 min-w-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape' && searchQuery) {
                  e.stopPropagation();
                  setSearchQuery('');
                }
              }}
              aria-label="Rechercher un membre, un instrument ou une voix"
              placeholder="Rechercher un membre, un instrument, une voix..."
              className="w-full bg-[#F4F6F9] dark:bg-[#17171C] border border-slate-200 dark:border-[#2A2A32] rounded-lg pl-9 pr-8 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-500 focus:outline-none focus:border-blue-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                aria-label="Effacer la recherche"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div
            ref={filterMenusRef}
            className="grid grid-cols-1 sm:grid-cols-3 lg:flex lg:items-center gap-2 shrink-0"
          >
            {/* Dropdown 1: Instruments & Voice Multiselect */}
            <div className="relative lg:w-52">
              <button
                type="button"
                onClick={() => setOpenFilterMenu(m => (m === 'skills' ? null : 'skills'))}
                aria-haspopup="menu"
                aria-expanded={openFilterMenu === 'skills'}
                aria-label="Filtrer par instruments ou voix"
                className={`w-full bg-[#F4F6F9] dark:bg-[#17171C] border rounded-lg px-3 py-2 text-xs font-medium flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                  openFilterMenu === 'skills' || skillFilters.length > 0
                    ? 'border-blue-500 text-slate-900 dark:text-white'
                    : 'border-slate-200 dark:border-[#2A2A32] text-slate-800 dark:text-gray-200 hover:border-slate-300 dark:hover:border-[#3A3A46]'
                }`}
              >
                <span className="min-w-0 flex items-center gap-1.5 truncate">
                  {skillFilters.length === 0 ? (
                    <span className="truncate">Toutes compétences</span>
                  ) : skillFilters.length === 1 ? (
                    <span className="truncate">{skillFilters[0]}</span>
                  ) : (
                    <>
                      <span className="truncate">Compétences</span>
                      <span className="text-[11px] font-mono tabular-nums text-blue-600 dark:text-blue-400 shrink-0">
                        ({skillFilters.length})
                      </span>
                    </>
                  )}
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-slate-500 dark:text-gray-400 shrink-0 transition-transform duration-150 ${
                    openFilterMenu === 'skills' ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {openFilterMenu === 'skills' && (
                <div
                  role="menu"
                  aria-label="Instruments, voix et régie"
                  className="absolute left-0 right-0 lg:right-auto lg:w-72 top-full mt-1.5 z-40 bg-white dark:bg-[#141418] border border-slate-200 dark:border-[#2A2A32] rounded-xl shadow-xl overflow-hidden"
                >
                  <div className="p-1.5 border-b border-slate-200 dark:border-[#22222A]">
                    <button
                      type="button"
                      role="menuitemcheckbox"
                      aria-checked={skillFilters.length === 0}
                      onClick={() => {
                        setSkillFilters([]);
                        setOpenFilterMenu(null);
                      }}
                      className={`w-full px-2.5 py-2 rounded-lg text-left text-xs flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                        skillFilters.length === 0
                          ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-semibold'
                          : 'text-slate-700 dark:text-gray-300 hover:bg-slate-100 dark:hover:bg-[#1D1D24]'
                      }`}
                    >
                      <span className="truncate">Toutes compétences</span>
                      {skillFilters.length === 0 && <Check className="w-3.5 h-3.5 shrink-0" />}
                    </button>
                  </div>

                  <div className="max-h-64 overflow-y-auto p-1.5 space-y-2">
                    {availableInstruments.length === 0 &&
                    availableVocalRoles.length === 0 &&
                    availableTessituras.length === 0 &&
                    availableRegieRoles.length === 0 ? (
                      <div className="py-4 px-2 text-center text-[11px] text-slate-500 dark:text-gray-400">
                        Aucun instrument, rôle vocal ou rôle Régie renseigné
                      </div>
                    ) : (
                      <>
                        {availableInstruments.length > 0 && (
                          <div className="space-y-0.5">
                            <div className="px-2.5 pt-1 pb-0.5 text-[11px] font-semibold text-slate-500 dark:text-gray-400">
                              Instruments
                            </div>
                            {availableInstruments.map(inst => {
                              const active = skillFilters.some(
                                s => s.toLowerCase() === inst.toLowerCase()
                              );
                              return (
                                <button
                                  key={`inst-${inst}`}
                                  type="button"
                                  role="menuitemcheckbox"
                                  aria-checked={active}
                                  onClick={() =>
                                    setSkillFilters(prev =>
                                      toggleMultiFilterValue(
                                        prev,
                                        inst,
                                        (a, b) => a.toLowerCase() === b.toLowerCase()
                                      )
                                    )
                                  }
                                  className={`w-full px-2.5 py-2 rounded-lg text-left text-xs flex items-center gap-2.5 cursor-pointer transition-colors ${
                                    active
                                      ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-semibold'
                                      : 'text-slate-700 dark:text-gray-300 hover:bg-slate-100 dark:hover:bg-[#1D1D24]'
                                  }`}
                                >
                                  <span
                                    className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                                      active
                                        ? 'bg-blue-600 border-blue-600 text-white'
                                        : 'border-slate-300 dark:border-[#3A3A44] bg-white dark:bg-[#18181D]'
                                    }`}
                                  >
                                    {active && <Check className="w-3 h-3" />}
                                  </span>
                                  <span className="truncate">{inst}</span>
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {availableVocalRoles.length > 0 && (
                          <div className="space-y-0.5">
                            <div className="px-2.5 pt-1 pb-0.5 text-[11px] font-semibold text-slate-500 dark:text-gray-400">
                              Rôles vocaux
                            </div>
                            {availableVocalRoles.map(voc => {
                              const active = skillFilters.some(
                                s => s.toLowerCase() === voc.toLowerCase()
                              );
                              return (
                                <button
                                  key={`voc-${voc}`}
                                  type="button"
                                  role="menuitemcheckbox"
                                  aria-checked={active}
                                  onClick={() =>
                                    setSkillFilters(prev =>
                                      toggleMultiFilterValue(
                                        prev,
                                        voc,
                                        (a, b) => a.toLowerCase() === b.toLowerCase()
                                      )
                                    )
                                  }
                                  className={`w-full px-2.5 py-2 rounded-lg text-left text-xs flex items-center gap-2.5 cursor-pointer transition-colors ${
                                    active
                                      ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-semibold'
                                      : 'text-slate-700 dark:text-gray-300 hover:bg-slate-100 dark:hover:bg-[#1D1D24]'
                                  }`}
                                >
                                  <span
                                    className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                                      active
                                        ? 'bg-blue-600 border-blue-600 text-white'
                                        : 'border-slate-300 dark:border-[#3A3A44] bg-white dark:bg-[#18181D]'
                                    }`}
                                  >
                                    {active && <Check className="w-3 h-3" />}
                                  </span>
                                  <span className="truncate">{voc}</span>
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {availableTessituras.length > 0 && (
                          <div className="space-y-0.5">
                            <div className="px-2.5 pt-1 pb-0.5 text-[11px] font-semibold text-slate-500 dark:text-gray-400">
                              Tessitures
                            </div>
                            {availableTessituras.map(tess => {
                              const active = skillFilters.some(
                                s => s.toLowerCase() === tess.toLowerCase()
                              );
                              return (
                                <button
                                  key={`tess-${tess}`}
                                  type="button"
                                  role="menuitemcheckbox"
                                  aria-checked={active}
                                  onClick={() =>
                                    setSkillFilters(prev =>
                                      toggleMultiFilterValue(
                                        prev,
                                        tess,
                                        (a, b) => a.toLowerCase() === b.toLowerCase()
                                      )
                                    )
                                  }
                                  className={`w-full px-2.5 py-2 rounded-lg text-left text-xs flex items-center gap-2.5 cursor-pointer transition-colors ${
                                    active
                                      ? 'bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 font-semibold'
                                      : 'text-slate-700 dark:text-gray-300 hover:bg-slate-100 dark:hover:bg-[#1D1D24]'
                                  }`}
                                >
                                  <span
                                    className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                                      active
                                        ? 'bg-purple-600 border-purple-600 text-white'
                                        : 'border-slate-300 dark:border-[#3A3A44] bg-white dark:bg-[#18181D]'
                                    }`}
                                  >
                                    {active && <Check className="w-3 h-3" />}
                                  </span>
                                  <span className="truncate">{tess}</span>
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {availableRegieRoles.length > 0 && (
                          <div className="space-y-0.5">
                            <div className="px-2.5 pt-1 pb-0.5 text-[11px] font-semibold text-slate-500 dark:text-gray-400">
                              Régie
                            </div>
                            {availableRegieRoles.map(regie => {
                              const active = skillFilters.some(
                                s => s.toLowerCase() === regie.toLowerCase()
                              );
                              return (
                                <button
                                  key={`regie-${regie}`}
                                  type="button"
                                  role="menuitemcheckbox"
                                  aria-checked={active}
                                  onClick={() =>
                                    setSkillFilters(prev =>
                                      toggleMultiFilterValue(
                                        prev,
                                        regie,
                                        (a, b) => a.toLowerCase() === b.toLowerCase()
                                      )
                                    )
                                  }
                                  className={`w-full px-2.5 py-2 rounded-lg text-left text-xs flex items-center gap-2.5 cursor-pointer transition-colors ${
                                    active
                                      ? 'bg-cyan-50 dark:bg-cyan-950/40 text-cyan-700 dark:text-cyan-300 font-semibold'
                                      : 'text-slate-700 dark:text-gray-300 hover:bg-slate-100 dark:hover:bg-[#1D1D24]'
                                  }`}
                                >
                                  <span
                                    className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                                      active
                                        ? 'bg-cyan-600 border-cyan-600 text-white'
                                        : 'border-slate-300 dark:border-[#3A3A44] bg-white dark:bg-[#18181D]'
                                    }`}
                                  >
                                    {active && <Check className="w-3 h-3" />}
                                  </span>
                                  <span className="truncate">{regie}</span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Dropdown 2: Teams Multiselect + Inline Edit / Manage */}
            {(planningTeams.length > 0 || canManageTeams) && (
              <div className="relative lg:w-52">
                <button
                  type="button"
                  onClick={() => setOpenFilterMenu(m => (m === 'teams' ? null : 'teams'))}
                  aria-haspopup="menu"
                  aria-expanded={openFilterMenu === 'teams'}
                  aria-label="Filtrer ou gérer les équipes"
                  className={`w-full bg-[#F4F6F9] dark:bg-[#17171C] border rounded-lg px-3 py-2 text-xs font-medium flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                    openFilterMenu === 'teams' || teamFilters.length > 0
                      ? 'border-blue-500 text-slate-900 dark:text-white'
                      : 'border-slate-200 dark:border-[#2A2A32] text-slate-800 dark:text-gray-200 hover:border-slate-300 dark:hover:border-[#3A3A46]'
                  }`}
                >
                  <span className="min-w-0 flex items-center gap-2 truncate">
                    {singleSelectedTeam ? (
                      <>
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            MEMBER_GROUP_COLORS[normalizeMemberGroupColor(singleSelectedTeam.color)]
                              .dotClass
                          }`}
                        />
                        <span className="truncate">{singleSelectedTeam.name}</span>
                        <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-gray-400 shrink-0">
                          ({countActiveMembersInTeam(singleSelectedTeam, activeUserUids)})
                        </span>
                      </>
                    ) : teamFilters.length > 1 ? (
                      <>
                        <span className="truncate">Équipes</span>
                        <span className="text-[11px] font-mono tabular-nums text-blue-600 dark:text-blue-400 shrink-0">
                          ({teamFilters.length})
                        </span>
                      </>
                    ) : (
                      <span className="truncate">Toutes les équipes</span>
                    )}
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-slate-500 dark:text-gray-400 shrink-0 transition-transform duration-150 ${
                      openFilterMenu === 'teams' ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {openFilterMenu === 'teams' && (
                  <div
                    role="menu"
                    aria-label="Équipes"
                    className="absolute right-0 left-0 lg:left-auto lg:w-72 top-full mt-1.5 z-40 bg-white dark:bg-[#141418] border border-slate-200 dark:border-[#2A2A32] rounded-xl shadow-xl overflow-hidden"
                  >
                    <div className="p-1.5 border-b border-slate-200 dark:border-[#22222A]">
                      <button
                        type="button"
                        role="menuitemcheckbox"
                        aria-checked={teamFilters.length === 0}
                        onClick={() => {
                          setTeamFilters([]);
                          setOpenFilterMenu(null);
                        }}
                        className={`w-full px-2.5 py-2 rounded-lg text-left text-xs flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                          teamFilters.length === 0
                            ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-semibold'
                            : 'text-slate-700 dark:text-gray-300 hover:bg-slate-100 dark:hover:bg-[#1D1D24]'
                        }`}
                      >
                        <span className="truncate">Toutes les équipes</span>
                        {teamFilters.length === 0 && <Check className="w-3.5 h-3.5 shrink-0" />}
                      </button>
                    </div>

                    <div className="max-h-60 overflow-y-auto p-1.5 space-y-0.5">
                      {planningTeams.length === 0 ? (
                        <div className="py-4 px-2 text-center text-[11px] text-slate-500 dark:text-gray-400">
                          Aucune équipe créée
                        </div>
                      ) : (
                        planningTeams.map(team => {
                          const count = countActiveMembersInTeam(team, activeUserUids);
                          const colorMeta = MEMBER_GROUP_COLORS[normalizeMemberGroupColor(team.color)];
                          const active = teamFilters.includes(team.id);
                          return (
                            <div key={team.id} className="flex items-center gap-1">
                              <button
                                type="button"
                                role="menuitemcheckbox"
                                aria-checked={active}
                                onClick={() =>
                                  setTeamFilters(prev => toggleMultiFilterValue(prev, team.id))
                                }
                                className={`flex-1 min-w-0 px-2.5 py-2 rounded-lg text-left text-xs flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                                  active
                                    ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-semibold'
                                    : 'text-slate-700 dark:text-gray-300 hover:bg-slate-100 dark:hover:bg-[#1D1D24]'
                                }`}
                              >
                                <span className="min-w-0 flex items-center gap-2 truncate">
                                  <span
                                    className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                                      active
                                        ? 'bg-blue-600 border-blue-600 text-white'
                                        : 'border-slate-300 dark:border-[#3A3A44] bg-white dark:bg-[#18181D]'
                                    }`}
                                  >
                                    {active && <Check className="w-3 h-3" />}
                                  </span>
                                  <span className={`w-2 h-2 rounded-full shrink-0 ${colorMeta.dotClass}`} />
                                  <span className="truncate">{team.name}</span>
                                </span>
                                <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-gray-400 shrink-0">
                                  {count}
                                </span>
                              </button>

                              {canManageTeams && (
                                <button
                                  type="button"
                                  onClick={() => openTeamsModal(team)}
                                  aria-label={`Modifier l’équipe ${team.name}`}
                                  title="Modifier l’équipe"
                                  className="p-2 rounded-lg text-slate-500 dark:text-gray-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-[#1D1D24] cursor-pointer shrink-0 transition-colors"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>

                    {canManageTeams && (
                      <div className="p-1.5 border-t border-slate-200 dark:border-[#22222A] bg-[#F8FAFC] dark:bg-[#101014] flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openTeamsModal('new')}
                          className="flex-1 px-2.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5 shrink-0" />
                          <span>Créer</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openTeamsModal()}
                          className="flex-1 px-2.5 py-2 rounded-lg bg-white dark:bg-[#18181D] hover:bg-slate-100 dark:hover:bg-[#22222A] border border-slate-200 dark:border-[#2A2A32] text-xs font-semibold text-slate-700 dark:text-gray-200 flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
                        >
                          <Settings2 className="w-3.5 h-3.5 shrink-0" />
                          <span>Gérer</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Dropdown 3: Access Multiselect */}
            <div className="relative lg:w-48">
              <button
                type="button"
                onClick={() => setOpenFilterMenu(m => (m === 'access' ? null : 'access'))}
                aria-haspopup="menu"
                aria-expanded={openFilterMenu === 'access'}
                aria-label="Filtrer par accès"
                className={`w-full bg-[#F4F6F9] dark:bg-[#17171C] border rounded-lg px-3 py-2 text-xs font-medium flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                  openFilterMenu === 'access' || accessFilters.length > 0
                    ? 'border-blue-500 text-slate-900 dark:text-white'
                    : 'border-slate-200 dark:border-[#2A2A32] text-slate-800 dark:text-gray-200 hover:border-slate-300 dark:hover:border-[#3A3A46]'
                }`}
              >
                <span className="min-w-0 flex items-center gap-1.5 truncate">
                  {accessFilters.length === 0 ? (
                    <span className="truncate">Tous les accès</span>
                  ) : accessFilters.length === 1 ? (
                    <>
                      <span className="truncate">{ACCESS_DEFINITIONS[accessFilters[0]].shortLabel}</span>
                      <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-gray-400 shrink-0">
                        ({accessCounts[accessFilters[0]]})
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="truncate">Accès</span>
                      <span className="text-[11px] font-mono tabular-nums text-blue-600 dark:text-blue-400 shrink-0">
                        ({accessFilters.length})
                      </span>
                    </>
                  )}
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-slate-500 dark:text-gray-400 shrink-0 transition-transform duration-150 ${
                    openFilterMenu === 'access' ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {openFilterMenu === 'access' && (
                <div
                  role="menu"
                  aria-label="Accès"
                  className="absolute right-0 left-0 lg:left-auto lg:w-64 top-full mt-1.5 z-40 bg-white dark:bg-[#141418] border border-slate-200 dark:border-[#2A2A32] rounded-xl shadow-xl overflow-hidden"
                >
                  <div className="p-1.5 border-b border-slate-200 dark:border-[#22222A]">
                    <button
                      type="button"
                      role="menuitemcheckbox"
                      aria-checked={accessFilters.length === 0}
                      onClick={() => {
                        setAccessFilters([]);
                        setOpenFilterMenu(null);
                      }}
                      className={`w-full px-2.5 py-2 rounded-lg text-left text-xs flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                        accessFilters.length === 0
                          ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-semibold'
                          : 'text-slate-700 dark:text-gray-300 hover:bg-slate-100 dark:hover:bg-[#1D1D24]'
                      }`}
                    >
                      <span className="truncate">Tous les accès</span>
                      <span className="flex items-center gap-1.5 shrink-0">
                        <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-gray-400">
                          {accessCounts.all}
                        </span>
                        {accessFilters.length === 0 && <Check className="w-3.5 h-3.5 shrink-0" />}
                      </span>
                    </button>
                  </div>

                  <div className="max-h-64 overflow-y-auto p-1.5 space-y-0.5">
                    {ACCESS_ORDER.map(acc => {
                      const meta = ACCESS_DEFINITIONS[acc];
                      const active = accessFilters.includes(acc);
                      return (
                        <button
                          key={acc}
                          type="button"
                          role="menuitemcheckbox"
                          aria-checked={active}
                          onClick={() =>
                            setAccessFilters(prev => toggleMultiFilterValue(prev, acc))
                          }
                          className={`w-full px-2.5 py-2 rounded-lg text-left text-xs flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                            active
                              ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-semibold'
                              : 'text-slate-700 dark:text-gray-300 hover:bg-slate-100 dark:hover:bg-[#1D1D24]'
                          }`}
                        >
                          <span className="min-w-0 flex items-center gap-2.5 truncate">
                            <span
                              className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                                active
                                  ? 'bg-blue-600 border-blue-600 text-white'
                                  : 'border-slate-300 dark:border-[#3A3A44] bg-white dark:bg-[#18181D]'
                              }`}
                            >
                              {active && <Check className="w-3 h-3" />}
                            </span>
                            <span className="truncate">{meta.shortLabel}</span>
                          </span>
                          <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-gray-400 shrink-0">
                            {accessCounts[acc]}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {hasActiveFilter && (
          <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-[#1E1E24]">
            <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-gray-400">
              {filteredMembers.length} résultat{filteredMembers.length > 1 ? 's' : ''}
            </span>
            <button
              type="button"
              onClick={resetAllFilters}
              className="px-2 py-1 rounded-md text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer whitespace-nowrap"
            >
              Réinitialiser les filtres
            </button>
          </div>
        )}
      </div>

      {/* Trombinoscope Grid */}
      {filteredMembers.length === 0 ? (
        <div className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl p-10 text-center space-y-2.5">
          <Users className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-sm font-semibold text-slate-800 dark:text-gray-200">
            Aucun membre trouvé
          </p>
          <p className="text-xs text-slate-500 dark:text-gray-400">
            Ajustez la recherche ou les filtres d’accès pour afficher les membres de la bibliothèque.
          </p>
          {hasActiveFilter && (
            <button
              type="button"
              onClick={resetAllFilters}
              className="mt-1 px-3 py-1.5 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#252529] border border-slate-300 dark:border-[#333] text-xs font-semibold text-slate-800 dark:text-gray-200 cursor-pointer"
            >
              Réinitialiser les filtres
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filteredMembers.map((member, index) => {
            const accesses = resolveMemberAccesses(
              currentGroup,
              member.uid,
              member.role,
              member.accesses
            );
            const isOwner = Boolean(currentGroup?.ownerId && currentGroup.ownerId === member.uid);
            const isSelf = currentUser?.uid === member.uid;
            const instruments = member.instruments || [];
            const vocalRoles = member.vocalRoles || [];
            const regieRoles = member.regieRoles || [];
            const memberTeamsList = planningTeamsByUid.get(member.uid) || [];
            const upcoming = upcomingServicesByUid.get(member.uid) || [];
            const editable = canEditMember(member);

            return (
              <div
                key={`${member.uid}-${index}`}
                onClick={() => setInspectingMember(member)}
                className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] hover:border-blue-500/40 rounded-xl p-4 flex flex-col justify-between gap-3.5 transition-colors cursor-pointer group"
              >
                <div className="space-y-3">
                  {/* Trombinoscope Top: Portrait + Name + Unboxed Access Line */}
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-center gap-3 min-w-0">
                      <UserAvatar
                        displayName={formatMemberDisplayName(member, 'Membre')}
                        sizeClass="w-12 h-12 text-base"
                        iconClass="w-5 h-5"
                        fallbackClassName="bg-[#EDF1F5] dark:bg-[#1C1C22] text-slate-700 dark:text-gray-200 border border-slate-300 dark:border-[#32323A]"
                      />
                      <div className="min-w-0">
                        <h2 className="text-sm font-bold text-slate-900 dark:text-white truncate group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                          {formatMemberDisplayName(member, 'Membre')}
                          {isSelf && (
                            <span className="ml-1.5 text-xs font-medium text-blue-600 dark:text-blue-400">
                              (Moi)
                            </span>
                          )}
                        </h2>
                        <div className="text-[11px] text-slate-500 dark:text-gray-400 truncate mt-0.5">
                          {isOwner
                            ? 'Propriétaire · Admin'
                            : accesses.map(a => ACCESS_DEFINITIONS[a].shortLabel).join(' · ')}
                        </div>
                      </div>
                    </div>

                    {editable && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openEditModal(member);
                        }}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1C1C22] cursor-pointer shrink-0"
                        title="Modifier la fiche"
                        aria-label={`Modifier la fiche de ${formatMemberDisplayName(member, 'Membre')}`}
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Instruments & Voices */}
                  <div className="space-y-1.5 text-xs">
                    <div className="flex items-start gap-2">
                      <Music2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                      <div className="min-w-0 text-slate-700 dark:text-gray-300">
                        {instruments.length > 0 ? (
                          instruments.join(' · ')
                        ) : (
                          <span className="text-slate-400 dark:text-gray-500">
                            Aucun instrument renseigné
                          </span>
                        )}
                      </div>
                    </div>

                    {(vocalRoles.length > 0 || member.vocalProfile) && (
                      <div className="flex items-start gap-2">
                        <Mic2 className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400 shrink-0 mt-0.5" />
                        <div className="min-w-0 text-slate-700 dark:text-gray-300 space-y-0.5">
                          {vocalRoles.length > 0 && (
                            <div className="truncate">
                              <span className="text-slate-500 dark:text-gray-400">Rôles : </span>
                              {vocalRoles.join(' · ')}
                            </div>
                          )}
                          {member.vocalProfile && (
                            <div className="text-[11px] text-slate-600 dark:text-gray-400 font-mono tabular-nums truncate">
                              <span className="font-sans text-slate-500 dark:text-gray-400">Tessiture : </span>
                              {formatVocalProfileSummary(member.vocalProfile)}
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    {regieRoles.length > 0 && (
                      <div className="flex items-start gap-2">
                        <Monitor className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400 shrink-0 mt-0.5" />
                        <div className="min-w-0 text-slate-700 dark:text-gray-300 truncate">
                          <span className="text-slate-500 dark:text-gray-400">Régie : </span>
                          {regieRoles.join(' · ')}
                        </div>
                      </div>
                    )}

                    {memberTeamsList.length > 0 && (
                      <div className="flex items-start gap-2">
                        <Layers className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                        <div className="min-w-0 text-slate-600 dark:text-gray-400 font-medium">
                          {memberTeamsList.map(t => t.name).join(' · ')}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Footer: Next service / email */}
                <div className="pt-2.5 border-t border-slate-200 dark:border-[#202026] flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-gray-400">
                  <span className="truncate font-mono">
                    {member.email || '—'}
                  </span>
                  {upcoming.length > 0 && (
                    <span className="shrink-0 font-semibold text-blue-600 dark:text-blue-400 tabular-nums">
                      {formatPlanningDateFr(upcoming[0].date)}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
        </>
      ) : (
        <MembersOrgChart
          allUsers={allUsers}
          currentUser={currentUser}
          currentGroup={currentGroup}
          planningTeams={planningTeams}
          planningLocations={planningLocations}
          memberSkillsConfig={memberSkillsConfig}
          canManageTeams={canManageTeams}
          canEditMember={canEditMember}
          addModalTrigger={orgAddModalTrigger}
          onInspectMember={(member) => setInspectingMember(member)}
          onEditMember={(member) => openEditModal(member)}
          onEditTeam={(team) => openTeamsModal(team)}
          onDeleteTeam={deletePlanningTeam}
          onUpdatePlanningTeam={updatePlanningTeam}
          onCreatePlanningTeam={createPlanningTeam}
        />
      )}

      {/* ==================== MODAL: MEMBER DETAIL (TROMBINOSCOPE CARD) ==================== */}
      <AnimatePresence>
        {inspectingMember && (
          <motion.div
            {...MODAL_BACKDROP_MOTION}
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setInspectingMember(null)}
          >
            <motion.div
              {...MODAL_PANEL_MOTION}
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl w-full max-w-lg max-h-[90vh] flex flex-col shadow-2xl overflow-hidden"
            >
              {/* Header */}
              <div className="p-5 border-b border-slate-200 dark:border-[#222224] flex items-start justify-between gap-3">
                <div className="flex items-center gap-3.5 min-w-0">
                  <UserAvatar
                    displayName={formatMemberDisplayName(inspectingMember, 'Membre')}
                    sizeClass="w-16 h-16 text-xl"
                    iconClass="w-6 h-6"
                    fallbackClassName="bg-[#EDF1F5] dark:bg-[#1C1C22] text-slate-700 dark:text-gray-200 border border-slate-300 dark:border-[#32323A]"
                  />
                  <div className="min-w-0 space-y-0.5">
                    <h2 className="text-base font-bold text-slate-900 dark:text-white truncate">
                      {formatMemberDisplayName(inspectingMember, 'Membre')}
                      {currentUser?.uid === inspectingMember.uid && (
                        <span className="ml-1.5 text-xs font-medium text-blue-600 dark:text-blue-400">
                          (Moi)
                        </span>
                      )}
                    </h2>
                    {inspectingMember.email && (
                      <div className="text-xs text-slate-500 dark:text-gray-400 flex items-center gap-1.5 truncate font-mono">
                        <Mail className="w-3 h-3 shrink-0" />
                        <span className="truncate">{inspectingMember.email}</span>
                      </div>
                    )}
                    <div className="text-xs text-slate-600 dark:text-gray-400">
                      {currentGroup?.ownerId === inspectingMember.uid
                        ? 'Propriétaire · Admin'
                        : formatAccessSummary(
                            resolveMemberAccesses(
                              currentGroup,
                              inspectingMember.uid,
                              inspectingMember.role,
                              inspectingMember.accesses
                            )
                          )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {canEditMember(inspectingMember) && (
                    <button
                      type="button"
                      onClick={() => openEditModal(inspectingMember)}
                      className="px-2.5 py-1.5 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#252529] border border-slate-300 dark:border-[#333] text-xs font-semibold text-slate-800 dark:text-gray-200 flex items-center gap-1.5 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Modifier</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setInspectingMember(null)}
                    className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                    aria-label="Fermer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Body */}
              <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
                {/* Instruments */}
                <div className="space-y-1">
                  <div className="font-semibold text-slate-700 dark:text-gray-300 flex items-center gap-1.5">
                    <Music2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    <span>Instruments joués</span>
                  </div>
                  <div className="text-slate-700 dark:text-gray-300">
                    {inspectingMember.instruments && inspectingMember.instruments.length > 0 ? (
                      inspectingMember.instruments.join(' · ')
                    ) : (
                      <span className="text-slate-400 dark:text-gray-500">
                        Aucun instrument renseigné
                      </span>
                    )}
                  </div>
                </div>

                {/* Vocal Roles & Tessitura */}
                <div className="space-y-1.5">
                  <div className="font-semibold text-slate-700 dark:text-gray-300 flex items-center gap-1.5">
                    <Mic2 className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                    <span>Vocaliste</span>
                  </div>
                  <div className="text-slate-700 dark:text-gray-300 space-y-1">
                    <div>
                      <span className="text-slate-500 dark:text-gray-400">Rôles vocaux : </span>
                      {inspectingMember.vocalRoles && inspectingMember.vocalRoles.length > 0 ? (
                        inspectingMember.vocalRoles.join(' · ')
                      ) : (
                        <span className="text-slate-400 dark:text-gray-500">
                          Non renseigné
                        </span>
                      )}
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-gray-400">Tessiture : </span>
                      {inspectingMember.vocalProfile ? (
                        <span className="font-mono tabular-nums">
                          {formatVocalProfileSummary(inspectingMember.vocalProfile)}
                        </span>
                      ) : (
                        <span className="text-slate-400 dark:text-gray-500">
                          Non renseignée
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Régie Roles */}
                <div className="space-y-1">
                  <div className="font-semibold text-slate-700 dark:text-gray-300 flex items-center gap-1.5">
                    <Monitor className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                    <span>Régie</span>
                  </div>
                  <div className="text-slate-700 dark:text-gray-300">
                    {inspectingMember.regieRoles && inspectingMember.regieRoles.length > 0 ? (
                      inspectingMember.regieRoles.join(' · ')
                    ) : (
                      <span className="text-slate-400 dark:text-gray-500">
                        Aucun rôle Régie renseigné
                      </span>
                    )}
                  </div>
                </div>

                {/* Member Teams */}
                <div className="space-y-1">
                  <div className="font-semibold text-slate-700 dark:text-gray-300 flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>Équipes</span>
                  </div>
                  <div className="text-slate-700 dark:text-gray-300">
                    {(() => {
                      const assignedTeams = planningTeamsByUid.get(inspectingMember.uid) || [];
                      if (assignedTeams.length === 0) {
                        return (
                          <span className="text-slate-400 dark:text-gray-500">
                            Aucune équipe attribuée
                          </span>
                        );
                      }
                      return assignedTeams.map(t => t.name).join(' · ');
                    })()}
                  </div>
                </div>

                {/* Admin quick access editor */}
                {canManageGroups && (
                  <div className="pt-3 border-t border-slate-200 dark:border-[#222224] space-y-2">
                    <div className="font-semibold text-slate-700 dark:text-gray-300 flex items-center gap-1.5">
                      <Shield className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                      <span>Accès bibliothèque</span>
                    </div>
                    {(() => {
                      const isOwner = Boolean(
                        currentGroup?.ownerId && currentGroup.ownerId === inspectingMember.uid
                      );
                      const memberAccs = resolveMemberAccesses(
                        currentGroup,
                        inspectingMember.uid,
                        inspectingMember.role,
                        inspectingMember.accesses
                      );
                      return (
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {ACCESS_ORDER.map(acc => {
                            const active = memberAccs.includes(acc);
                            return (
                              <button
                                key={acc}
                                type="button"
                                disabled={isOwner}
                                onClick={() =>
                                  updateUserAccesses(
                                    inspectingMember.uid,
                                    toggleAccessInList(memberAccs, acc, isOwner)
                                  )
                                }
                                className={`px-2.5 py-1 rounded-md border text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                                  active
                                    ? 'bg-blue-600 text-white border-blue-500'
                                    : 'bg-[#F4F6F9] dark:bg-[#17171C] border-slate-200 dark:border-[#2A2A32] text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                                }`}
                              >
                                {ACCESS_DEFINITIONS[acc].shortLabel}
                              </button>
                            );
                          })}
                        </div>
                      );
                    })()}
                  </div>
                )}

                {/* Upcoming scheduled dates */}
                <div className="pt-3 border-t border-slate-200 dark:border-[#222224] space-y-2">
                  <div className="font-semibold text-slate-700 dark:text-gray-300 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>Prochains services</span>
                  </div>
                  {(() => {
                    const upcoming = upcomingServicesByUid.get(inspectingMember.uid) || [];
                    if (upcoming.length === 0) {
                      return (
                        <div className="text-slate-400 dark:text-gray-500">
                          Aucune affectation à venir.
                        </div>
                      );
                    }
                    return (
                      <div className="divide-y divide-slate-200 dark:divide-[#202026] border border-slate-200 dark:border-[#242429] rounded-lg">
                        {upcoming.slice(0, 6).map((item, idx) => (
                          <button
                            key={`${item.targetId}-${idx}`}
                            type="button"
                            onClick={() => {
                              setSelectedPlanningTargetId(item.targetId);
                              setInspectingMember(null);
                              setActiveTab('planning');
                            }}
                            className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-slate-50 dark:hover:bg-[#18181D] cursor-pointer"
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-900 dark:text-white truncate">
                                {item.title}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-gray-400">
                                {item.roleLabel}
                              </div>
                            </div>
                            <span className="text-[11px] font-medium text-blue-600 dark:text-blue-400 tabular-nums shrink-0">
                              {formatPlanningDateFr(item.date)}
                            </span>
                          </button>
                        ))}
                      </div>
                    );
                  })()}
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ==================== MODAL: EDIT MEMBER INSTRUMENTS & VOICES ==================== */}
      <AnimatePresence>
        {editingMember && (
          <motion.div
            {...MODAL_BACKDROP_MOTION}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setEditingMember(null)}
          >
            <motion.div
              {...MODAL_PANEL_MOTION}
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl w-full max-w-lg max-h-[90vh] flex flex-col shadow-2xl overflow-hidden"
            >
              <div className="p-4 border-b border-slate-200 dark:border-[#222224] flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  Fiche de {formatMemberDisplayName(editingMember, 'Membre')}
                </h3>
                <button
                  type="button"
                  onClick={() => setEditingMember(null)}
                  className="text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveProfile} className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
                {canEditEditingMemberIdentity && (
                  <div className="space-y-2 pb-3 border-b border-slate-200 dark:border-[#222224]">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="space-y-1">
                        <label
                          htmlFor="member-edit-firstname"
                          className="block font-semibold text-slate-700 dark:text-gray-300"
                        >
                          Prénom
                        </label>
                        <input
                          id="member-edit-firstname"
                          type="text"
                          value={draftFirstName}
                          onChange={(e) => {
                            setDraftFirstName(e.target.value);
                            if (identityError) setIdentityError(null);
                          }}
                          placeholder="Prénom"
                          maxLength={80}
                          className="w-full bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                        />
                      </div>
                      <div className="space-y-1">
                        <label
                          htmlFor="member-edit-lastname"
                          className="block font-semibold text-slate-700 dark:text-gray-300"
                        >
                          Nom de famille
                        </label>
                        <input
                          id="member-edit-lastname"
                          type="text"
                          value={draftLastName}
                          onChange={(e) => {
                            setDraftLastName(e.target.value);
                            if (identityError) setIdentityError(null);
                          }}
                          placeholder="NOM"
                          maxLength={80}
                          className="w-full bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white uppercase focus:outline-none focus:border-blue-500"
                        />
                      </div>
                    </div>
                    {identityError && (
                      <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
                        {identityError}
                      </p>
                    )}
                  </div>
                )}

                {/* Instruments multi-selection */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <label className="font-semibold text-slate-700 dark:text-gray-300 flex items-center gap-1.5">
                      <Music2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                      <span>Instruments joués (sélection multiple)</span>
                    </label>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-gray-400">
                        {draftInstruments.length} sélectionné{draftInstruments.length > 1 ? 's' : ''}
                      </span>
                      <SuperAdminEditBadgeButton
                        isSuperAdmin={isSuperAdmin}
                        onClick={() => setSkillsModalTab('instruments')}
                        label="Admin Suprême · Gérer"
                        title="Modifier la liste globale des instruments (Admin Suprême)"
                      />
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {Array.from(new Set([...defaultInstruments, ...draftInstruments])).map(inst => {
                      const active = draftInstruments.some(
                        i => i.toLowerCase() === inst.toLowerCase()
                      );
                      return (
                        <button
                          key={inst}
                          type="button"
                          onClick={() => setDraftInstruments(prev => toggleItem(prev, inst))}
                          className={`px-2.5 py-1 rounded-md border font-medium transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                            active
                              ? 'bg-blue-600 text-white border-blue-500'
                              : 'bg-[#F4F6F9] dark:bg-[#17171C] border-slate-200 dark:border-[#2A2A32] text-slate-700 dark:text-gray-300 hover:border-slate-400'
                          }`}
                        >
                          {active && <Check className="w-3 h-3 shrink-0" />}
                          <span>{inst}</span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={customInstrumentInput}
                      onChange={(e) => setCustomInstrumentInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddCustomInstrument();
                        }
                      }}
                      placeholder="Autre instrument (ex: Accordéon, Flûte)..."
                      maxLength={80}
                      className="flex-1 bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                    />
                    <button
                      type="button"
                      onClick={handleAddCustomInstrument}
                      className="px-2.5 py-1.5 rounded-md bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#252529] border border-slate-300 dark:border-[#333] text-slate-800 dark:text-gray-200 font-semibold cursor-pointer flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Ajouter</span>
                    </button>
                  </div>
                </div>

                {/* Vocal Roles (multi) & Tessitura (single) */}
                <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-[#222224]">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <label className="font-semibold text-slate-700 dark:text-gray-300 flex items-center gap-1.5">
                      <Mic2 className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                      <span>Rôles vocaux (cumulables)</span>
                    </label>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-gray-400">
                        {draftVocalRoles.length} sélectionné{draftVocalRoles.length > 1 ? 's' : ''}
                      </span>
                      <SuperAdminEditBadgeButton
                        isSuperAdmin={isSuperAdmin}
                        onClick={() => setSkillsModalTab('vocalRoles')}
                        label="Admin Suprême · Gérer"
                        title="Modifier la liste globale des voix (Admin Suprême)"
                      />
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {Array.from(
                      new Set(
                        [...defaultVocalRoles, ...draftVocalRoles].filter(
                          v => !isStandardTessitura(v)
                        )
                      )
                    ).map(voc => {
                      const active = draftVocalRoles.some(
                        v => v.toLowerCase() === voc.toLowerCase()
                      );
                      return (
                        <button
                          key={voc}
                          type="button"
                          onClick={() => setDraftVocalRoles(prev => toggleItem(prev, voc))}
                          className={`px-2.5 py-1 rounded-md border font-medium transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                            active
                              ? 'bg-purple-600 text-white border-purple-500'
                              : 'bg-[#F4F6F9] dark:bg-[#17171C] border-slate-200 dark:border-[#2A2A32] text-slate-700 dark:text-gray-300 hover:border-slate-400'
                          }`}
                        >
                          {active && <Check className="w-3 h-3 shrink-0" />}
                          <span>{voc}</span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={customVocalInput}
                      onChange={(e) => setCustomVocalInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddCustomVocal();
                        }
                      }}
                      placeholder="Autre rôle vocal (ex: 2e voix, Harmonies)..."
                      maxLength={80}
                      className="flex-1 bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                    />
                    <button
                      type="button"
                      onClick={handleAddCustomVocal}
                      className="px-2.5 py-1.5 rounded-md bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#252529] border border-slate-300 dark:border-[#333] text-slate-800 dark:text-gray-200 font-semibold cursor-pointer flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Ajouter</span>
                    </button>
                  </div>

                  {/* Single-select Tessiture + Vocal Range Finder */}
                  <div className="pt-2.5 mt-1 border-t border-slate-200/80 dark:border-[#222224] space-y-2.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="font-semibold text-slate-700 dark:text-gray-300">
                        Tessiture (choix unique)
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-gray-400">
                          {draftVocalProfile?.voiceType || 'Non définie'}
                        </span>
                        <SuperAdminEditBadgeButton
                          isSuperAdmin={isSuperAdmin}
                          onClick={() => setSkillsModalTab('voiceTypes')}
                          label="Admin Suprême · Gérer"
                          title="Modifier la liste globale des types de voix (Admin Suprême)"
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      {Array.from(
                        new Set([
                          ...defaultVoiceTypes,
                          ...(draftVocalProfile?.voiceType ? [draftVocalProfile.voiceType] : [])
                        ])
                      ).map(tess => {
                        const active =
                          draftVocalProfile?.voiceType?.toLowerCase() === tess.toLowerCase();
                        return (
                          <button
                            key={tess}
                            type="button"
                            onClick={() =>
                              setDraftVocalProfile(prev =>
                                active ? null : buildManualVocalProfile(tess, prev)
                              )
                            }
                            className={`px-2.5 py-1 rounded-md border font-medium transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                              active
                                ? 'bg-indigo-600 text-white border-indigo-500'
                                : 'bg-[#F4F6F9] dark:bg-[#17171C] border-slate-200 dark:border-[#2A2A32] text-slate-700 dark:text-gray-300 hover:border-slate-400'
                            }`}
                          >
                            {active && <Check className="w-3 h-3 shrink-0" />}
                            <span>{tess}</span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="min-w-0">
                        {draftVocalProfile ? (
                          <div className="text-[11px] text-slate-600 dark:text-gray-400 font-mono tabular-nums">
                            {formatVocalProfileSummary(draftVocalProfile)}
                          </div>
                        ) : (
                          <div className="text-[11px] text-slate-500 dark:text-gray-400">
                            Sélectionnez une tessiture ou testez votre voix au piano / micro
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {draftVocalProfile && (
                          <button
                            type="button"
                            onClick={() => setDraftVocalProfile(null)}
                            className="p-1.5 rounded-md bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-rose-500/15 border border-slate-300 dark:border-[#333] text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                            title="Effacer la tessiture"
                            aria-label="Effacer la tessiture"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setIsTessituraModalOpen(true)}
                          className="px-2.5 py-1.5 rounded-md bg-purple-600 hover:bg-purple-500 text-white font-semibold cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <Mic2 className="w-3.5 h-3.5 shrink-0" />
                          <span>{draftVocalProfile ? 'Tester / Modifier' : 'Trouver sa tessiture'}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Régie Roles (multi) */}
                <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-[#222224]">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <label className="font-semibold text-slate-700 dark:text-gray-300 flex items-center gap-1.5">
                      <Monitor className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                      <span>Rôles Régie (cumulables)</span>
                    </label>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-gray-400">
                        {draftRegieRoles.length} sélectionné{draftRegieRoles.length > 1 ? 's' : ''}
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
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {Array.from(new Set([...defaultRegieRoles, ...draftRegieRoles])).map(role => {
                      const active = draftRegieRoles.some(
                        r => r.toLowerCase() === role.toLowerCase()
                      );
                      return (
                        <button
                          key={role}
                          type="button"
                          onClick={() => setDraftRegieRoles(prev => toggleItem(prev, role).slice(0, MAX_MEMBER_REGIE_ROLES))}
                          className={`px-2.5 py-1 rounded-md border font-medium transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                            active
                              ? 'bg-cyan-600 text-white border-cyan-500'
                              : 'bg-[#F4F6F9] dark:bg-[#17171C] border-slate-200 dark:border-[#2A2A32] text-slate-700 dark:text-gray-300 hover:border-slate-400'
                          }`}
                        >
                          {active && <Check className="w-3 h-3 shrink-0" />}
                          <span>{role}</span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={customRegieInput}
                      onChange={(e) => setCustomRegieInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddCustomRegie();
                        }
                      }}
                      placeholder="Autre rôle Régie (ex: Streaming, Broadcast)..."
                      maxLength={80}
                      className="flex-1 bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                    />
                    <button
                      type="button"
                      onClick={handleAddCustomRegie}
                      className="px-2.5 py-1.5 rounded-md bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#252529] border border-slate-300 dark:border-[#333] text-slate-800 dark:text-gray-200 font-semibold cursor-pointer flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Ajouter</span>
                    </button>
                  </div>
                </div>

                {/* Cumulative Teams Assignment + Pole & Role (Managers & Admins) */}
                {canManageTeams && planningTeams.length > 0 && (
                  <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-[#222224]">
                    <div className="flex items-center justify-between gap-2">
                      <label className="font-semibold text-slate-700 dark:text-gray-300 flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        <span>Équipes &amp; pôles (cumulables)</span>
                      </label>
                      <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-gray-400">
                        {draftTeamIds.length} sélectionnée{draftTeamIds.length > 1 ? 's' : ''}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {planningTeams.map(team => {
                        const active = draftTeamIds.includes(team.id);
                        const colorMeta = MEMBER_GROUP_COLORS[normalizeMemberGroupColor(team.color)];
                        return (
                          <button
                            key={team.id}
                            type="button"
                            onClick={() =>
                              setDraftTeamIds(prev =>
                                prev.includes(team.id)
                                  ? prev.filter(id => id !== team.id)
                                  : [...prev, team.id]
                              )
                            }
                            className={`px-2.5 py-1 rounded-md border font-medium transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                              active
                                ? colorMeta.activeButtonClass
                                : 'bg-[#F4F6F9] dark:bg-[#17171C] border-slate-200 dark:border-[#2A2A32] text-slate-700 dark:text-gray-300 hover:border-slate-400'
                            }`}
                          >
                            {active && <Check className="w-3 h-3 shrink-0" />}
                            <span>{team.name}</span>
                          </button>
                        );
                      })}
                    </div>

                    {draftTeamIds.length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        {planningTeams
                          .filter(team => draftTeamIds.includes(team.id))
                          .map(team => {
                            const entry = draftTeamRoles[team.id] || {
                              pole: 'musique' as PlanningPole,
                              roleLabel: ''
                            };
                            return (
                              <div
                                key={`role-${team.id}`}
                                className="p-2 rounded-lg bg-[#F4F6F9] dark:bg-[#17171C] border border-slate-200 dark:border-[#2A2A32] flex flex-col sm:flex-row sm:items-center gap-2"
                              >
                                <span className="font-semibold text-slate-800 dark:text-gray-200 truncate sm:w-28 shrink-0">
                                  {team.name}
                                </span>
                                <AppSelect
                                  value={entry.pole}
                                  ariaLabel={`Pôle dans ${team.name}`}
                                  size="xs"
                                  className="w-full sm:w-32 shrink-0"
                                  menuMinWidth={150}
                                  onChange={(val) => {
                                    const nextPole = val as PlanningPole;
                                    setDraftTeamRoles(prev => ({
                                      ...prev,
                                      [team.id]: {
                                        ...entry,
                                        pole: nextPole
                                      }
                                    }));
                                  }}
                                  options={PLANNING_POLE_ORDER.map(p => ({
                                    value: p,
                                    label: poleMetaMap[p].shortLabel
                                  }))}
                                  triggerClassName="w-full bg-white dark:bg-[#111112] border border-slate-300 dark:border-[#333] hover:border-slate-400 dark:hover:border-[#444] rounded-md px-2 py-1 text-xs text-slate-900 dark:text-white"
                                />
                                <input
                                  type="text"
                                  value={entry.roleLabel}
                                  aria-label={`Rôle dans ${team.name}`}
                                  onChange={(e) =>
                                    setDraftTeamRoles(prev => ({
                                      ...prev,
                                      [team.id]: {
                                        ...entry,
                                        roleLabel: e.target.value
                                      }
                                    }))
                                  }
                                  placeholder="Poste / rôle dans l'équipe..."
                                  maxLength={80}
                                  className="flex-1 min-w-0 bg-white dark:bg-[#111112] border border-slate-300 dark:border-[#333] rounded-md px-2.5 py-1 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                                />
                              </div>
                            );
                          })}
                      </div>
                    )}
                  </div>
                )}

                {/* Library Accesses (Admins only) */}
                {canManageGroups && (
                  <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-[#222224]">
                    <div className="flex items-center justify-between gap-2">
                      <label className="font-semibold text-slate-700 dark:text-gray-300 flex items-center gap-1.5">
                        <Shield className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                        <span>Accès bibliothèque</span>
                      </label>
                      {currentGroup?.ownerId === editingMember.uid && (
                        <span className="text-[11px] text-slate-500 dark:text-gray-400">
                          Propriétaire (Admin fixe)
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {ACCESS_ORDER.map(acc => {
                        const isOwner = Boolean(
                          currentGroup?.ownerId && currentGroup.ownerId === editingMember.uid
                        );
                        const active = draftAccesses.includes(acc);
                        return (
                          <button
                            key={acc}
                            type="button"
                            disabled={isOwner}
                            onClick={() =>
                              setDraftAccesses(prev => toggleAccessInList(prev, acc, isOwner))
                            }
                            className={`px-2.5 py-1 rounded-md border font-semibold transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed inline-flex items-center gap-1.5 ${
                              active
                                ? 'bg-blue-600 text-white border-blue-500'
                                : 'bg-[#F4F6F9] dark:bg-[#17171C] border-slate-200 dark:border-[#2A2A32] text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            {active && <Check className="w-3 h-3 shrink-0" />}
                            <span>{ACCESS_DEFINITIONS[acc].shortLabel}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-[#222224]">
                  <button
                    type="button"
                    onClick={() => setEditingMember(null)}
                    className="px-3.5 py-1.5 rounded-lg font-medium text-slate-600 dark:text-gray-400 cursor-pointer"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="px-4 py-1.5 rounded-lg font-semibold bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{isSaving ? 'Enregistrement...' : 'Enregistrer'}</span>
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ==================== MODAL: UNIFIED TEAMS MANAGER ==================== */}
      <AnimatePresence>
        {isTeamsModalOpen && canManageTeams && (
          <motion.div
            {...MODAL_BACKDROP_MOTION}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setIsTeamsModalOpen(false)}
          >
            <motion.div
              {...MODAL_PANEL_MOTION}
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl w-full max-w-3xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden"
            >
              <div className="p-4 border-b border-slate-200 dark:border-[#222224] flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Layers className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                    <span>Équipes types</span>
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-gray-400 mt-0.5">
                    Un membre peut appartenir à plusieurs équipes simultanément et être réutilisé dans le Planning.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsTeamsModalOpen(false)}
                  className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                  aria-label="Fermer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto grid grid-cols-1 md:grid-cols-12 divide-y md:divide-y-0 md:divide-x divide-slate-200 dark:divide-[#222224]">
                {/* Left Sidebar: Existing Teams */}
                <div className="md:col-span-5 p-4 space-y-2.5 bg-[#F8FAFC] dark:bg-[#0D0D0F]">
                  <button
                    type="button"
                    onClick={resetTeamEditorToNew}
                    className={`w-full px-3 py-2 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                      editingTeamId === null
                        ? 'bg-blue-600 text-white border-blue-500'
                        : 'bg-white dark:bg-[#16161A] border-slate-200 dark:border-[#2A2A32] text-slate-800 dark:text-gray-200 hover:border-blue-500/50'
                    }`}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Nouvelle équipe</span>
                  </button>

                  {planningTeams.length === 0 ? (
                    <div className="py-8 px-3 text-center text-xs text-slate-500 dark:text-gray-400">
                      Aucune équipe créée pour cette bibliothèque.
                    </div>
                  ) : (
                    <div className="space-y-1">
                      {planningTeams.map(team => {
                        const active = editingTeamId === team.id;
                        const count = countActiveMembersInTeam(team, activeUserUids);
                        const colorMeta = MEMBER_GROUP_COLORS[normalizeMemberGroupColor(team.color)];
                        return (
                          <button
                            key={team.id}
                            type="button"
                            onClick={() => loadTeamIntoEditor(team)}
                            className={`w-full px-3 py-2 rounded-lg border text-left text-xs flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                              active
                                ? 'bg-white dark:bg-[#18181D] border-blue-500 text-slate-900 dark:text-white font-semibold'
                                : 'bg-transparent border-transparent hover:bg-white/70 dark:hover:bg-[#151519] text-slate-700 dark:text-gray-300'
                            }`}
                          >
                            <span className="min-w-0 truncate flex items-center gap-2">
                              <span className={`w-2 h-2 rounded-full shrink-0 ${colorMeta.dotClass}`} />
                              <span className="truncate">{team.name}</span>
                            </span>
                            <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-gray-400 shrink-0">
                              {count}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Right Form: Create / Edit Team */}
                <form onSubmit={handleSaveTeam} className="md:col-span-7 p-4 space-y-3.5 text-xs flex flex-col">
                  <div className="space-y-1">
                    <label className="font-semibold text-slate-700 dark:text-gray-300 block">
                      Nom de l&apos;équipe
                    </label>
                    <input
                      type="text"
                      value={teamDraftName}
                      onChange={(e) => setTeamDraftName(e.target.value)}
                      placeholder="Ex: Équipe A, Jeunes, Dimanche Matin..."
                      maxLength={120}
                      required
                      className="w-full bg-[#F4F6F9] dark:bg-[#17171C] border border-slate-200 dark:border-[#2A2A32] rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="font-semibold text-slate-700 dark:text-gray-300 block">
                        Couleur
                      </label>
                      <div className="flex items-center gap-1.5 flex-wrap pt-1">
                        {MEMBER_GROUP_COLOR_ORDER.map(colorKey => {
                          const meta = MEMBER_GROUP_COLORS[colorKey];
                          const selected = teamDraftColor === colorKey;
                          return (
                            <button
                              key={colorKey}
                              type="button"
                              onClick={() => setTeamDraftColor(colorKey)}
                              title={meta.label}
                              aria-label={meta.label}
                              className={`w-6 h-6 rounded-md flex items-center justify-center border cursor-pointer transition-transform ${
                                selected
                                  ? 'border-slate-900 dark:border-white scale-105'
                                  : 'border-slate-200 dark:border-[#2A2A32] opacity-80 hover:opacity-100'
                              }`}
                            >
                              <span className={`w-3.5 h-3.5 rounded-sm ${meta.dotClass}`} />
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="font-semibold text-slate-700 dark:text-gray-300 block">
                        Description (optionnelle)
                      </label>
                      <input
                        type="text"
                        value={teamDraftDesc}
                        onChange={(e) => setTeamDraftDesc(e.target.value)}
                        placeholder="Note courte..."
                        maxLength={500}
                        className="w-full bg-[#F4F6F9] dark:bg-[#17171C] border border-slate-200 dark:border-[#2A2A32] rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="font-semibold text-slate-700 dark:text-gray-300 block">
                      Lieu par défaut (optionnel)
                    </label>
                    <PlanningLocationSelector
                      locationName={teamDraftDefaultLocation}
                      locationAddress={teamDraftDefaultLocationAddress}
                      locations={planningLocations}
                      onChange={(next) => {
                        setTeamDraftDefaultLocation(next.name);
                        setTeamDraftDefaultLocationAddress(next.address);
                      }}
                    />
                  </div>

                  {/* Member Multi-Select Checklist */}
                  <div className="space-y-2 flex-1 flex flex-col min-h-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-700 dark:text-gray-300">
                        Membres de l&apos;équipe
                      </span>
                      <div className="flex items-center gap-2 text-[11px]">
                        <span className="font-mono tabular-nums text-slate-500 dark:text-gray-400">
                          {teamDraftMemberIds.length} / {allUsers.length}
                        </span>
                        <button
                          type="button"
                          onClick={() => setTeamDraftMemberIds(allUsers.map(u => u.uid))}
                          className="text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                        >
                          Tout cocher
                        </button>
                        <button
                          type="button"
                          onClick={() => setTeamDraftMemberIds([])}
                          className="text-slate-500 dark:text-gray-400 hover:underline cursor-pointer"
                        >
                          Vider
                        </button>
                      </div>
                    </div>

                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={teamMemberSearch}
                        onChange={(e) => setTeamMemberSearch(e.target.value)}
                        placeholder="Filtrer les membres..."
                        className="w-full bg-[#F4F6F9] dark:bg-[#17171C] border border-slate-200 dark:border-[#2A2A32] rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                      />
                    </div>

                    <div className="border border-slate-200 dark:border-[#242429] rounded-lg divide-y divide-slate-200 dark:divide-[#202026] max-h-56 overflow-y-auto">
                      {filteredModalMembers.length === 0 ? (
                        <div className="p-4 text-center text-slate-400 dark:text-gray-500">
                          Aucun membre correspondant.
                        </div>
                      ) : (
                        filteredModalMembers.map(user => {
                          const checked = teamDraftMemberIds.includes(user.uid);
                          const skillsPreview = [
                            ...(user.instruments || []),
                            ...(user.vocalRoles || []),
                            ...(user.regieRoles || []),
                            ...(user.vocalProfile?.voiceType ? [user.vocalProfile.voiceType] : [])
                          ].join(' · ');
                          return (
                            <label
                              key={user.uid}
                              className="flex items-center justify-between gap-2.5 px-3 py-2 hover:bg-slate-50 dark:hover:bg-[#17171C] cursor-pointer"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleMemberInTeamDraft(user.uid)}
                                  className="rounded border-slate-300 dark:border-[#333] text-blue-600 focus:ring-blue-500 cursor-pointer"
                                />
                                <div className="min-w-0">
                                  <div className="font-medium text-slate-900 dark:text-white truncate">
                                    {formatMemberDisplayName(user, user.email || 'Membre')}
                                  </div>
                                  {skillsPreview && (
                                    <div className="text-[11px] text-slate-500 dark:text-gray-400 truncate">
                                      {skillsPreview}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </label>
                          );
                        })
                      )}
                    </div>
                  </div>

                  {/* Modal Form Actions */}
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-[#222224]">
                    <div>
                      {editingTeamId && (
                        <button
                          type="button"
                          onClick={() => handleDeleteTeam(editingTeamId)}
                          className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                            confirmDeleteTeamId === editingTeamId
                              ? 'bg-rose-600 text-white border-rose-500'
                              : 'bg-white dark:bg-[#1C1C1E] border-slate-200 dark:border-[#2A2A32] text-rose-600 dark:text-rose-400 hover:bg-rose-500/10'
                          }`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>
                            {confirmDeleteTeamId === editingTeamId
                              ? 'Confirmer la suppression'
                              : 'Supprimer'}
                          </span>
                        </button>
                      )}
                    </div>

                    <button
                      type="submit"
                      disabled={isSavingTeam || !teamDraftName.trim()}
                      className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>
                        {isSavingTeam
                          ? 'Enregistrement...'
                          : editingTeamId
                            ? 'Enregistrer'
                            : 'Créer l’équipe'}
                      </span>
                    </button>
                  </div>
                </form>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ==================== MODAL: VOCAL TESSITURA FINDER ==================== */}
      <VocalTessituraModal
        isOpen={Boolean(editingMember && isTessituraModalOpen)}
        memberName={editingMember ? formatMemberDisplayName(editingMember, 'Membre') : 'Membre'}
        initialProfile={draftVocalProfile}
        onClose={() => setIsTessituraModalOpen(false)}
        onApply={(profile) => {
          setDraftVocalProfile(profile);
          setIsTessituraModalOpen(false);
        }}
      />

      <MemberSkillsModal
        isOpen={Boolean(editingMember && skillsModalTab !== null)}
        initialTab={skillsModalTab || 'instruments'}
        onClose={() => setSkillsModalTab(null)}
        onAfterSave={(mutation) => {
          const synced = applySkillsMutationToProfile(
            draftInstruments,
            draftVocalRoles,
            mutation,
            draftVocalProfile,
            draftRegieRoles
          );
          if (synced.changed) {
            setDraftInstruments(synced.instruments);
            setDraftVocalRoles(synced.vocalRoles);
            setDraftRegieRoles(synced.regieRoles);
            if (synced.vocalProfileChanged) {
              setDraftVocalProfile(synced.vocalProfile);
            }
          }
        }}
      />
    </div>
  );
};
