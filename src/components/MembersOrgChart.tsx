import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import QRCode from 'qrcode';
import { AppSelect } from './AppSelect';
import { useEscapeKey } from '../utils/useEscapeKey';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Edit3,
  Eye,
  GitBranch,
  KeyRound,
  Layers,
  Link2,
  MapPin,
  Mic2,
  Monitor,
  Music2,
  Plus,
  QrCode,
  Search,
  Trash2,
  UserPlus,
  Users,
  X
} from 'lucide-react';
import {
  Group,
  MemberSkillsConfig,
  PlanningLocation,
  PlanningPole,
  PlanningTeam,
  UserProfile
} from '../types';
import { ACCESS_DEFINITIONS, formatAccessSummary } from '../utils/accessUtils';
import { UserAvatar } from '../utils/avatarPresets';
import {
  MEMBER_GROUP_COLORS,
  normalizeMemberGroupColor
} from '../utils/memberGroupsUtils';
import { compareMembersByFirstName, formatMemberDisplayName } from '../utils/memberNameUtils';
import {
  buildTeamOrgData,
  upsertMembersInTeamPole
} from '../utils/orgChartUtils';
import {
  PLANNING_POLE_ORDER,
  buildPlanningPoleMetaMap,
  resolvePlanningLocationAddress
} from '../utils/planningUtils';
import { PlanningDirectionsLink } from './PlanningLogisticsControls';
import { includesAllTokensIgnoreAccents } from '../utils/songSearchUtils';
import { MODAL_BACKDROP_MOTION, MODAL_PANEL_MOTION } from '../utils/motionPresets';

const POLE_ICONS: Record<PlanningPole, React.FC<{ className?: string }>> = {
  musique: Music2,
  chant: Mic2,
  regie: Monitor
};

interface MembersOrgChartProps {
  allUsers: UserProfile[];
  currentUser: UserProfile | null;
  currentGroup: Group | null;
  planningTeams: PlanningTeam[];
  planningLocations: PlanningLocation[];
  memberSkillsConfig?: MemberSkillsConfig | null;
  canManageTeams: boolean;
  canEditMember: (member: UserProfile) => boolean;
  addModalTrigger?: number;
  onInspectMember: (member: UserProfile) => void;
  onEditMember: (member: UserProfile) => void;
  onEditTeam: (team: PlanningTeam) => void;
  onDeleteTeam: (teamId: string) => Promise<void>;
  onUpdatePlanningTeam: (
    id: string,
    data: Partial<Pick<PlanningTeam, 'members'>>
  ) => Promise<void>;
  onCreatePlanningTeam: (
    data: Omit<PlanningTeam, 'id' | 'groupId' | 'createdAt' | 'updatedAt'>
  ) => Promise<string>;
}

export const MembersOrgChart: React.FC<MembersOrgChartProps> = ({
  allUsers,
  currentUser,
  currentGroup,
  planningTeams,
  planningLocations,
  memberSkillsConfig,
  canManageTeams,
  canEditMember,
  addModalTrigger = 0,
  onInspectMember,
  onEditMember,
  onEditTeam,
  onDeleteTeam,
  onUpdatePlanningTeam,
  onCreatePlanningTeam
}) => {
  const [collapsedTeamIds, setCollapsedTeamIds] = useState<Record<string, boolean>>({});
  const [confirmDeleteTeamId, setConfirmDeleteTeamId] = useState<string | null>(null);

  // Add / Assign / Invite modal state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [addModalTab, setAddModalTab] = useState<'assign' | 'invite'>(
    canManageTeams ? 'assign' : 'invite'
  );
  const [targetTeamMode, setTargetTeamMode] = useState<'existing' | 'new'>('existing');
  const [selectedTeamId, setSelectedTeamId] = useState<string>('');
  const [newTeamName, setNewTeamName] = useState('');
  const [selectedPole, setSelectedPole] = useState<PlanningPole>('musique');
  const [roleLabelInput, setRoleLabelInput] = useState('');
  const [selectedUids, setSelectedUids] = useState<string[]>([]);
  const [modalMemberSearch, setModalMemberSearch] = useState('');
  const [onlyUnassignedInModal, setOnlyUnassignedInModal] = useState(false);
  const [isSavingAssign, setIsSavingAssign] = useState(false);

  // Invite link & QR state
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copiedType, setCopiedType] = useState<'link' | 'code' | null>(null);

  const usersByUid = useMemo(() => new Map(allUsers.map(u => [u.uid, u])), [allUsers]);
  const poleMetaMap = useMemo(
    () => buildPlanningPoleMetaMap(memberSkillsConfig, currentGroup),
    [memberSkillsConfig, currentGroup]
  );

  const teamOrgData = useMemo(
    () =>
      buildTeamOrgData({
        allUsers,
        planningTeams,
        currentGroup
      }),
    [allUsers, planningTeams, currentGroup]
  );

  const unassignedUidSet = useMemo(
    () => new Set(teamOrgData.unassignedMembers.map(u => u.member.uid)),
    [teamOrgData.unassignedMembers]
  );

  const inviteCode = currentGroup?.inviteCode || '';
  const shareUrl =
    typeof window !== 'undefined' && inviteCode
      ? `${window.location.origin}/?inviteCode=${encodeURIComponent(inviteCode)}`
      : inviteCode;

  useEffect(() => {
    if (!isAddModalOpen || addModalTab !== 'invite' || !shareUrl) return;
    let cancelled = false;
    QRCode.toDataURL(shareUrl, {
      width: 240,
      margin: 2,
      color: { dark: '#09090B', light: '#FFFFFF' }
    })
      .then(url => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [isAddModalOpen, addModalTab, shareUrl]);

  useEscapeKey(isAddModalOpen, () => setIsAddModalOpen(false));

  const toggleCollapseTeam = (teamId: string) => {
    setCollapsedTeamIds(prev => ({ ...prev, [teamId]: !prev[teamId] }));
  };

  const allTeamsCollapsed =
    teamOrgData.teamNodes.length > 0 &&
    teamOrgData.teamNodes.every(node => collapsedTeamIds[node.team.id]);

  const toggleAllTeams = () => {
    if (allTeamsCollapsed) {
      setCollapsedTeamIds({});
      return;
    }
    const next: Record<string, boolean> = {};
    for (const node of teamOrgData.teamNodes) {
      next[node.team.id] = true;
    }
    setCollapsedTeamIds(next);
  };

  const openAddModal = (options?: {
    tab?: 'assign' | 'invite';
    teamId?: string;
    pole?: PlanningPole;
    preselectUids?: string[];
  }) => {
    const defaultTab = options?.tab || (canManageTeams ? 'assign' : 'invite');
    setAddModalTab(defaultTab);
    if (planningTeams.length > 0) {
      setTargetTeamMode('existing');
      setSelectedTeamId(options?.teamId || planningTeams[0].id);
    } else {
      setTargetTeamMode('new');
      setSelectedTeamId('');
    }
    setNewTeamName('');
    setSelectedPole(options?.pole || 'musique');
    setRoleLabelInput('');
    setSelectedUids(options?.preselectUids || []);
    setModalMemberSearch('');
    setOnlyUnassignedInModal(Boolean((options?.preselectUids?.length ?? 0) === 0 && unassignedUidSet.size > 0));
    setIsAddModalOpen(true);
  };

  useEffect(() => {
    if (addModalTrigger > 0) {
      openAddModal();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [addModalTrigger]);

  const modalFilteredUsers = useMemo(() => {
    const q = modalMemberSearch.trim();
    const sorted = [...allUsers].sort((a, b) => {
      const aUnassigned = unassignedUidSet.has(a.uid) ? 0 : 1;
      const bUnassigned = unassignedUidSet.has(b.uid) ? 0 : 1;
      if (aUnassigned !== bUnassigned) return aUnassigned - bUnassigned;
      return compareMembersByFirstName(a, b);
    });

    return sorted.filter(u => {
      if (onlyUnassignedInModal && !unassignedUidSet.has(u.uid) && !selectedUids.includes(u.uid)) {
        return false;
      }
      if (!q) return true;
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
  }, [allUsers, modalMemberSearch, onlyUnassignedInModal, unassignedUidSet, selectedUids]);

  const handleConfirmAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageTeams || isSavingAssign || selectedUids.length === 0) return;

    setIsSavingAssign(true);
    try {
      if (targetTeamMode === 'new' || planningTeams.length === 0) {
        const cleanTeamName = newTeamName.trim();
        if (!cleanTeamName) return;
        const members = upsertMembersInTeamPole({
          existingMembers: [],
          targetUids: selectedUids,
          pole: selectedPole,
          roleLabel: roleLabelInput,
          usersByUid,
          currentGroup
        });
        await onCreatePlanningTeam({
          name: cleanTeamName,
          color: 'blue',
          members
        });
      } else {
        const targetTeam = planningTeams.find(t => t.id === selectedTeamId);
        if (!targetTeam) return;
        const updatedMembers = upsertMembersInTeamPole({
          existingMembers: targetTeam.members || [],
          targetUids: selectedUids,
          pole: selectedPole,
          roleLabel: roleLabelInput,
          usersByUid,
          currentGroup
        });
        await onUpdatePlanningTeam(targetTeam.id, { members: updatedMembers });
      }
      setIsAddModalOpen(false);
    } finally {
      setIsSavingAssign(false);
    }
  };

  const handleCopyInvite = (type: 'link' | 'code') => {
    const value = type === 'link' ? shareUrl : inviteCode;
    if (!value) return;
    navigator.clipboard.writeText(value);
    setCopiedType(type);
    setTimeout(() => setCopiedType(null), 2000);
  };

  const handleMemberNodeActivate = (member: UserProfile) => {
    if (canEditMember(member)) {
      onEditMember(member);
    } else {
      onInspectMember(member);
    }
  };

  return (
    <div className="space-y-4">
      <div className="space-y-0">
        {/* Root Node: Bibliothèque */}
        <div className="flex flex-col items-center">
          <div className="w-full max-w-2xl bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2 min-w-0">
                <GitBranch className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  {currentGroup?.name || 'Bibliothèque'}
                </h2>
              </div>
              <div className="text-xs text-slate-500 dark:text-gray-400 font-mono tabular-nums flex items-center gap-2 flex-wrap">
                <span>{teamOrgData.totalMembers} membre{teamOrgData.totalMembers > 1 ? 's' : ''}</span>
                <span aria-hidden="true">·</span>
                <span>{teamOrgData.totalTeams} équipe{teamOrgData.totalTeams > 1 ? 's' : ''}</span>
                <span aria-hidden="true">·</span>
                <span>{teamOrgData.totalUnassigned} hors équipe</span>
              </div>
            </div>

            {teamOrgData.teamNodes.length > 0 && (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={toggleAllTeams}
                  className="px-3 py-1.5 rounded-lg bg-[#F4F6F9] dark:bg-[#17171C] hover:bg-slate-200 dark:hover:bg-[#22222A] border border-slate-200 dark:border-[#2A2A32] text-xs font-semibold text-slate-700 dark:text-gray-300 cursor-pointer whitespace-nowrap"
                >
                  {allTeamsCollapsed ? 'Tout déplier' : 'Tout replier'}
                </button>
              </div>
            )}
          </div>

          {/* Vertical Trunk Stem */}
          <div className="w-px h-5 bg-slate-300 dark:bg-[#2E2E38]" aria-hidden="true" />
        </div>

        {/* Empty state when no teams and no unassigned members */}
        {teamOrgData.teamNodes.length === 0 && teamOrgData.unassignedMembers.length === 0 ? (
          <div className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl p-10 text-center space-y-2">
            <Users className="w-8 h-8 text-slate-400 mx-auto" />
            <p className="text-sm font-semibold text-slate-800 dark:text-gray-200">
              Aucun membre ou équipe enregistré
            </p>
            <p className="text-xs text-slate-500 dark:text-gray-400">
              Créez une nouvelle équipe ou invitez des membres depuis l&apos;en-tête.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {teamOrgData.teamNodes.length > 0 && (
              <div className="relative">
                <div
                  className="hidden sm:block h-px bg-slate-300 dark:bg-[#2E2E38] mx-8 mb-4"
                  aria-hidden="true"
                />
                <div className="space-y-4">
                  {teamOrgData.teamNodes.map(node => {
                    const { team, poles, activeCount } = node;
                    const isCollapsed = Boolean(collapsedTeamIds[team.id]);
                    const colorMeta = MEMBER_GROUP_COLORS[normalizeMemberGroupColor(team.color)];
                    const teamDefaultAddr = resolvePlanningLocationAddress(
                      team.defaultLocation,
                      team.defaultLocationAddress,
                      planningLocations
                    );

                    return (
                      <section
                        key={team.id}
                        aria-label={`Équipe ${team.name}`}
                        className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl overflow-hidden"
                      >
                        {/* Team Header Node */}
                        <div className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-[#F8FAFC] dark:bg-[#151519] border-b border-slate-200 dark:border-[#222224]">
                          <div className="flex items-start sm:items-center gap-2.5 min-w-0">
                            <button
                              type="button"
                              onClick={() => toggleCollapseTeam(team.id)}
                              aria-expanded={!isCollapsed}
                              aria-label={isCollapsed ? `Déplier ${team.name}` : `Replier ${team.name}`}
                              className="p-1 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-[#24242C] cursor-pointer shrink-0"
                            >
                              {isCollapsed ? (
                                <ChevronRight className="w-4 h-4" />
                              ) : (
                                <ChevronDown className="w-4 h-4" />
                              )}
                            </button>

                            <span
                              className={`w-2.5 h-2.5 rounded-xs shrink-0 ${colorMeta.dotClass}`}
                              aria-hidden="true"
                            />

                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                                  {team.name}
                                </h3>
                                <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-gray-400">
                                  {activeCount} membre{activeCount > 1 ? 's' : ''} · {poles.musique.length}M · {poles.chant.length}C · {poles.regie.length}R
                                </span>
                              </div>
                              {(team.description || team.defaultLocation) && (
                                <div className="text-[11px] text-slate-500 dark:text-gray-400 flex items-center gap-2 flex-wrap mt-0.5">
                                  {team.description && <span>{team.description}</span>}
                                  {team.description && team.defaultLocation && (
                                    <span aria-hidden="true">·</span>
                                  )}
                                  {team.defaultLocation && (
                                    <>
                                      <span className="inline-flex items-center gap-1">
                                        <MapPin className="w-3 h-3 shrink-0" />
                                        <span>{team.defaultLocation}</span>
                                      </span>
                                      {teamDefaultAddr && (
                                        <PlanningDirectionsLink destination={teamDefaultAddr} compact />
                                      )}
                                    </>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>

                          {canManageTeams && (
                            <div className="flex items-center gap-1.5 shrink-0 pl-7 sm:pl-0">
                              <button
                                type="button"
                                onClick={() => openAddModal({ tab: 'assign', teamId: team.id })}
                                className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>Affecter</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => onEditTeam(team)}
                                title="Modifier l'équipe"
                                aria-label={`Modifier l'équipe ${team.name}`}
                                className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#1C1C1E] hover:bg-slate-100 dark:hover:bg-[#252529] border border-slate-200 dark:border-[#333] text-xs font-medium text-slate-700 dark:text-gray-300 flex items-center gap-1 cursor-pointer whitespace-nowrap"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                                <span>Éditer</span>
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  if (confirmDeleteTeamId === team.id) {
                                    await onDeleteTeam(team.id);
                                    setConfirmDeleteTeamId(null);
                                  } else {
                                    setConfirmDeleteTeamId(team.id);
                                  }
                                }}
                                title={
                                  confirmDeleteTeamId === team.id
                                    ? 'Confirmer la suppression'
                                    : "Supprimer l'équipe"
                                }
                                aria-label={
                                  confirmDeleteTeamId === team.id
                                    ? `Confirmer la suppression de ${team.name}`
                                    : `Supprimer l'équipe ${team.name}`
                                }
                                className={`p-1.5 rounded-lg border cursor-pointer transition-colors ${
                                  confirmDeleteTeamId === team.id
                                    ? 'bg-rose-600 text-white border-rose-500'
                                    : 'bg-white dark:bg-[#1C1C1E] text-rose-600 dark:text-rose-400 border-slate-200 dark:border-[#333] hover:bg-rose-500/10'
                                }`}
                              >
                                {confirmDeleteTeamId === team.id ? (
                                  <Check className="w-3.5 h-3.5" />
                                ) : (
                                  <Trash2 className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                          )}
                        </div>

                        {/* 3 Pole Sub-Branches */}
                        {!isCollapsed && (
                            <div className="grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-[#202026]">
                              {PLANNING_POLE_ORDER.map(pole => {
                                const poleMeta = poleMetaMap[pole];
                                const PoleIcon = POLE_ICONS[pole];
                                const entries = poles[pole];

                                return (
                                  <div key={pole} className="p-3.5 space-y-2.5 flex flex-col">
                                    {/* Pole Sub-Header */}
                                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-[#1E1E24]">
                                      <div className="flex items-center gap-2 min-w-0">
                                        <PoleIcon className={`w-3.5 h-3.5 shrink-0 ${poleMeta.accentText}`} />
                                        <span className="text-xs font-bold text-slate-800 dark:text-gray-200 truncate">
                                          {poleMeta.label}
                                        </span>
                                        <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-gray-400">
                                          {entries.length}
                                        </span>
                                      </div>

                                      {canManageTeams && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            openAddModal({ tab: 'assign', teamId: team.id, pole })
                                          }
                                          title={`Ajouter un membre au pôle ${poleMeta.label}`}
                                          aria-label={`Ajouter un membre au pôle ${poleMeta.label} de ${team.name}`}
                                          className="p-1 rounded-md text-slate-500 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-[#1C1C22] cursor-pointer shrink-0"
                                        >
                                          <Plus className="w-3.5 h-3.5" />
                                        </button>
                                      )}
                                    </div>

                                    {/* Pole Member Leaves */}
                                    {entries.length === 0 ? (
                                      <div className="py-4 px-2 text-center space-y-2 flex-1 flex flex-col items-center justify-center">
                                        <span className="text-xs text-slate-400 dark:text-gray-500">
                                          {poleMeta.emptyLabel}
                                        </span>
                                        {canManageTeams && (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              openAddModal({ tab: 'assign', teamId: team.id, pole })
                                            }
                                            className="px-2.5 py-1 rounded-md text-xs font-semibold bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/30 text-blue-700 dark:text-blue-300 transition-colors cursor-pointer"
                                          >
                                            + Affecter à ce pôle
                                          </button>
                                        )}
                                      </div>
                                    ) : (
                                      <div className="divide-y divide-slate-100 dark:divide-[#1D1D22]">
                                        {entries.map(entry => {
                                          const { member, teamEntry, displayName, accesses, isOwner } =
                                            entry;
                                          const isSelf = currentUser?.uid === member.uid;
                                          const editable = canEditMember(member);
                                          const skills = [
                                            ...(member.instruments || []),
                                            ...(member.vocalRoles || []),
                                            ...(member.regieRoles || [])
                                          ]
                                            .filter(Boolean)
                                            .slice(0, 3);

                                          return (
                                            <div
                                              key={`${pole}-${member.uid}`}
                                              className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2 group"
                                            >
                                              <button
                                                type="button"
                                                onClick={() => handleMemberNodeActivate(member)}
                                                className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer rounded-lg p-1 -m-1 hover:bg-slate-50 dark:hover:bg-[#17171C] transition-colors"
                                              >
                                                <UserAvatar
                                                  displayName={displayName}
                                                  sizeClass="w-8 h-8 text-xs"
                                                  iconClass="w-3.5 h-3.5"
                                                  fallbackClassName="bg-[#EDF1F5] dark:bg-[#1C1C22] text-slate-700 dark:text-gray-200 border border-slate-200 dark:border-[#32323A]"
                                                />
                                                <div className="min-w-0 flex-1">
                                                  <div className="text-xs font-semibold text-slate-900 dark:text-white truncate group-hover:text-blue-600 dark:group-hover:text-blue-400">
                                                    {displayName}
                                                    {isSelf && (
                                                      <span className="ml-1 font-medium text-blue-600 dark:text-blue-400">
                                                        (Moi)
                                                      </span>
                                                    )}
                                                  </div>
                                                  <div className="text-[11px] text-slate-500 dark:text-gray-400 truncate">
                                                    <span className="font-medium text-slate-700 dark:text-gray-300">
                                                      {teamEntry.roleLabel || 'Membre'}
                                                    </span>
                                                    <span aria-hidden="true"> · </span>
                                                    <span>
                                                      {isOwner
                                                        ? 'Propriétaire'
                                                        : ACCESS_DEFINITIONS[accesses[0] || 'membre']
                                                            .shortLabel}
                                                    </span>
                                                    {skills.length > 0 && (
                                                      <>
                                                        <span aria-hidden="true"> · </span>
                                                        <span>{skills.join(', ')}</span>
                                                      </>
                                                    )}
                                                  </div>
                                                </div>
                                              </button>

                                              <div className="flex items-center gap-0.5 shrink-0">
                                                <button
                                                  type="button"
                                                  onClick={() => onInspectMember(member)}
                                                  title="Voir la fiche"
                                                  aria-label={`Voir la fiche de ${displayName}`}
                                                  className="p-1.5 rounded-md text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1E1E24] cursor-pointer"
                                                >
                                                  <Eye className="w-3.5 h-3.5" />
                                                </button>
                                                {editable && (
                                                  <button
                                                    type="button"
                                                    onClick={() => onEditMember(member)}
                                                    title="Modifier le membre"
                                                    aria-label={`Modifier ${displayName}`}
                                                    className="p-1.5 rounded-md text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-[#1E1E24] cursor-pointer"
                                                  >
                                                    <Edit3 className="w-3.5 h-3.5" />
                                                  </button>
                                                )}
                                              </div>
                                            </div>
                                          );
                                        })}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </section>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Unassigned / Hors équipe branch */}
              {(teamOrgData.unassignedMembers.length > 0 || teamOrgData.teamNodes.length === 0) && (
                <section
                  aria-label="Membres hors équipe"
                  className="bg-white dark:bg-[#111112] border border-dashed border-slate-300 dark:border-[#2C2C34] rounded-xl p-4 space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <Users className="w-4 h-4 text-slate-500 dark:text-gray-400 shrink-0" />
                        <span>Membres hors équipe</span>
                        <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-gray-400">
                          {teamOrgData.unassignedMembers.length}
                        </span>
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-gray-400">
                        Membres actifs de la bibliothèque non rattachés à une équipe type.
                      </p>
                    </div>

                    {canManageTeams && teamOrgData.unassignedMembers.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          openAddModal({
                            tab: 'assign',
                            preselectUids: teamOrgData.unassignedMembers
                              .slice(0, 1)
                              .map(u => u.member.uid)
                          })
                        }
                        className="px-3 py-1.5 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#252529] border border-slate-300 dark:border-[#333] text-xs font-semibold text-slate-800 dark:text-gray-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>Affecter à une équipe</span>
                      </button>
                    )}
                  </div>

                  {teamOrgData.unassignedMembers.length === 0 ? (
                    <div className="py-4 text-center text-xs text-slate-500 dark:text-gray-400">
                      Tous les membres de la bibliothèque sont affectés à au moins une équipe.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {teamOrgData.unassignedMembers.map(({ member, displayName, accesses, isOwner }) => {
                        const editable = canEditMember(member);
                        const isSelf = currentUser?.uid === member.uid;
                        const skills = [
                          ...(member.instruments || []),
                          ...(member.vocalRoles || []),
                          ...(member.regieRoles || [])
                        ]
                          .filter(Boolean)
                          .slice(0, 3);

                        return (
                          <div
                            key={member.uid}
                            className="p-2.5 rounded-lg border border-slate-200 dark:border-[#24242A] bg-[#F8FAFC] dark:bg-[#151519] flex items-center justify-between gap-2"
                          >
                            <button
                              type="button"
                              onClick={() => handleMemberNodeActivate(member)}
                              className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                            >
                              <UserAvatar
                                displayName={displayName}
                                sizeClass="w-8 h-8 text-xs"
                                iconClass="w-3.5 h-3.5"
                                fallbackClassName="bg-white dark:bg-[#1C1C22] text-slate-700 dark:text-gray-200 border border-slate-200 dark:border-[#32323A]"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                                  {displayName}
                                  {isSelf && (
                                    <span className="ml-1 font-medium text-blue-600 dark:text-blue-400">
                                      (Moi)
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-gray-400 truncate">
                                  {isOwner ? 'Propriétaire · Admin' : formatAccessSummary(accesses)}
                                  {skills.length > 0 && ` · ${skills.join(', ')}`}
                                </div>
                              </div>
                            </button>

                            <div className="flex items-center gap-0.5 shrink-0">
                              {canManageTeams && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openAddModal({ tab: 'assign', preselectUids: [member.uid] })
                                  }
                                  title="Affecter à une équipe"
                                  aria-label={`Affecter ${displayName} à une équipe`}
                                  className="p-1.5 rounded-md text-slate-500 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-white dark:hover:bg-[#1E1E24] cursor-pointer"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {editable && (
                                <button
                                  type="button"
                                  onClick={() => onEditMember(member)}
                                  title="Modifier le membre"
                                  aria-label={`Modifier ${displayName}`}
                                  className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-white dark:hover:bg-[#1E1E24] cursor-pointer"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              )}
            </div>
          )}
      </div>

      {/* ==================== MODAL: AJOUTER / AFFECTER / INVITER ==================== */}
      <AnimatePresence>
        {isAddModalOpen && (
          <motion.div
            {...MODAL_BACKDROP_MOTION}
            role="dialog"
            aria-modal="true"
            aria-label="Ajouter un membre à l'organigramme"
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setIsAddModalOpen(false)}
          >
            <motion.div
              {...MODAL_PANEL_MOTION}
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl w-full max-w-xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden"
            >
              {/* Modal Header */}
              <div className="p-4 border-b border-slate-200 dark:border-[#222224] flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <UserPlus className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                    <span>Ajouter un membre à l&apos;organigramme</span>
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-gray-400 mt-0.5">
                    Affectez des membres existants à un pôle ou invitez de nouveaux membres.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                  aria-label="Fermer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Modal Sub-Tabs */}
              <div className="px-4 pt-3 border-b border-slate-200 dark:border-[#222224] flex items-center gap-2 bg-[#F8FAFC] dark:bg-[#151519]">
                {canManageTeams && (
                  <button
                    type="button"
                    onClick={() => setAddModalTab('assign')}
                    className={`px-3 py-2 text-xs font-semibold border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                      addModalTab === 'assign'
                        ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                        : 'border-transparent text-slate-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Layers className="w-3.5 h-3.5" />
                    <span>Affecter à une équipe &amp; pôle</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setAddModalTab('invite')}
                  className={`px-3 py-2 text-xs font-semibold border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                    addModalTab === 'invite'
                      ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                      : 'border-transparent text-slate-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <QrCode className="w-3.5 h-3.5" />
                  <span>Inviter par lien ou QR Code</span>
                </button>
              </div>

              {addModalTab === 'assign' && canManageTeams ? (
                <form
                  onSubmit={handleConfirmAssign}
                  className="flex-1 overflow-y-auto p-4 space-y-4 text-xs"
                >
                  {/* Step 1: Target Team */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label className="font-semibold text-slate-700 dark:text-gray-300">
                        Équipe cible
                      </label>
                      {planningTeams.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setTargetTeamMode(m => (m === 'existing' ? 'new' : 'existing'))
                          }
                          className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/30 text-blue-700 dark:text-blue-300 transition-colors cursor-pointer"
                        >
                          {targetTeamMode === 'existing'
                            ? '+ Créer une nouvelle équipe'
                            : 'Choisir une équipe existante'}
                        </button>
                      )}
                    </div>

                    {targetTeamMode === 'existing' && planningTeams.length > 0 ? (
                      <AppSelect
                        value={selectedTeamId}
                        onChange={setSelectedTeamId}
                        ariaLabel="Équipe cible"
                        size="md"
                        options={planningTeams.map(t => ({ value: t.id, label: t.name }))}
                        triggerClassName="w-full bg-[#F4F6F9] dark:bg-[#17171C] border border-slate-200 dark:border-[#2A2A32] hover:border-slate-300 dark:hover:border-[#3A3A44] rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white"
                      />
                    ) : (
                      <input
                        type="text"
                        value={newTeamName}
                        onChange={(e) => setNewTeamName(e.target.value)}
                        placeholder="Nom de la nouvelle équipe (ex: Équipe A, Jeunes)..."
                        maxLength={120}
                        required
                        className="w-full bg-[#F4F6F9] dark:bg-[#17171C] border border-slate-200 dark:border-[#2A2A32] rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                      />
                    )}
                  </div>

                  {/* Step 2: Target Pole */}
                  <div className="space-y-1.5">
                    <label className="font-semibold text-slate-700 dark:text-gray-300 block">
                      Pôle dans l&apos;équipe
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {PLANNING_POLE_ORDER.map(pole => {
                        const meta = poleMetaMap[pole];
                        const PoleIcon = POLE_ICONS[pole];
                        const active = selectedPole === pole;
                        return (
                          <button
                            key={pole}
                            type="button"
                            onClick={() => setSelectedPole(pole)}
                            className={`px-2.5 py-2 rounded-lg border font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                              active
                                ? 'bg-blue-600 text-white border-blue-500'
                                : 'bg-[#F4F6F9] dark:bg-[#17171C] border-slate-200 dark:border-[#2A2A32] text-slate-700 dark:text-gray-300 hover:border-slate-400'
                            }`}
                          >
                            <PoleIcon className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">{meta.shortLabel}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Step 3: Role in Pole */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="font-semibold text-slate-700 dark:text-gray-300">
                        Rôle / Poste (optionnel)
                      </label>
                      <span className="text-[11px] text-slate-400 dark:text-gray-500">
                        Vide = déduit de la fiche
                      </span>
                    </div>
                    <input
                      type="text"
                      value={roleLabelInput}
                      onChange={(e) => setRoleLabelInput(e.target.value)}
                      placeholder={`Ex: ${poleMetaMap[selectedPole].suggestedRoles[0] || 'Rôle'}...`}
                      maxLength={80}
                      className="w-full bg-[#F4F6F9] dark:bg-[#17171C] border border-slate-200 dark:border-[#2A2A32] rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                    />
                    <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                      {poleMetaMap[selectedPole].suggestedRoles.slice(0, 6).map(role => (
                        <button
                          key={role}
                          type="button"
                          onClick={() => setRoleLabelInput(role)}
                          className={`px-2 py-1 rounded-md border text-[11px] font-medium cursor-pointer transition-colors ${
                            roleLabelInput.toLowerCase() === role.toLowerCase()
                              ? 'bg-blue-600 text-white border-blue-500'
                              : 'bg-[#F4F6F9] dark:bg-[#17171C] border-slate-200 dark:border-[#2A2A32] text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          {role}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Step 4: Member Selection */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="font-semibold text-slate-700 dark:text-gray-300">
                        Membres à affecter ({selectedUids.length})
                      </span>
                      <div className="flex items-center gap-2">
                        {unassignedUidSet.size > 0 && (
                          <button
                            type="button"
                            onClick={() => setOnlyUnassignedInModal(v => !v)}
                            className={`px-2 py-0.5 rounded-md border text-[11px] font-medium cursor-pointer ${
                              onlyUnassignedInModal
                                ? 'bg-blue-600 text-white border-blue-500'
                                : 'bg-[#F4F6F9] dark:bg-[#17171C] border-slate-200 dark:border-[#2A2A32] text-slate-600 dark:text-gray-400'
                            }`}
                          >
                            Hors équipe uniquement ({unassignedUidSet.size})
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={modalMemberSearch}
                        onChange={(e) => setModalMemberSearch(e.target.value)}
                        placeholder="Rechercher un membre..."
                        className="w-full bg-[#F4F6F9] dark:bg-[#17171C] border border-slate-200 dark:border-[#2A2A32] rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                      />
                    </div>

                    <div className="border border-slate-200 dark:border-[#242429] rounded-lg divide-y divide-slate-200 dark:divide-[#202026] max-h-52 overflow-y-auto">
                      {modalFilteredUsers.length === 0 ? (
                        <div className="p-4 text-center text-slate-400 dark:text-gray-500">
                          Aucun membre disponible.
                        </div>
                      ) : (
                        modalFilteredUsers.map(user => {
                          const checked = selectedUids.includes(user.uid);
                          const isUnassigned = unassignedUidSet.has(user.uid);
                          const skills = [
                            ...(user.instruments || []),
                            ...(user.vocalRoles || []),
                            ...(user.regieRoles || [])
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
                                  onChange={() =>
                                    setSelectedUids(prev =>
                                      prev.includes(user.uid)
                                        ? prev.filter(id => id !== user.uid)
                                        : [...prev, user.uid]
                                    )
                                  }
                                  className="rounded border-slate-300 dark:border-[#333] text-blue-600 focus:ring-blue-500 cursor-pointer"
                                />
                                <div className="min-w-0">
                                  <div className="font-medium text-slate-900 dark:text-white truncate">
                                    {formatMemberDisplayName(user, user.email || 'Membre')}
                                  </div>
                                  <div className="text-[11px] text-slate-500 dark:text-gray-400 truncate">
                                    {isUnassigned ? 'Hors équipe' : 'Déjà en équipe'}
                                    {skills ? ` · ${skills}` : ''}
                                  </div>
                                </div>
                              </div>
                            </label>
                          );
                        })
                      )}
                    </div>
                  </div>

                  {/* Submit Footer */}
                  <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-[#222224]">
                    <button
                      type="button"
                      onClick={() => setIsAddModalOpen(false)}
                      className="px-3.5 py-1.5 rounded-lg font-medium text-slate-600 dark:text-gray-400 cursor-pointer"
                    >
                      Annuler
                    </button>
                    <button
                      type="submit"
                      disabled={
                        isSavingAssign ||
                        selectedUids.length === 0 ||
                        ((targetTeamMode === 'new' || planningTeams.length === 0) &&
                          !newTeamName.trim())
                      }
                      className="px-4 py-1.5 rounded-lg font-semibold bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>
                        {isSavingAssign
                          ? 'Affectation...'
                          : `Affecter (${selectedUids.length})`}
                      </span>
                    </button>
                  </div>
                </form>
              ) : (
                /* Invite Tab: Link, Code & QR Code */
                <div className="p-5 flex-1 overflow-y-auto flex flex-col items-center text-center space-y-4">
                  {inviteCode ? (
                    <>
                      <div className="p-3 rounded-xl bg-white border border-slate-200">
                        {qrDataUrl ? (
                          <img
                            src={qrDataUrl}
                            alt={`QR Code d'invitation ${currentGroup?.name || ''}`}
                            className="w-48 h-48 block"
                          />
                        ) : (
                          <div className="w-48 h-48 flex items-center justify-center text-xs text-slate-500">
                            Génération du QR Code...
                          </div>
                        )}
                      </div>

                      <div className="w-full space-y-2 text-left">
                        <div className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-[#F4F6F9] dark:bg-[#17171C] border border-slate-200 dark:border-[#2A2A32]">
                          <div className="flex items-center gap-2 min-w-0">
                            <KeyRound className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                            <span className="text-xs text-slate-600 dark:text-gray-400">
                              Code bibliothèque :
                            </span>
                            <span className="font-mono font-bold text-xs tracking-wider text-slate-900 dark:text-white select-all">
                              {inviteCode}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCopyInvite('code')}
                            className="px-2.5 py-1 rounded-md bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#333] text-xs font-semibold text-slate-700 dark:text-gray-200 flex items-center gap-1 cursor-pointer shrink-0"
                          >
                            {copiedType === 'code' ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                                <span>Copié</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                <span>Copier</span>
                              </>
                            )}
                          </button>
                        </div>

                        <div className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-[#F4F6F9] dark:bg-[#17171C] border border-slate-200 dark:border-[#2A2A32]">
                          <div className="flex items-center gap-2 min-w-0">
                            <Link2 className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                            <span className="text-xs text-slate-600 dark:text-gray-400 truncate font-mono">
                              {shareUrl}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCopyInvite('link')}
                            className="px-2.5 py-1 rounded-md bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer shrink-0"
                          >
                            {copiedType === 'link' ? (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                <span>Lien copié</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                <span>Copier le lien</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>

                      <p className="text-[11px] text-slate-500 dark:text-gray-400 max-w-md">
                        Partagez ce QR Code ou ce lien à un nouveau musicien : dès qu&apos;il rejoint la bibliothèque, il apparaîtra dans l&apos;organigramme pour être affecté à une équipe et un pôle.
                      </p>
                    </>
                  ) : (
                    <div className="py-8 text-xs text-slate-500 dark:text-gray-400">
                      Aucun code d&apos;invitation configuré pour cette bibliothèque.
                    </div>
                  )}
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
