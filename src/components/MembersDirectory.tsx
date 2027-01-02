import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowUpDown,
  Calendar,
  Check,
  ChevronDown,
  Copy,
  Edit3,
  GitBranch,
  Layers,
  LayoutGrid,
  List,
  Mail,
  MessageCircle,
  Mic2,
  Monitor,
  Music2,
  Phone,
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
import { SongAlphabetRail } from './SongAlphabetRail';
import { VocalTessituraModal } from './VocalTessituraModal';
import { MemberSkillsModal, MemberSkillsModalTab } from './MemberSkillsModal';
import { SuperAdminEditBadgeButton } from './SuperAdminEditBadgeButton';
import { AppSelect } from './AppSelect';
import { AppMultiSelect, AppMultiSelectGroup } from './AppMultiSelect';
import {
  MAX_MEMBER_REGIE_ROLES,
  applySkillsMutationToProfile,
  resolveEffectiveRegieRoles
} from '../utils/memberSkillsUtils';
import {
  PHONE_MAX_LENGTH,
  buildTelHref,
  buildWhatsAppHref,
  extractPhoneDigits,
  sanitizePhoneInput,
  validatePhoneInput
} from '../utils/memberPhoneUtils';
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
import { MODAL_BACKDROP_MOTION, MODAL_PANEL_MOTION, POPOVER_MOTION } from '../utils/motionPresets';
import { UserAvatar } from '../utils/avatarPresets';
import { includesAllTokensIgnoreAccents } from '../utils/songSearchUtils';
import {
  MEMBER_GROUP_COLORS,
  MEMBER_GROUP_COLOR_ORDER,
  buildPlanningTeamMembersFromUids,
  buildPlanningTeamsByUid,
  countActiveMembersInTeam,
  inferMemberRolesByPole,
  matchesAnyAccessFilter,
  matchesAnySkillFilter,
  matchesAnyTeamFilter,
  normalizeMemberGroupColor,
  replaceMemberTeamEntriesByPoles,
  sameMemberPoleEntries,
  toggleMultiFilterValue
} from '../utils/memberGroupsUtils';
import {
  compareMembersByFirstName,
  formatMemberDisplayName,
  splitMemberNameParts
} from '../utils/memberNameUtils';
import { safeStorageGet, safeStorageSet } from '../utils/safeStorage';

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
    setSelectedPlanningTargetId,
    showNotification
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
  const [viewMode, setViewMode] = useState<'cards' | 'table'>(() => {
    try {
      const saved = safeStorageGet('melobook_members_view_mode');
      return saved === 'table' ? 'table' : 'cards';
    } catch {
      return 'cards';
    }
  });
  const [tableSort, setTableSort] = useState<{
    field: 'name' | 'nextService' | 'teams';
    dir: 'asc' | 'desc';
  }>({ field: 'name', dir: 'asc' });
  const [orgAddModalTrigger, setOrgAddModalTrigger] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [accessFilters, setAccessFilters] = useState<AccessPermission[]>([]);
  const [skillFilters, setSkillFilters] = useState<string[]>([]);
  const [teamFilters, setTeamFilters] = useState<string[]>([]);
  const [expandedMemberUids, setExpandedMemberUids] = useState<Set<string>>(() => new Set());
  const toggleExpandMember = (uid: string) => {
    setExpandedMemberUids((prev) => {
      const next = new Set(prev);
      if (next.has(uid)) next.delete(uid);
      else next.add(uid);
      return next;
    });
  };
  const [gridActiveLetter, setGridActiveLetter] = useState<string>('A');
  const [isAlphabetGridOpen, setIsAlphabetGridOpen] = useState(false);
  const ALL_LETTERS = useMemo(() => [
    'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M',
    'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z', '#'
  ], []);

  // Detail & Edit modal state
  const [inspectingMember, setInspectingMember] = useState<UserProfile | null>(null);
  const [editingMember, setEditingMember] = useState<UserProfile | null>(null);
  const [draftFirstName, setDraftFirstName] = useState('');
  const [draftLastName, setDraftLastName] = useState('');
  const [draftPhone, setDraftPhone] = useState('');
  const [draftInstruments, setDraftInstruments] = useState<string[]>([]);
  const [draftVocalRoles, setDraftVocalRoles] = useState<string[]>([]);
  const [draftRegieRoles, setDraftRegieRoles] = useState<string[]>([]);
  const [draftVocalProfile, setDraftVocalProfile] = useState<VocalProfile | null>(null);
  const [isTessituraModalOpen, setIsTessituraModalOpen] = useState(false);
  const [skillsModalTab, setSkillsModalTab] = useState<MemberSkillsModalTab | null>(null);
  const [draftTeamIds, setDraftTeamIds] = useState<string[]>([]);
  const [draftAccesses, setDraftAccesses] = useState<AccessPermission[]>([]);
  const [customInstrumentInput, setCustomInstrumentInput] = useState('');
  const [customVocalInput, setCustomVocalInput] = useState('');
  const [customRegieInput, setCustomRegieInput] = useState('');
  const [identityError, setIdentityError] = useState<string | null>(null);
  const [phoneError, setPhoneError] = useState<string | null>(null);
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
      membre: 0,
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
            u.phone,
            extractPhoneDigits(u.phone),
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
        if (viewMode === 'table') {
          const dir = tableSort.dir === 'asc' ? 1 : -1;
          if (tableSort.field === 'nextService') {
            const aDate = upcomingServicesByUid.get(a.uid)?.[0]?.date || '';
            const bDate = upcomingServicesByUid.get(b.uid)?.[0]?.date || '';
            if (aDate && bDate) return aDate.localeCompare(bDate) * dir;
            if (aDate) return -1;
            if (bDate) return 1;
            return compareMembersByFirstName(a, b);
          }
          if (tableSort.field === 'teams') {
            const diff =
              (planningTeamsByUid.get(a.uid)?.length || 0) -
              (planningTeamsByUid.get(b.uid)?.length || 0);
            if (diff !== 0) return diff * dir;
            return compareMembersByFirstName(a, b);
          }
          return compareMembersByFirstName(a, b) * dir;
        }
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
    upcomingServicesByUid,
    currentUser?.uid,
    viewMode,
    tableSort
  ]);

  const alphabeticalMemberGroups = useMemo(() => {
    const groups = new Map<string, UserProfile[]>();
    for (const member of filteredMembers) {
      const rawName = formatMemberDisplayName(member, 'Membre').trim();
      const firstChar = rawName
        .charAt(0)
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toUpperCase();
      const letter = /^[A-Z]$/.test(firstChar) ? firstChar : '#';
      const bucket = groups.get(letter);
      if (bucket) bucket.push(member);
      else groups.set(letter, [member]);
    }
    return ALL_LETTERS
      .filter((letter) => groups.has(letter))
      .map((letter) => ({
        letter,
        members: [...(groups.get(letter) || [])].sort(compareMembersByFirstName)
      }));
  }, [filteredMembers, ALL_LETTERS]);

  const availableMemberLettersSet = useMemo(
    () => new Set(alphabeticalMemberGroups.map((g) => g.letter)),
    [alphabeticalMemberGroups]
  );

  const letterMemberCounts = useMemo(() => {
    const counts = new Map<string, number>();
    alphabeticalMemberGroups.forEach((g) => counts.set(g.letter, g.members.length));
    return counts;
  }, [alphabeticalMemberGroups]);

  const scrollToMemberLetter = useCallback((letter: string, behavior: ScrollBehavior = 'smooth') => {
    const elem = document.getElementById(`member-section-letter-${letter}`);
    if (elem) {
      elem.scrollIntoView({ behavior, block: 'start' });
    }
  }, []);

  const handleOpenMemberAlphabetGrid = useCallback((letter: string) => {
    setGridActiveLetter(letter);
    setIsAlphabetGridOpen(true);
  }, []);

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
  };

  const handleSetViewMode = (mode: 'cards' | 'table') => {
    setViewMode(mode);
    try {
      safeStorageSet('melobook_members_view_mode', mode);
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  };

  const toggleTableSort = (field: 'name' | 'nextService' | 'teams') => {
    setTableSort(prev =>
      prev.field === field
        ? { field, dir: prev.dir === 'asc' ? 'desc' : 'asc' }
        : { field, dir: 'asc' }
    );
  };

  const handleCopyContact = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      showNotification(`${label} copié.`, 'success');
    } catch {
      showNotification(`Impossible de copier ${label.toLowerCase()}.`, 'error');
    }
  };

  const skillFilterGroups = useMemo<AppMultiSelectGroup[]>(() => {
    const groups: AppMultiSelectGroup[] = [];
    if (availableInstruments.length > 0) {
      groups.push({
        label: 'Instruments',
        options: availableInstruments.map(inst => ({ value: inst, label: inst, accent: 'blue' }))
      });
    }
    if (availableVocalRoles.length > 0) {
      groups.push({
        label: 'Rôles vocaux',
        options: availableVocalRoles.map(voc => ({ value: voc, label: voc, accent: 'blue' }))
      });
    }
    if (availableTessituras.length > 0) {
      groups.push({
        label: 'Tessitures',
        options: availableTessituras.map(tess => ({ value: tess, label: tess, accent: 'purple' }))
      });
    }
    if (availableRegieRoles.length > 0) {
      groups.push({
        label: 'Régie',
        options: availableRegieRoles.map(regie => ({ value: regie, label: regie, accent: 'cyan' }))
      });
    }
    return groups;
  }, [availableInstruments, availableVocalRoles, availableTessituras, availableRegieRoles]);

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
    if (!editingMember && !inspectingMember && !isTeamsModalOpen && !isTessituraModalOpen && !isAlphabetGridOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (isAlphabetGridOpen) setIsAlphabetGridOpen(false);
      else if (isTessituraModalOpen) setIsTessituraModalOpen(false);
      else if (isTeamsModalOpen) setIsTeamsModalOpen(false);
      else if (editingMember) setEditingMember(null);
      else if (inspectingMember) setInspectingMember(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editingMember, inspectingMember, isTeamsModalOpen, isTessituraModalOpen, isAlphabetGridOpen]);

  const draftInferredPoleEntries = useMemo(
    () =>
      inferMemberRolesByPole({
        instruments: draftInstruments,
        vocalRoles: draftVocalRoles,
        voiceType: draftVocalProfile?.voiceType,
        regieRoles: draftRegieRoles,
        accesses: draftAccesses,
        currentGroup,
        emptyFallbackLabel: 'Membre'
      }),
    [draftInstruments, draftVocalRoles, draftVocalProfile?.voiceType, draftRegieRoles, draftAccesses, currentGroup]
  );

  const openEditModal = (member: UserProfile) => {
    const parts = splitMemberNameParts(member);
    setEditingMember(member);
    setDraftFirstName(parts.firstName);
    setDraftLastName(parts.lastName);
    setDraftPhone(member.phone || '');
    setIdentityError(null);
    setPhoneError(null);
    setDraftInstruments(member.instruments || []);
    setDraftVocalRoles(member.vocalRoles || []);
    setDraftRegieRoles(member.regieRoles || []);
    setDraftVocalProfile(member.vocalProfile ?? null);
    setIsTessituraModalOpen(false);
    setDraftTeamIds((planningTeamsByUid.get(member.uid) || []).map(t => t.id));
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
    } catch (err) {
      showNotification({
        title: "Erreur d'enregistrement",
        message: err instanceof Error ? err.message : "Impossible d'enregistrer cette équipe.",
        type: 'error'
      });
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
    try {
      await deletePlanningTeam(id);
      setConfirmDeleteTeamId(null);
      const remaining = planningTeams.filter(t => t.id !== id);
      if (remaining.length > 0) {
        loadTeamIntoEditor(remaining[0]);
      } else {
        resetTeamEditorToNew();
      }
    } catch (err) {
      showNotification({
        title: 'Erreur de suppression',
        message: err instanceof Error ? err.message : 'Impossible de supprimer cette équipe.',
        type: 'error'
      });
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
    const nextPhone = sanitizePhoneInput(draftPhone);
    if (canEditEditingMemberIdentity) {
      const nextPhoneErr = validatePhoneInput(nextPhone);
      if (nextPhoneErr) {
        setPhoneError(nextPhoneErr);
        return;
      }
    }
    setIdentityError(null);
    setPhoneError(null);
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
              lastName: draftLastName.trim(),
              phone: nextPhone
            }
          : {})
      });
      if (canManageTeams && planningTeams.length > 0) {
        const resolvedName = (
          canEditEditingMemberIdentity
            ? [draftFirstName.trim(), draftLastName.trim()].filter(Boolean).join(' ')
            : formatMemberDisplayName(editingMember, 'Membre')
        ) || formatMemberDisplayName(editingMember, 'Membre');
        const wantedSet = new Set(draftTeamIds);
        const teamUpdates: Promise<void>[] = [];
        for (const team of planningTeams) {
          const currentMembers = team.members || [];
          const hasMember = currentMembers.some(m => m.uid === editingMember.uid);
          const shouldBeInTeam = wantedSet.has(team.id);

          if (hasMember && !shouldBeInTeam) {
            teamUpdates.push(
              updatePlanningTeam(team.id, {
                members: currentMembers.filter(m => m.uid !== editingMember.uid)
              })
            );
          } else if (shouldBeInTeam) {
            const changed = !sameMemberPoleEntries(
              currentMembers,
              editingMember.uid,
              resolvedName,
              draftInferredPoleEntries
            );
            if (changed) {
              teamUpdates.push(
                updatePlanningTeam(team.id, {
                  members: replaceMemberTeamEntriesByPoles({
                    existingMembers: currentMembers,
                    uid: editingMember.uid,
                    displayName: resolvedName,
                    rolesByPole: draftInferredPoleEntries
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
    } catch (err) {
      showNotification({
        title: "Erreur d'enregistrement",
        message: err instanceof Error ? err.message : 'Impossible de mettre à jour la fiche membre.',
        type: 'error'
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className={`${
        membersSubTab === 'org' ? 'max-w-[1600px]' : 'max-w-4xl'
      } mx-auto px-3 sm:px-6 py-4 sm:py-5 pb-12 space-y-3 sm:space-y-4 text-slate-900 dark:text-[#E0E0E0]`}
    >
      {/* Compact Sub-tabs, Counter & Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center gap-1 bg-white dark:bg-[#111112] p-1 rounded-lg border border-slate-200 dark:border-[#222224] flex-wrap">
            <button
              type="button"
              onClick={() => {
                setMembersSubTab('directory');
              }}
              className={`px-3 py-1.5 rounded-md border text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 ${
                membersSubTab === 'directory'
                  ? 'bg-[#EDF1F5] dark:bg-[#1C1C1E] text-slate-900 dark:text-white border-slate-300 dark:border-[#333]'
                  : 'bg-transparent border-transparent text-slate-600 dark:text-gray-400 hover:bg-slate-100 dark:hover:bg-[#1A1A1F] hover:text-slate-900 dark:hover:text-white'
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
              }}
              className={`px-3 py-1.5 rounded-md border text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 ${
                membersSubTab === 'org'
                  ? 'bg-[#EDF1F5] dark:bg-[#1C1C1E] text-slate-900 dark:text-white border-slate-300 dark:border-[#333]'
                  : 'bg-transparent border-transparent text-slate-600 dark:text-gray-400 hover:bg-slate-100 dark:hover:bg-[#1A1A1F] hover:text-slate-900 dark:hover:text-white'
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
              className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#111112] hover:bg-slate-100 dark:hover:bg-[#1C1C22] border border-slate-300 dark:border-[#333] text-xs font-semibold text-slate-800 dark:text-gray-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
            >
              <Plus className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Nouvelle équipe</span>
            </button>
          )}

          {membersSubTab === 'org' && (canManageTeams || canManageGroups || Boolean(currentGroup?.inviteCode)) && (
            <button
              type="button"
              onClick={() => setOrgAddModalTrigger(n => n + 1)}
              className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 border border-blue-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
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
              className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 border border-blue-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Ma fiche musicale</span>
            </button>
          )}

          {canManageGroups && (
            <button
              type="button"
              onClick={() => setActiveTab('groups')}
              className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#111112] hover:bg-slate-100 dark:hover:bg-[#1C1C22] border border-slate-300 dark:border-[#333] text-xs font-semibold text-slate-700 dark:text-gray-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
            >
              <Settings2 className="w-3.5 h-3.5 text-slate-500 dark:text-gray-400" />
              <span>Invitations &amp; Espace</span>
            </button>
          )}
        </div>
      </div>

      {membersSubTab === 'directory' ? (
        <>

      {/* Compact Search & Filter Bar — aligned with SongList */}
      <div className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-lg p-2.5 space-y-2">
        <div className="flex flex-col md:flex-row md:items-center gap-2">
          {/* Fast Search Input */}
          <div className="relative flex-1 min-w-0">
            <Search className="w-3.5 h-3.5 text-slate-500 dark:text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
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
              aria-label="Rechercher un membre, un instrument, une voix ou un numéro"
              placeholder="Rechercher un membre, un instrument, un téléphone..."
              className="w-full h-[34px] bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-md pl-9 pr-8 py-1.5 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-500 focus:outline-none focus:border-blue-500 transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 w-5 h-5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                aria-label="Effacer la recherche"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 w-full md:flex md:items-center md:gap-1.5 md:w-auto shrink-0">
            <AppMultiSelect
              className="md:w-auto md:max-w-[148px] min-w-0"
              selectedValues={skillFilters}
              onToggleValue={(val) =>
                setSkillFilters(prev =>
                  toggleMultiFilterValue(prev, val, (a, b) => a.toLowerCase() === b.toLowerCase())
                )
              }
              onClearAll={() => setSkillFilters([])}
              groups={skillFilterGroups}
              allLabel="Compétences"
              multipleLabel="Compétences"
              ariaLabel="Filtrer par instruments, voix ou régie"
              menuLabel="Instruments, voix et régie"
              emptyText="Aucune compétence renseignée"
              menuMinWidth={272}
            />

            {(planningTeams.length > 0 || canManageTeams) && (
              <AppMultiSelect
                className="md:w-auto md:max-w-[148px] min-w-0"
                selectedValues={teamFilters}
                onToggleValue={(val) =>
                  setTeamFilters(prev => toggleMultiFilterValue(prev, val))
                }
                onClearAll={() => setTeamFilters([])}
                options={planningTeams.map(team => ({
                  value: team.id,
                  label: team.name,
                  count: countActiveMembersInTeam(team, activeUserUids),
                  dotClass: MEMBER_GROUP_COLORS[normalizeMemberGroupColor(team.color)].dotClass,
                  trailingAction: canManageTeams
                    ? {
                        ariaLabel: `Modifier l’équipe ${team.name}`,
                        title: 'Modifier l’équipe',
                        icon: <Edit3 className="w-3.5 h-3.5" />,
                        onClick: () => openTeamsModal(team)
                      }
                    : undefined
                }))}
                allLabel="Équipes"
                multipleLabel="Équipes"
                triggerLabel={
                  singleSelectedTeam ? (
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
                  ) : undefined
                }
                ariaLabel="Filtrer ou gérer les équipes"
                menuLabel="Équipes"
                emptyText="Aucune équipe créée"
                menuMinWidth={280}
                menuAlign="right"
                footer={
                  canManageTeams
                    ? (close) => (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              close();
                              openTeamsModal('new');
                            }}
                            className="flex-1 px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 border border-blue-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
                          >
                            <Plus className="w-3.5 h-3.5 shrink-0" />
                            <span>Créer</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              close();
                              openTeamsModal();
                            }}
                            className="flex-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#18181D] hover:bg-slate-100 dark:hover:bg-[#22222A] border border-slate-300 dark:border-[#333] text-xs font-semibold text-slate-700 dark:text-gray-200 flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
                          >
                            <Settings2 className="w-3.5 h-3.5 shrink-0" />
                            <span>Gérer</span>
                          </button>
                        </div>
                      )
                    : undefined
                }
              />
            )}

            <AppMultiSelect
              className="md:w-auto md:max-w-[132px] min-w-0"
              selectedValues={accessFilters}
              onToggleValue={(val) =>
                setAccessFilters(prev => toggleMultiFilterValue(prev, val as AccessPermission))
              }
              onClearAll={() => setAccessFilters([])}
              options={ACCESS_ORDER.map(acc => ({
                value: acc,
                label: ACCESS_DEFINITIONS[acc].shortLabel,
                count: accessCounts[acc]
              }))}
              allLabel="Accès"
              allCount={accessCounts.all}
              multipleLabel="Accès"
              ariaLabel="Filtrer par accès"
              menuLabel="Accès"
              menuMinWidth={248}
              menuAlign="right"
            />

            {/* View Toggle: Cards | Table */}
            <div
              role="group"
              aria-label="Mode d’affichage"
              className="inline-flex items-center gap-0.5 bg-[#EDF1F5] dark:bg-[#1C1C1E] p-0.5 rounded-md border border-slate-300 dark:border-[#333] h-[34px] shrink-0"
            >
              <button
                type="button"
                onClick={() => handleSetViewMode('cards')}
                aria-pressed={viewMode === 'cards'}
                title="Vue cartes"
                aria-label="Vue cartes"
                className={`flex-1 md:flex-initial h-full px-2.5 rounded-[5px] border text-xs font-semibold flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 ${
                  viewMode === 'cards'
                    ? 'bg-white dark:bg-[#111112] text-slate-900 dark:text-white border-slate-300 dark:border-[#3A3A44] shadow-xs'
                    : 'bg-transparent border-transparent text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span className="md:hidden">Cartes</span>
              </button>
              <button
                type="button"
                onClick={() => handleSetViewMode('table')}
                aria-pressed={viewMode === 'table'}
                title="Vue tableau compact"
                aria-label="Vue tableau compact"
                className={`flex-1 md:flex-initial h-full px-2.5 rounded-[5px] border text-xs font-semibold flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 ${
                  viewMode === 'table'
                    ? 'bg-white dark:bg-[#111112] text-slate-900 dark:text-white border-slate-300 dark:border-[#3A3A44] shadow-xs'
                    : 'bg-transparent border-transparent text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                <span className="md:hidden">Tableau</span>
              </button>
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
              className="px-2.5 py-1 rounded-md bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#25252B] border border-slate-300 dark:border-[#333] text-xs font-semibold text-slate-800 dark:text-gray-200 cursor-pointer whitespace-nowrap transition-colors"
            >
              Réinitialiser les filtres
            </button>
          </div>
        )}
      </div>

      {/* Directory Content: Cards Grid or Compact Table */}
      {filteredMembers.length === 0 ? (
        <div className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl p-10 text-center space-y-2.5">
          <Users className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-sm font-semibold text-slate-800 dark:text-gray-200">
            Aucun membre trouvé
          </p>
          <p className="text-xs text-slate-500 dark:text-gray-400">
            Ajustez la recherche ou les filtres pour afficher les membres de l’espace.
          </p>
          {hasActiveFilter && (
            <button
              type="button"
              onClick={resetAllFilters}
              className="mt-1 px-3 py-1.5 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#252529] border border-slate-300 dark:border-[#333] text-xs font-semibold text-slate-800 dark:text-gray-200 cursor-pointer transition-colors"
            >
              Réinitialiser les filtres
            </button>
          )}
        </div>
      ) : viewMode === 'table' ? (
        <div className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-[#222228] bg-[#F8FAFC] dark:bg-[#151519] text-[11px] font-semibold text-slate-600 dark:text-gray-400">
                  <th className="py-2.5 px-3 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => toggleTableSort('name')}
                      className="px-2 py-1 rounded-md bg-transparent hover:bg-slate-200/70 dark:hover:bg-[#22222A] border border-transparent hover:border-slate-300 dark:hover:border-[#333] inline-flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <span>Membre</span>
                      <ArrowUpDown className={`w-3 h-3 ${tableSort.field === 'name' ? 'text-blue-600 dark:text-blue-400' : 'text-slate-400'}`} />
                    </button>
                  </th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Accès</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Compétences</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => toggleTableSort('teams')}
                      className="px-2 py-1 rounded-md bg-transparent hover:bg-slate-200/70 dark:hover:bg-[#22222A] border border-transparent hover:border-slate-300 dark:hover:border-[#333] inline-flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <span>Équipes</span>
                      <ArrowUpDown className={`w-3 h-3 ${tableSort.field === 'teams' ? 'text-blue-600 dark:text-blue-400' : 'text-slate-400'}`} />
                    </button>
                  </th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Contact</th>
                  <th className="py-2.5 px-3 whitespace-nowrap text-right">
                    <button
                      type="button"
                      onClick={() => toggleTableSort('nextService')}
                      className="px-2 py-1 rounded-md bg-transparent hover:bg-slate-200/70 dark:hover:bg-[#22222A] border border-transparent hover:border-slate-300 dark:hover:border-[#333] inline-flex items-center gap-1 cursor-pointer transition-colors ml-auto"
                    >
                      <span>Prochain service</span>
                      <ArrowUpDown className={`w-3 h-3 ${tableSort.field === 'nextService' ? 'text-blue-600 dark:text-blue-400' : 'text-slate-400'}`} />
                    </button>
                  </th>
                  <th className="py-2.5 px-3 whitespace-nowrap text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 dark:divide-[#1E1E24]">
                {filteredMembers.map((member, index) => {
                  const accesses = resolveMemberAccesses(
                    currentGroup,
                    member.uid,
                    member.role,
                    member.accesses
                  );
                  const isOwner = Boolean(currentGroup?.ownerId && currentGroup.ownerId === member.uid);
                  const isSelf = currentUser?.uid === member.uid;
                  const memberTeamsList = planningTeamsByUid.get(member.uid) || [];
                  const upcoming = upcomingServicesByUid.get(member.uid) || [];
                  const editable = canEditMember(member);
                  const skillsSummary = [
                    ...(member.instruments || []),
                    ...(member.vocalRoles || []),
                    ...(member.vocalProfile?.voiceType ? [member.vocalProfile.voiceType] : []),
                    ...(member.regieRoles || [])
                  ].join(' · ');
                  const telHref = buildTelHref(member.phone);
                  const waHref = buildWhatsAppHref(member.phone);

                  return (
                    <tr
                      key={`${member.uid}-${index}`}
                      onClick={() => setInspectingMember(member)}
                      className="h-11 hover:bg-slate-50 dark:hover:bg-[#17171C] cursor-pointer transition-colors"
                    >
                      <td className="py-2 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <UserAvatar
                            displayName={formatMemberDisplayName(member, 'Membre')}
                            sizeClass="w-7 h-7 text-[11px]"
                            iconClass="w-3.5 h-3.5"
                            fallbackClassName="bg-[#EDF1F5] dark:bg-[#1C1C22] text-slate-700 dark:text-gray-200 border border-slate-300 dark:border-[#32323A]"
                          />
                          <span className="font-semibold text-slate-900 dark:text-white truncate max-w-[180px]">
                            {formatMemberDisplayName(member, 'Membre')}
                            {isSelf && (
                              <span className="ml-1 text-[11px] font-medium text-blue-600 dark:text-blue-400">
                                (Moi)
                              </span>
                            )}
                          </span>
                        </div>
                      </td>
                      <td className="py-2 px-3 text-[11px] text-slate-600 dark:text-gray-400 whitespace-nowrap max-w-[180px] truncate">
                        {isOwner
                          ? 'Propriétaire · Admin'
                          : accesses.map(a => ACCESS_DEFINITIONS[a].shortLabel).join(' · ')}
                      </td>
                      <td className="py-2 px-3 text-[11px] text-slate-700 dark:text-gray-300 max-w-[240px] truncate">
                        {skillsSummary || <span className="text-slate-400 dark:text-gray-500">—</span>}
                      </td>
                      <td className="py-2 px-3 text-[11px] text-slate-600 dark:text-gray-400 max-w-[180px] truncate">
                        {memberTeamsList.length > 0
                          ? memberTeamsList.map(t => t.name).join(' · ')
                          : <span className="text-slate-400 dark:text-gray-500">—</span>}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap font-mono tabular-nums text-[11px] text-slate-600 dark:text-gray-400">
                        {member.phone ? (
                          <span>{member.phone}</span>
                        ) : (
                          <span className="truncate max-w-[160px] inline-block align-bottom">
                            {member.email || '—'}
                          </span>
                        )}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap text-right font-mono tabular-nums text-[11px]">
                        {upcoming.length > 0 ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedPlanningTargetId(upcoming[0].targetId);
                              setActiveTab('planning');
                            }}
                            className="px-2 py-1 rounded-md bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-900/50 border border-blue-200 dark:border-blue-800/60 text-blue-700 dark:text-blue-300 font-semibold cursor-pointer transition-colors"
                          >
                            {formatPlanningDateFr(upcoming[0].date)}
                          </button>
                        ) : (
                          <span className="text-slate-400 dark:text-gray-500">—</span>
                        )}
                      </td>
                      <td
                        className="py-2 px-3 whitespace-nowrap text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center justify-end gap-1">
                          {telHref && (
                            <a
                              href={telHref}
                              title={`Appeler ${member.phone}`}
                              aria-label={`Appeler ${formatMemberDisplayName(member, 'Membre')}`}
                              className="w-7 h-7 rounded-md bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-blue-50 dark:hover:bg-blue-950/50 border border-slate-300 dark:border-[#333] hover:border-blue-400 dark:hover:border-blue-500/60 text-slate-700 dark:text-gray-200 hover:text-blue-700 dark:hover:text-blue-300 inline-flex items-center justify-center transition-colors"
                            >
                              <Phone className="w-3.5 h-3.5" />
                            </a>
                          )}
                          {waHref && (
                            <a
                              href={waHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              title={`WhatsApp ${member.phone}`}
                              aria-label={`Écrire sur WhatsApp à ${formatMemberDisplayName(member, 'Membre')}`}
                              className="w-7 h-7 rounded-md bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 border border-emerald-300 dark:border-emerald-700/60 text-emerald-700 dark:text-emerald-300 inline-flex items-center justify-center transition-colors"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                            </a>
                          )}
                          {editable && (
                            <button
                              type="button"
                              onClick={() => openEditModal(member)}
                              title="Modifier la fiche"
                              aria-label={`Modifier la fiche de ${formatMemberDisplayName(member, 'Membre')}`}
                              className="w-7 h-7 rounded-md bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#25252B] border border-slate-300 dark:border-[#333] text-slate-700 dark:text-gray-200 inline-flex items-center justify-center cursor-pointer transition-colors"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="relative">
          {!searchQuery.trim() && (
            <SongAlphabetRail
              letters={ALL_LETTERS}
              availableLettersSet={availableMemberLettersSet}
              letterSongCounts={letterMemberCounts}
              isAlphabeticalMode={!searchQuery.trim()}
              hasAlphabetGroups={alphabeticalMemberGroups.length > 0}
              onScrollToLetter={scrollToMemberLetter}
              onOpenAlphabetGrid={handleOpenMemberAlphabetGrid}
              emptyLetterLabel={(letter) => `Aucun membre en ${letter}`}
            />
          )}

          {(() => {
            const renderMemberRow = (member: UserProfile, index: number) => {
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
              const telHref = buildTelHref(member.phone);
              const waHref = buildWhatsAppHref(member.phone);
              const isExpanded = expandedMemberUids.has(member.uid);
              const displayName = formatMemberDisplayName(member, 'Membre');
              const teamSummary = memberTeamsList.length > 0
                ? memberTeamsList.map(t => t.name).join(' · ')
                : 'Sans équipe';

              return (
                <div
                  key={`${member.uid}-${index}`}
                  className={`bg-white dark:bg-[#111112] border rounded-xl overflow-hidden transition-colors ${
                    isExpanded
                      ? 'border-blue-500/40'
                      : 'border-slate-200 dark:border-[#222224] hover:border-blue-500/35'
                  }`}
                >
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    onClick={() => toggleExpandMember(member.uid)}
                    className="w-full px-3.5 sm:px-4 py-3 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-slate-50 dark:hover:bg-[#16161B] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500/40"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <UserAvatar
                        displayName={displayName}
                        sizeClass="w-9 h-9 text-xs"
                        iconClass="w-4 h-4"
                        fallbackClassName="bg-[#EDF1F5] dark:bg-[#1C1C22] text-slate-700 dark:text-gray-200 border border-slate-300 dark:border-[#32323A]"
                      />
                      <div className="min-w-0 flex-1">
                        <h2 className="text-sm font-bold text-slate-900 dark:text-white truncate leading-snug">
                          {displayName}
                          {isSelf && (
                            <span className="ml-1.5 text-xs font-medium text-blue-600 dark:text-blue-400">
                              (Moi)
                            </span>
                          )}
                        </h2>
                      </div>
                    </div>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-400 dark:text-gray-500 shrink-0 transition-transform duration-150 ${
                        isExpanded ? 'rotate-180 text-blue-600 dark:text-blue-400' : ''
                      }`}
                    />
                  </button>

                  {isExpanded && (
                    <div className="border-t border-slate-200/80 dark:border-[#222226] px-3.5 sm:px-4 py-3.5 space-y-3.5 bg-slate-50/50 dark:bg-[#141417] text-xs">
                      {/* 1. Contact: Phone & Email (hide empty rows) */}
                      {(member.phone || member.email || (!member.phone && (isSelf || canManageGroups))) && (
                        <div className="space-y-2 pb-3 border-b border-slate-200/70 dark:border-[#22222A]">
                          {member.phone ? (
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <div className="flex items-center gap-2 min-w-0 font-mono tabular-nums text-slate-700 dark:text-gray-200">
                                <Phone className="w-3.5 h-3.5 text-slate-500 dark:text-gray-400 shrink-0" />
                                <span className="truncate">{member.phone}</span>
                              </div>
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {telHref && (
                                  <a
                                    href={telHref}
                                    aria-label={`Appeler ${displayName}`}
                                    className="px-2.5 py-1 rounded-md bg-white dark:bg-[#1C1C22] hover:bg-blue-50 dark:hover:bg-blue-950/50 border border-slate-300 dark:border-[#333] hover:border-blue-400 dark:hover:border-blue-500/60 text-slate-800 dark:text-gray-200 hover:text-blue-700 dark:hover:text-blue-300 text-[11px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                                  >
                                    <Phone className="w-3 h-3 shrink-0" />
                                    <span>Appeler</span>
                                  </a>
                                )}
                                {waHref && (
                                  <a
                                    href={waHref}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    aria-label={`Écrire sur WhatsApp à ${displayName}`}
                                    className="px-2.5 py-1 rounded-md bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 border border-emerald-300 dark:border-emerald-700/60 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                                  >
                                    <MessageCircle className="w-3 h-3 shrink-0" />
                                    <span>WhatsApp</span>
                                  </a>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleCopyContact(member.phone!, 'Numéro')}
                                  title="Copier le numéro"
                                  aria-label={`Copier le numéro de ${displayName}`}
                                  className="px-2 py-1 rounded-md bg-white dark:bg-[#1C1C22] hover:bg-slate-100 dark:hover:bg-[#25252B] border border-slate-300 dark:border-[#333] text-slate-700 dark:text-gray-300 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                                >
                                  <Copy className="w-3 h-3 shrink-0" />
                                  <span>Copier</span>
                                </button>
                              </div>
                            </div>
                          ) : (isSelf || canManageGroups) ? (
                            <button
                              type="button"
                              onClick={() => openEditModal(member)}
                              className="px-2.5 py-1 rounded-md bg-white dark:bg-[#1C1C22] hover:bg-slate-100 dark:hover:bg-[#25252B] border border-slate-300 dark:border-[#333] text-slate-700 dark:text-gray-200 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                            >
                              <Plus className="w-3 h-3 shrink-0" />
                              <span>{isSelf ? 'Ajouter mon numéro' : 'Ajouter un numéro'}</span>
                            </button>
                          ) : null}

                          {member.email && (
                            <div className={`flex items-center justify-between gap-2 flex-wrap ${member.phone || (!member.phone && (isSelf || canManageGroups)) ? 'pt-2 border-t border-slate-200/60 dark:border-[#23232A]' : ''}`}>
                              <div className="flex items-center gap-2 min-w-0 font-mono text-slate-600 dark:text-gray-300">
                                <Mail className="w-3.5 h-3.5 text-slate-500 dark:text-gray-400 shrink-0" />
                                <span className="truncate">{member.email}</span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <a
                                  href={`mailto:${member.email}`}
                                  aria-label={`Écrire un email à ${displayName}`}
                                  className="px-2.5 py-1 rounded-md bg-white dark:bg-[#1C1C22] hover:bg-blue-50 dark:hover:bg-blue-950/50 border border-slate-300 dark:border-[#333] hover:border-blue-400 dark:hover:border-blue-500/60 text-slate-700 dark:text-gray-200 hover:text-blue-700 dark:hover:text-blue-300 text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap transition-colors"
                                >
                                  <Mail className="w-3 h-3 shrink-0" />
                                  <span>Écrire</span>
                                </a>
                                <button
                                  type="button"
                                  onClick={() => handleCopyContact(member.email, 'Email')}
                                  title="Copier l'email"
                                  aria-label={`Copier l'email de ${displayName}`}
                                  className="px-2 py-1 rounded-md bg-white dark:bg-[#1C1C22] hover:bg-slate-100 dark:hover:bg-[#25252B] border border-slate-300 dark:border-[#333] text-slate-700 dark:text-gray-300 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                                >
                                  <Copy className="w-3 h-3 shrink-0" />
                                  <span>Copier</span>
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {/* 2. Skills & Teams (only non-empty sections) */}
                      {(instruments.length > 0 || vocalRoles.length > 0 || member.vocalProfile || regieRoles.length > 0 || memberTeamsList.length > 0) && (
                        <div className="space-y-2">
                          {instruments.length > 0 && (
                            <div className="flex items-start gap-2">
                              <Music2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                              <div className="min-w-0 text-slate-700 dark:text-gray-300">
                                <span className="text-slate-500 dark:text-gray-400">Instruments : </span>
                                {instruments.join(' · ')}
                              </div>
                            </div>
                          )}

                          {(vocalRoles.length > 0 || member.vocalProfile) && (
                            <div className="flex items-start gap-2">
                              <Mic2 className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400 shrink-0 mt-0.5" />
                              <div className="min-w-0 text-slate-700 dark:text-gray-300 space-y-0.5">
                                {vocalRoles.length > 0 && (
                                  <div>
                                    <span className="text-slate-500 dark:text-gray-400">Rôles vocaux : </span>
                                    {vocalRoles.join(' · ')}
                                  </div>
                                )}
                                {member.vocalProfile && (
                                  <div className="text-[11px] text-slate-600 dark:text-gray-400 font-mono tabular-nums">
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
                              <div className="min-w-0 text-slate-700 dark:text-gray-300">
                                <span className="text-slate-500 dark:text-gray-400">Régie : </span>
                                {regieRoles.join(' · ')}
                              </div>
                            </div>
                          )}

                          {memberTeamsList.length > 0 && (
                            <div className="flex items-start gap-2">
                              <Layers className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                              <div className="min-w-0 text-slate-700 dark:text-gray-300">
                                <span className="text-slate-500 dark:text-gray-400">Équipes : </span>
                                {teamSummary}
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {/* 3. Library Access (summary + admin direct toggles) */}
                      <div className="pt-2.5 border-t border-slate-200/70 dark:border-[#22222A] space-y-2">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="font-semibold text-slate-700 dark:text-gray-300 flex items-center gap-1.5">
                            <Shield className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                            <span>Accès espace</span>
                          </div>
                          {!canManageGroups && (
                            <span className="text-[11px] text-slate-600 dark:text-gray-400">
                              {isOwner ? 'Propriétaire · Admin' : formatAccessSummary(accesses)}
                            </span>
                          )}
                        </div>

                        {canManageGroups && (
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {ACCESS_ORDER.map(acc => {
                              const active = accesses.includes(acc);
                              return (
                                <button
                                  key={acc}
                                  type="button"
                                  disabled={isOwner}
                                  onClick={() =>
                                    updateUserAccesses(
                                      member.uid,
                                      toggleAccessInList(accesses, acc, isOwner)
                                    )
                                  }
                                  className={`px-2.5 py-1 rounded-md border text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                                    active
                                      ? 'bg-blue-600 text-white border-blue-500'
                                      : 'bg-white dark:bg-[#17171C] border-slate-200 dark:border-[#2A2A32] text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                                  }`}
                                >
                                  {ACCESS_DEFINITIONS[acc].shortLabel}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {/* 4. Upcoming Services (hide if empty) */}
                      {upcoming.length > 0 && (
                        <div className="pt-2.5 border-t border-slate-200/70 dark:border-[#22222A] space-y-2">
                          <div className="font-semibold text-slate-700 dark:text-gray-300 flex items-center gap-1.5">
                            <Calendar className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                            <span>Prochains services</span>
                          </div>
                          <div className="divide-y divide-slate-200 dark:divide-[#202026] border border-slate-200 dark:border-[#242429] rounded-lg bg-white dark:bg-[#111113] overflow-hidden">
                            {upcoming.slice(0, 6).map((item, idx) => (
                              <button
                                key={`${item.targetId}-${idx}`}
                                type="button"
                                onClick={() => {
                                  setSelectedPlanningTargetId(item.targetId);
                                  setActiveTab('planning');
                                }}
                                className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-slate-50 dark:hover:bg-[#18181D] cursor-pointer transition-colors"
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
                        </div>
                      )}

                      {/* 5. Edit action (no "Voir la fiche" button) */}
                      {editable && (
                        <div className="pt-2 border-t border-slate-200/70 dark:border-[#22222A] flex justify-end">
                          <button
                            type="button"
                            onClick={() => openEditModal(member)}
                            className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#1C1C1E] hover:bg-slate-100 dark:hover:bg-[#25252B] border border-slate-300 dark:border-[#333] text-slate-700 dark:text-gray-200 text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
                            aria-label={`Modifier la fiche de ${displayName}`}
                          >
                            <Edit3 className="w-3 h-3 shrink-0" />
                            <span>Modifier</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            };

            return (
              <div className={`space-y-4 w-full ${!searchQuery.trim() ? 'pr-7 sm:pr-10 lg:pr-0' : ''}`}>
                {!searchQuery.trim() ? (
                  alphabeticalMemberGroups.map((group) => (
                    <div
                      key={group.letter}
                      id={`member-section-letter-${group.letter}`}
                      data-letter-section={group.letter}
                      className="scroll-mt-24 [content-visibility:auto] [contain-intrinsic-size:auto_180px]"
                    >
                      <div className="sticky top-[var(--app-header-offset)] z-20 py-1.5 px-3 bg-[#F4F6F9]/95 dark:bg-[#0A0A0B]/95 backdrop-blur-md border-b border-slate-200 dark:border-[#222224] flex items-center justify-between mb-2 rounded-lg">
                        <button
                          type="button"
                          onClick={() => handleOpenMemberAlphabetGrid(group.letter)}
                          className="w-7 h-7 rounded-md bg-blue-600 hover:bg-blue-500 active:scale-95 text-white font-black text-sm flex items-center justify-center shadow-xs transition-all cursor-pointer"
                          title="Ouvrir la grille A–Z"
                          aria-label={`Lettre ${group.letter} — ouvrir la grille alphabétique`}
                        >
                          {group.letter}
                        </button>
                      </div>
                      <div className="flex flex-col gap-2 w-full">
                        {group.members.map((member, index) => renderMemberRow(member, index))}
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="flex flex-col gap-2 w-full">
                    {filteredMembers.map((member, index) => renderMemberRow(member, index))}
                  </div>
                )}
              </div>
            );
          })()}

          {/* Modal: Grille alphabétique A-Z rapide */}
          <AnimatePresence>
            {isAlphabetGridOpen && (
              <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="member-alphabet-grid-title"
                onClick={() => setIsAlphabetGridOpen(false)}
                className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
              >
                <motion.div
                  {...POPOVER_MOTION}
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-w-sm bg-white dark:bg-[#141416] border border-slate-200 dark:border-[#2A2A2D] rounded-2xl shadow-2xl p-4 sm:p-5"
                >
                  <div className="flex items-center justify-between gap-3 mb-3">
                    <div>
                      <h3
                        id="member-alphabet-grid-title"
                        className="text-sm font-bold text-slate-900 dark:text-white tracking-tight"
                      >
                        Index alphabétique
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-gray-400 tabular-nums mt-0.5">
                        {filteredMembers.length} membre{filteredMembers.length > 1 ? 's' : ''} · {alphabeticalMemberGroups.length} lettre{alphabeticalMemberGroups.length > 1 ? 's' : ''} active{alphabeticalMemberGroups.length > 1 ? 's' : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsAlphabetGridOpen(false)}
                      className="w-8 h-8 rounded-lg text-slate-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#222226] flex items-center justify-center transition-colors cursor-pointer"
                      aria-label="Fermer l'index alphabétique"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-6 sm:grid-cols-7 gap-1.5">
                    {ALL_LETTERS.map((letter) => {
                      const count = letterMemberCounts.get(letter) ?? 0;
                      const hasMembers = count > 0;
                      const isActive = gridActiveLetter === letter;
                      return (
                        <button
                          key={letter}
                          type="button"
                          disabled={!hasMembers}
                          onClick={() => {
                            if (!hasMembers) return;
                            setIsAlphabetGridOpen(false);
                            scrollToMemberLetter(letter, 'smooth');
                          }}
                          className={`min-h-[36px] rounded-lg flex flex-col items-center justify-center transition-all duration-150 ${
                            isActive
                              ? 'bg-blue-600 text-white shadow-sm ring-2 ring-blue-500/30 cursor-pointer'
                              : hasMembers
                                ? 'bg-slate-100 dark:bg-[#1E1E22] text-slate-900 dark:text-white hover:bg-blue-600 hover:text-white cursor-pointer active:scale-95'
                                : 'text-slate-400/40 dark:text-gray-600/40 cursor-not-allowed'
                          }`}
                          title={hasMembers ? `${letter} : ${count} membre${count > 1 ? 's' : ''}` : `Aucun membre en ${letter}`}
                        >
                          <span className="text-sm font-bold leading-none">{letter}</span>
                          {hasMembers && (
                            <span className={`text-[9px] font-mono tabular-nums mt-1 leading-none ${
                              isActive ? 'text-blue-100' : 'opacity-60'
                            }`}>
                              {count}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </motion.div>
              </div>
            )}
          </AnimatePresence>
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
            role="dialog"
            aria-modal="true"
            aria-label={`Fiche de ${formatMemberDisplayName(inspectingMember, 'Membre')}`}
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

                <div className="flex items-center gap-1.5 shrink-0">
                  {canEditMember(inspectingMember) && (
                    <button
                      type="button"
                      onClick={() => openEditModal(inspectingMember)}
                      className="px-2.5 py-1.5 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#252529] border border-slate-300 dark:border-[#333] text-xs font-semibold text-slate-800 dark:text-gray-200 flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Modifier</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setInspectingMember(null)}
                    className="w-8 h-8 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#252529] border border-slate-300 dark:border-[#333] text-slate-600 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white flex items-center justify-center cursor-pointer transition-colors"
                    aria-label="Fermer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Contact quick actions strip */}
              <div className="px-5 py-3 border-b border-slate-200 dark:border-[#222224] bg-[#F8FAFC] dark:bg-[#151519] space-y-2 text-xs">
                {(() => {
                  const telHref = buildTelHref(inspectingMember.phone);
                  const waHref = buildWhatsAppHref(inspectingMember.phone);
                  const isSelfInspect = currentUser?.uid === inspectingMember.uid;
                  return (
                    <>
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2 min-w-0 font-mono tabular-nums text-slate-700 dark:text-gray-200">
                          <Phone className="w-3.5 h-3.5 text-slate-500 dark:text-gray-400 shrink-0" />
                          {inspectingMember.phone ? (
                            <span className="truncate">{inspectingMember.phone}</span>
                          ) : (
                            <span className="font-sans text-slate-400 dark:text-gray-500">
                              Aucun numéro renseigné
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {telHref && (
                            <a
                              href={telHref}
                              className="px-2.5 py-1 rounded-md bg-white dark:bg-[#1C1C22] hover:bg-blue-50 dark:hover:bg-blue-950/50 border border-slate-300 dark:border-[#333] hover:border-blue-400 dark:hover:border-blue-500/60 text-slate-800 dark:text-gray-200 hover:text-blue-700 dark:hover:text-blue-300 font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                            >
                              <Phone className="w-3 h-3" />
                              <span>Appeler</span>
                            </a>
                          )}
                          {waHref && (
                            <a
                              href={waHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2.5 py-1 rounded-md bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 border border-emerald-300 dark:border-emerald-700/60 text-emerald-700 dark:text-emerald-300 font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                            >
                              <MessageCircle className="w-3 h-3" />
                              <span>WhatsApp</span>
                            </a>
                          )}
                          {inspectingMember.phone && (
                            <button
                              type="button"
                              onClick={() => handleCopyContact(inspectingMember.phone!, 'Numéro')}
                              className="px-2 py-1 rounded-md bg-white dark:bg-[#1C1C22] hover:bg-slate-100 dark:hover:bg-[#25252B] border border-slate-300 dark:border-[#333] text-slate-700 dark:text-gray-300 font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                            >
                              <Copy className="w-3 h-3" />
                              <span>Copier</span>
                            </button>
                          )}
                          {!inspectingMember.phone && (isSelfInspect || canManageGroups) && (
                            <button
                              type="button"
                              onClick={() => openEditModal(inspectingMember)}
                              className="px-2.5 py-1 rounded-md bg-white dark:bg-[#1C1C22] hover:bg-slate-100 dark:hover:bg-[#25252B] border border-slate-300 dark:border-[#333] text-slate-700 dark:text-gray-200 font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                            >
                              <Plus className="w-3 h-3" />
                              <span>{isSelfInspect ? 'Ajouter mon numéro' : 'Ajouter un numéro'}</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {inspectingMember.email && (
                        <div className="flex items-center justify-between gap-2 flex-wrap pt-2 border-t border-slate-200/70 dark:border-[#23232A]">
                          <div className="flex items-center gap-2 min-w-0 font-mono text-slate-600 dark:text-gray-300">
                            <Mail className="w-3.5 h-3.5 text-slate-500 dark:text-gray-400 shrink-0" />
                            <span className="truncate">{inspectingMember.email}</span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <a
                              href={`mailto:${inspectingMember.email}`}
                              className="px-2.5 py-1 rounded-md bg-white dark:bg-[#1C1C22] hover:bg-blue-50 dark:hover:bg-blue-950/50 border border-slate-300 dark:border-[#333] hover:border-blue-400 dark:hover:border-blue-500/60 text-slate-700 dark:text-gray-200 hover:text-blue-700 dark:hover:text-blue-300 font-semibold inline-flex items-center gap-1 whitespace-nowrap transition-colors"
                            >
                              <Mail className="w-3 h-3" />
                              <span>Écrire</span>
                            </a>
                            <button
                              type="button"
                              onClick={() => handleCopyContact(inspectingMember.email, 'Email')}
                              className="px-2 py-1 rounded-md bg-white dark:bg-[#1C1C22] hover:bg-slate-100 dark:hover:bg-[#25252B] border border-slate-300 dark:border-[#333] text-slate-700 dark:text-gray-300 font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                            >
                              <Copy className="w-3 h-3" />
                              <span>Copier</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </>
                  );
                })()}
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
                      <span>Accès espace</span>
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
            role="dialog"
            aria-modal="true"
            aria-label={`Modifier ${formatMemberDisplayName(editingMember, 'Membre')}`}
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
                  aria-label="Fermer"
                  className="w-8 h-8 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#252529] border border-slate-300 dark:border-[#333] text-slate-600 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white flex items-center justify-center cursor-pointer transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveProfile} className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
                {canEditEditingMemberIdentity && (
                  <div className="space-y-2.5 pb-3 border-b border-slate-200 dark:border-[#222224]">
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

                    <div className="space-y-1">
                      <label
                        htmlFor="member-edit-phone"
                        className="font-semibold text-slate-700 dark:text-gray-300 flex items-center gap-1.5"
                      >
                        <Phone className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        <span>Téléphone (Appel &amp; WhatsApp)</span>
                      </label>
                      <input
                        id="member-edit-phone"
                        type="tel"
                        inputMode="tel"
                        value={draftPhone}
                        onChange={(e) => {
                          setDraftPhone(e.target.value);
                          if (phoneError) setPhoneError(null);
                        }}
                        placeholder="+33 6 12 34 56 78 ou 06 12 34 56 78"
                        maxLength={PHONE_MAX_LENGTH}
                        className="w-full bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-md px-2.5 py-1.5 text-xs font-mono tabular-nums text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                      />
                      <p className="text-[11px] text-slate-500 dark:text-gray-400">
                        Visible uniquement par les membres de cet espace. Format international recommandé hors France.
                      </p>
                      {phoneError && (
                        <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
                          {phoneError}
                        </p>
                      )}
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
                          title="Modifier les rôles Régie de cet espace"
                          aria-label="Modifier les rôles Régie de cet espace"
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
                      <div className="p-2.5 rounded-lg bg-[#F4F6F9] dark:bg-[#17171C] border border-slate-200 dark:border-[#2A2A32] space-y-1.5">
                        <div className="text-[10px] font-medium text-slate-600 dark:text-gray-400">
                          Pôles assignés automatiquement selon les compétences choisies :
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {draftInferredPoleEntries.map(entry => {
                            const badgeTone =
                              entry.pole === 'musique'
                                ? 'bg-blue-500/15 border-blue-500/30 text-blue-700 dark:text-blue-300'
                                : entry.pole === 'chant'
                                  ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-cyan-500/15 border-cyan-500/30 text-cyan-700 dark:text-cyan-300';
                            return (
                              <span
                                key={entry.pole}
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-semibold ${badgeTone}`}
                              >
                                <span>{poleMetaMap[entry.pole].shortLabel}</span>
                                <span className="opacity-60">·</span>
                                <span className="font-medium truncate max-w-[220px]">{entry.roleLabel}</span>
                              </span>
                            );
                          })}
                        </div>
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
                        <span>Accès espace</span>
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
                    className="px-3.5 py-1.5 rounded-lg font-semibold bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#25252B] border border-slate-300 dark:border-[#333] text-slate-700 dark:text-gray-200 cursor-pointer transition-colors"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="px-4 py-1.5 rounded-lg font-semibold bg-blue-600 hover:bg-blue-500 border border-blue-500 text-white disabled:opacity-50 flex items-center gap-1.5 cursor-pointer transition-colors"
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
            role="dialog"
            aria-modal="true"
            aria-label="Équipes types"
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
                  className="w-8 h-8 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#252529] border border-slate-300 dark:border-[#333] text-slate-600 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white flex items-center justify-center cursor-pointer transition-colors"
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
                      Aucune équipe créée pour cet espace.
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
                          className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/30 text-blue-700 dark:text-blue-300 transition-colors cursor-pointer"
                        >
                          Tout cocher
                        </button>
                        <button
                          type="button"
                          onClick={() => setTeamDraftMemberIds([])}
                          className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-[#EDF1F5] dark:bg-[#1C1C22] hover:bg-slate-200 dark:hover:bg-[#27272F] border border-slate-300 dark:border-[#32323C] text-slate-700 dark:text-gray-300 transition-colors cursor-pointer"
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
