import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import QRCode from 'qrcode';
import { AppSelect } from './AppSelect';
import { useEscapeKey } from '../utils/useEscapeKey';
import {
  Check,
  ChevronsDownUp,
  ChevronsUpDown,
  Copy,
  Edit3,
  Eye,
  GitBranch,
  KeyRound,
  Layers,
  Link2,
  MapPin,
  Maximize2,
  Mic2,
  Minus,
  Monitor,
  Music2,
  Plus,
  QrCode,
  Search,
  Trash2,
  UserPlus,
  Users,
  X,
  ZoomIn,
  ZoomOut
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

const MIN_CANVAS_SCALE = 0.35;
const MAX_CANVAS_SCALE = 1.8;
const ZOOM_STEP = 0.15;
const DRAG_THRESHOLD_PX = 5;

const clampScale = (value: number) =>
  Math.min(MAX_CANVAS_SCALE, Math.max(MIN_CANVAS_SCALE, Number(value.toFixed(3))));

// Reusable square −/+ toggle anchored on the bottom center edge of org nodes.
const NodeToggleButton: React.FC<{
  collapsed: boolean;
  onClick: () => void;
  ariaLabel: string;
}> = ({ collapsed, onClick, ariaLabel }) => (
  <button
    type="button"
    data-no-pan="true"
    onClick={e => {
      e.stopPropagation();
      onClick();
    }}
    aria-expanded={!collapsed}
    aria-label={ariaLabel}
    title={ariaLabel}
    className="absolute left-1/2 -bottom-3 -translate-x-1/2 z-10 w-6 h-6 rounded-md bg-white dark:bg-[#1E2432] border border-[#94A3B8] dark:border-[#4B5870] text-slate-700 dark:text-slate-200 hover:bg-blue-50 dark:hover:bg-blue-500/20 hover:border-blue-500 dark:hover:border-blue-400 hover:text-blue-600 dark:hover:text-blue-300 flex items-center justify-center shadow-xs transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
  >
    {collapsed ? <Plus className="w-3.5 h-3.5" /> : <Minus className="w-3.5 h-3.5" />}
  </button>
);

const CONNECTOR_LINE_CLASS = 'bg-[#94A3B8] dark:bg-[#3A465C]';
const CARD_SURFACE_CLASS =
  'bg-white dark:bg-[#171B24] border border-slate-200/90 dark:border-[#2A3347] rounded-xl shadow-[0_2px_10px_rgba(15,23,42,0.06)] dark:shadow-[0_4px_16px_rgba(0,0,0,0.28)]';
const ICON_ACTION_BTN_CLASS =
  'p-1.5 rounded-lg bg-[#F4F7FB] dark:bg-[#1F2635] hover:bg-slate-200/80 dark:hover:bg-[#2A3347] border border-slate-200/90 dark:border-[#313B50] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 shrink-0';
const TOOLBAR_BTN_CLASS =
  'px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#1E2432] hover:bg-slate-100 dark:hover:bg-[#283144] border border-slate-200 dark:border-[#323C52] text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40';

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
  const [isRootCollapsed, setIsRootCollapsed] = useState(false);
  const [collapsedTeamIds, setCollapsedTeamIds] = useState<Record<string, boolean>>({});
  const [expandedPoleKeys, setExpandedPoleKeys] = useState<Record<string, boolean>>({});
  const [isUnassignedCollapsed, setIsUnassignedCollapsed] = useState(false);
  const [confirmDeleteTeamId, setConfirmDeleteTeamId] = useState<string | null>(null);

  // Pan & zoom canvas state
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const treeRef = useRef<HTMLDivElement | null>(null);
  const [viewTransform, setViewTransform] = useState({ x: 0, y: 24, scale: 1 });
  const viewTransformRef = useRef(viewTransform);
  const [isDraggingCanvas, setIsDraggingCanvas] = useState(false);
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);
  const pinchStateRef = useRef<{
    distance: number;
    midX: number;
    midY: number;
    originScale: number;
    originX: number;
    originY: number;
  } | null>(null);
  const hasAutoFittedRef = useRef(false);

  useEffect(() => {
    viewTransformRef.current = viewTransform;
  }, [viewTransform]);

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

  const toggleCollapsePole = (teamId: string, pole: PlanningPole) => {
    const key = `${teamId}:${pole}`;
    setExpandedPoleKeys(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const hasUnassignedColumn =
    teamOrgData.unassignedMembers.length > 0 || teamOrgData.teamNodes.length === 0;
  const totalColumns = teamOrgData.teamNodes.length + (hasUnassignedColumn ? 1 : 0);

  const allNodesCollapsed =
    (teamOrgData.teamNodes.length === 0 ||
      teamOrgData.teamNodes.every(node => collapsedTeamIds[node.team.id])) &&
    (!hasUnassignedColumn || isUnassignedCollapsed);

  const toggleAllTeams = () => {
    if (isRootCollapsed || allNodesCollapsed) {
      setIsRootCollapsed(false);
      setCollapsedTeamIds({});
      const nextExpandedPoles: Record<string, boolean> = {};
      for (const node of teamOrgData.teamNodes) {
        for (const pole of PLANNING_POLE_ORDER) {
          nextExpandedPoles[`${node.team.id}:${pole}`] = true;
        }
      }
      setExpandedPoleKeys(nextExpandedPoles);
      setIsUnassignedCollapsed(false);
      return;
    }
    const nextTeams: Record<string, boolean> = {};
    for (const node of teamOrgData.teamNodes) {
      nextTeams[node.team.id] = true;
    }
    setCollapsedTeamIds(nextTeams);
    setExpandedPoleKeys({});
    setIsUnassignedCollapsed(true);
  };

  const fitToView = useCallback(() => {
    const viewport = viewportRef.current;
    const tree = treeRef.current;
    if (!viewport || !tree) return;
    const vw = viewport.clientWidth;
    const vh = viewport.clientHeight;
    const tw = tree.offsetWidth;
    const th = tree.offsetHeight;
    if (vw === 0 || vh === 0 || tw === 0 || th === 0) return;

    const padX = 48;
    const padY = 48;
    const fitScaleX = (vw - padX * 2) / tw;
    const fitScaleY = (vh - padY * 2) / th;
    const nextScale = clampScale(Math.min(1, fitScaleX, fitScaleY));
    const nextX = (vw - tw * nextScale) / 2;
    const nextY =
      th * nextScale < vh - padY * 2
        ? Math.max(28, (vh - th * nextScale) / 2)
        : 28;
    setViewTransform({ x: nextX, y: nextY, scale: nextScale });
  }, []);

  useEffect(() => {
    if (hasAutoFittedRef.current) return;
    const raf = requestAnimationFrame(() => {
      fitToView();
      hasAutoFittedRef.current = true;
    });
    return () => cancelAnimationFrame(raf);
  }, [fitToView, teamOrgData.teamNodes.length, teamOrgData.unassignedMembers.length]);

  const zoomAtPoint = useCallback((nextScaleRaw: number, clientX?: number, clientY?: number) => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const rect = viewport.getBoundingClientRect();
    const focalX = clientX !== undefined ? clientX - rect.left : rect.width / 2;
    const focalY = clientY !== undefined ? clientY - rect.top : rect.height / 2;

    setViewTransform(prev => {
      const nextScale = clampScale(nextScaleRaw);
      if (nextScale === prev.scale) return prev;
      const worldX = (focalX - prev.x) / prev.scale;
      const worldY = (focalY - prev.y) / prev.scale;
      return {
        scale: nextScale,
        x: focalX - worldX * nextScale,
        y: focalY - worldY * nextScale
      };
    });
  }, []);

  // Non-passive wheel listener so scrolling inside the canvas zooms smoothly without scrolling the page.
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const handleWheel = (e: WheelEvent) => {
      if ((e.target as HTMLElement | null)?.closest('[data-no-pan="true"]')) return;
      e.preventDefault();
      const intensity = e.ctrlKey ? 0.01 : 0.0018;
      const factor = Math.exp(-Math.max(-180, Math.min(180, e.deltaY)) * intensity);
      zoomAtPoint(viewTransformRef.current.scale * factor, e.clientX, e.clientY);
    };
    viewport.addEventListener('wheel', handleWheel, { passive: false });
    return () => viewport.removeEventListener('wheel', handleWheel);
  }, [zoomAtPoint]);

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.button !== 1) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a, input, select, textarea, [data-no-pan="true"]')) return;

    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointersRef.current.size === 2) {
      const pts = Array.from(activePointersRef.current.values()) as Array<{ x: number; y: number }>;
      const dx = pts[1].x - pts[0].x;
      const dy = pts[1].y - pts[0].y;
      const rect = viewportRef.current?.getBoundingClientRect();
      pinchStateRef.current = {
        distance: Math.hypot(dx, dy) || 1,
        midX: (pts[0].x + pts[1].x) / 2 - (rect?.left || 0),
        midY: (pts[0].y + pts[1].y) / 2 - (rect?.top || 0),
        originScale: viewTransformRef.current.scale,
        originX: viewTransformRef.current.x,
        originY: viewTransformRef.current.y
      };
      dragStateRef.current = null;
      return;
    }

    if (activePointersRef.current.size === 1) {
      dragStateRef.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        originX: viewTransformRef.current.x,
        originY: viewTransformRef.current.y,
        moved: false
      };
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activePointersRef.current.has(e.pointerId)) return;
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointersRef.current.size === 2 && pinchStateRef.current) {
      const pts = Array.from(activePointersRef.current.values()) as Array<{ x: number; y: number }>;
      const distance = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
      const rect = viewportRef.current?.getBoundingClientRect();
      const midX = (pts[0].x + pts[1].x) / 2 - (rect?.left || 0);
      const midY = (pts[0].y + pts[1].y) / 2 - (rect?.top || 0);
      const pinch = pinchStateRef.current;
      const nextScale = clampScale(pinch.originScale * (distance / pinch.distance));
      const worldX = (pinch.midX - pinch.originX) / pinch.originScale;
      const worldY = (pinch.midY - pinch.originY) / pinch.originScale;
      setViewTransform({
        scale: nextScale,
        x: midX - worldX * nextScale,
        y: midY - worldY * nextScale
      });
      setIsDraggingCanvas(true);
      return;
    }

    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;
    if (!drag.moved) {
      drag.moved = true;
      setIsDraggingCanvas(true);
      try {
        viewportRef.current?.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture failure on synthetic pointers.
      }
    }
    setViewTransform(prev => ({
      ...prev,
      x: drag.originX + dx,
      y: drag.originY + dy
    }));
  };

  const handleCanvasPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size < 2) {
      pinchStateRef.current = null;
    }
    if (dragStateRef.current?.pointerId === e.pointerId) {
      dragStateRef.current = null;
      setIsDraggingCanvas(false);
      try {
        if (viewportRef.current?.hasPointerCapture(e.pointerId)) {
          viewportRef.current.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore release failure.
      }
    }
  };

  const zoomPercent = Math.round(viewTransform.scale * 100);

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
    <div className="space-y-3">
      {/* Interactive Pan & Zoom Org Chart Canvas */}
      <div
        ref={viewportRef}
        onPointerDown={handleCanvasPointerDown}
        onPointerMove={handleCanvasPointerMove}
        onPointerUp={handleCanvasPointerEnd}
        onPointerCancel={handleCanvasPointerEnd}
        aria-label="Canevas interactif de l'organigramme"
        className={`relative w-full h-[calc(100vh-14.5rem)] min-h-[540px] max-h-[840px] rounded-2xl overflow-hidden select-none touch-none bg-[#E4ECF7] dark:bg-[#111622] border border-[#CBD8EB] dark:border-[#242D40] transition-colors ${
          isDraggingCanvas ? 'cursor-grabbing' : 'cursor-grab'
        }`}
      >
        {/* Floating Canvas Controls */}
        <div
          data-no-pan="true"
          className="absolute top-3 right-3 z-20 flex items-center gap-1 p-1.5 rounded-xl bg-white/95 dark:bg-[#171B24]/95 border border-slate-200/90 dark:border-[#2A3347] shadow-sm backdrop-blur-sm flex-wrap justify-end max-w-[calc(100%-1.5rem)]"
        >
          <button
            type="button"
            onClick={() => zoomAtPoint(viewTransform.scale - ZOOM_STEP)}
            disabled={viewTransform.scale <= MIN_CANVAS_SCALE}
            aria-label="Dézoomer"
            title="Dézoomer"
            className={`${TOOLBAR_BTN_CLASS} px-2 disabled:opacity-40 disabled:cursor-not-allowed`}
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>

          <span
            className="font-mono tabular-nums text-xs font-semibold text-slate-700 dark:text-slate-200 min-w-[3.25rem] text-center select-none"
            aria-live="polite"
          >
            {zoomPercent}%
          </span>

          <button
            type="button"
            onClick={() => zoomAtPoint(viewTransform.scale + ZOOM_STEP)}
            disabled={viewTransform.scale >= MAX_CANVAS_SCALE}
            aria-label="Zoomer"
            title="Zoomer"
            className={`${TOOLBAR_BTN_CLASS} px-2 disabled:opacity-40 disabled:cursor-not-allowed`}
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>

          <div className="w-px h-5 bg-slate-200 dark:bg-[#2E384D] mx-0.5" aria-hidden="true" />

          <button
            type="button"
            onClick={fitToView}
            title="Recentrer et ajuster l'organigramme"
            aria-label="Recentrer"
            className={TOOLBAR_BTN_CLASS}
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Recentrer</span>
          </button>

          {totalColumns > 0 && (
            <button
              type="button"
              onClick={toggleAllTeams}
              title={isRootCollapsed || allNodesCollapsed ? 'Tout déplier' : 'Tout replier'}
              aria-label={isRootCollapsed || allNodesCollapsed ? 'Tout déplier' : 'Tout replier'}
              className={TOOLBAR_BTN_CLASS}
            >
              {isRootCollapsed || allNodesCollapsed ? (
                <ChevronsUpDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronsDownUp className="w-3.5 h-3.5" />
              )}
              <span className="hidden md:inline">
                {isRootCollapsed || allNodesCollapsed ? 'Tout déplier' : 'Tout replier'}
              </span>
            </button>
          )}
        </div>

        {/* Quiet Navigation Hint */}
        <div
          data-no-pan="true"
          className="hidden sm:block absolute bottom-3 left-3 z-10 text-[11px] font-medium text-slate-600/80 dark:text-slate-400/80 pointer-events-none select-none"
        >
          Glisser pour déplacer · Molette pour zoomer
        </div>

        {/* Transformed Tree Stage */}
        <div
          className="origin-top-left will-change-transform"
          style={{
            transform: `translate3d(${viewTransform.x}px, ${viewTransform.y}px, 0) scale(${viewTransform.scale})`
          }}
        >
          <div ref={treeRef} className="inline-flex flex-col items-center px-8 pt-12 pb-14 min-w-max">
            {/* Root Node Card: Bibliothèque */}
            <div className={`relative w-[330px] p-4 flex items-center gap-3.5 ${CARD_SURFACE_CLASS}`}>
              <div className="w-14 h-14 rounded-full bg-[#EBF2FC] dark:bg-[#1E2A40] border border-blue-200/80 dark:border-blue-500/30 flex items-center justify-center shrink-0">
                <GitBranch className="w-6 h-6 text-blue-600 dark:text-blue-400" />
              </div>
              <div className="min-w-0 flex-1 space-y-0.5">
                <h2 className="text-[15px] font-bold text-slate-900 dark:text-white truncate">
                  {currentGroup?.name || 'Espace'}
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
                  Organisation du groupe
                </p>
                <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 flex items-center gap-1.5 flex-wrap pt-0.5">
                  <span>
                    {teamOrgData.totalMembers} membre{teamOrgData.totalMembers > 1 ? 's' : ''}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {teamOrgData.totalTeams} équipe{teamOrgData.totalTeams > 1 ? 's' : ''}
                  </span>
                  {teamOrgData.totalUnassigned > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{teamOrgData.totalUnassigned} hors équipe</span>
                    </>
                  )}
                </div>
              </div>

              {totalColumns > 0 && (
                <NodeToggleButton
                  collapsed={isRootCollapsed}
                  onClick={() => setIsRootCollapsed(v => !v)}
                  ariaLabel={isRootCollapsed ? "Déplier l'organigramme" : "Replier l'organigramme"}
                />
              )}
            </div>

            {/* Empty State when no teams and no unassigned members */}
            {teamOrgData.teamNodes.length === 0 && teamOrgData.unassignedMembers.length === 0 ? (
              <div className="flex flex-col items-center">
                <div className={`w-px h-8 ${CONNECTOR_LINE_CLASS}`} aria-hidden="true" />
                <div className={`w-[340px] p-8 text-center space-y-2 ${CARD_SURFACE_CLASS}`}>
                  <Users className="w-8 h-8 text-slate-400 dark:text-slate-500 mx-auto" />
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                    Aucun membre ou équipe enregistré
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Créez une nouvelle équipe ou invitez des membres depuis l&apos;en-tête.
                  </p>
                </div>
              </div>
            ) : (
              !isRootCollapsed && (
                <div className="flex flex-col items-center">
                  {/* Vertical Trunk Stem from Root */}
                  <div className={`w-px h-10 ${CONNECTOR_LINE_CLASS}`} aria-hidden="true" />

                  {/* Side-by-Side Columns Row */}
                  <div className="inline-flex items-start">
                    {teamOrgData.teamNodes.map((node, colIdx) => {
                      const { team, poles, activeCount } = node;
                      const isCollapsed = Boolean(collapsedTeamIds[team.id]);
                      const colorMeta = MEMBER_GROUP_COLORS[normalizeMemberGroupColor(team.color)];
                      const teamDefaultAddr = resolvePlanningLocationAddress(
                        team.defaultLocation,
                        team.defaultLocationAddress,
                        planningLocations
                      );
                      const isFirst = colIdx === 0;
                      const isLast = colIdx === totalColumns - 1;
                      const teamInitial = (team.name || 'E').trim().charAt(0).toUpperCase();
                      const nonEmptyPoleCount = PLANNING_POLE_ORDER.filter(
                        p => poles[p].length > 0
                      ).length;

                      return (
                        <section
                          key={team.id}
                          aria-label={`Équipe ${team.name}`}
                          className="relative flex flex-col items-center w-[340px] px-4 shrink-0"
                        >
                          {/* Top Orthogonal Branch Connector */}
                          {totalColumns > 1 && (
                            <>
                              {!isFirst && (
                                <div
                                  className={`absolute top-0 left-0 right-1/2 h-px ${CONNECTOR_LINE_CLASS}`}
                                  aria-hidden="true"
                                />
                              )}
                              {!isLast && (
                                <div
                                  className={`absolute top-0 left-1/2 right-0 h-px ${CONNECTOR_LINE_CLASS}`}
                                  aria-hidden="true"
                                />
                              )}
                            </>
                          )}
                          <div className={`w-px h-7 ${CONNECTOR_LINE_CLASS}`} aria-hidden="true" />

                          {/* Team Header Card */}
                          <div className={`relative w-full p-4 space-y-3 ${CARD_SURFACE_CLASS}`}>
                            <div className="flex items-start gap-3">
                              <div className="relative w-12 h-12 rounded-full bg-[#F4F7FB] dark:bg-[#1F2635] border border-slate-200 dark:border-[#313B50] flex items-center justify-center shrink-0">
                                <span className="text-base font-bold text-slate-800 dark:text-white">
                                  {teamInitial}
                                </span>
                                <span
                                  className={`absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full border-2 border-white dark:border-[#171B24] ${colorMeta.dotClass}`}
                                  aria-hidden="true"
                                />
                              </div>

                              <div className="min-w-0 flex-1 space-y-0.5">
                                <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                                  {team.name}
                                </h3>
                                {team.description && (
                                  <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
                                    {team.description}
                                  </p>
                                )}
                                {team.defaultLocation && (
                                  <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 min-w-0">
                                    <span className="inline-flex items-center gap-1 truncate">
                                      <MapPin className="w-3 h-3 shrink-0" />
                                      <span className="truncate">{team.defaultLocation}</span>
                                    </span>
                                    {teamDefaultAddr && (
                                      <PlanningDirectionsLink destination={teamDefaultAddr} compact />
                                    )}
                                  </div>
                                )}
                                <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 pt-0.5 flex items-center gap-1.5">
                                  <span>
                                    {activeCount} membre{activeCount > 1 ? 's' : ''}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span>
                                    {nonEmptyPoleCount} pôle{nonEmptyPoleCount > 1 ? 's' : ''} actif
                                    {nonEmptyPoleCount > 1 ? 's' : ''}
                                  </span>
                                </div>
                              </div>
                            </div>

                            {canManageTeams && (
                              <div className="flex items-center gap-1.5 pt-2.5 border-t border-slate-100 dark:border-[#242D40]">
                                <button
                                  type="button"
                                  data-no-pan="true"
                                  onClick={() => openAddModal({ tab: 'assign', teamId: team.id })}
                                  className="flex-1 px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 border border-blue-600 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
                                >
                                  <Plus className="w-3.5 h-3.5 shrink-0" />
                                  <span>Affecter</span>
                                </button>
                                <button
                                  type="button"
                                  data-no-pan="true"
                                  onClick={() => onEditTeam(team)}
                                  title="Modifier l'équipe"
                                  aria-label={`Modifier l'équipe ${team.name}`}
                                  className="px-2.5 py-1.5 rounded-lg bg-[#F4F7FB] dark:bg-[#1F2635] hover:bg-slate-200/80 dark:hover:bg-[#2A3347] border border-slate-200 dark:border-[#313B50] text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
                                >
                                  <Edit3 className="w-3.5 h-3.5 shrink-0" />
                                  <span>Éditer</span>
                                </button>
                                <button
                                  type="button"
                                  data-no-pan="true"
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
                                  className={`p-1.5 rounded-lg border cursor-pointer transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 ${
                                    confirmDeleteTeamId === team.id
                                      ? 'bg-rose-600 text-white border-rose-500 hover:bg-rose-500'
                                      : 'bg-[#F4F7FB] dark:bg-[#1F2635] text-rose-600 dark:text-rose-400 border-slate-200 dark:border-[#313B50] hover:bg-rose-500/10'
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

                            <NodeToggleButton
                              collapsed={isCollapsed}
                              onClick={() => toggleCollapseTeam(team.id)}
                              ariaLabel={
                                isCollapsed ? `Déplier ${team.name}` : `Replier ${team.name}`
                              }
                            />
                          </div>

                          {/* Stacked Pole Branches inside Team Column */}
                          {!isCollapsed && (
                            <div className="w-full flex flex-col items-center">
                              {PLANNING_POLE_ORDER.map(pole => {
                                const poleMeta = poleMetaMap[pole];
                                const PoleIcon = POLE_ICONS[pole];
                                const entries = poles[pole];
                                const poleKey = `${team.id}:${pole}`;
                                const isPoleCollapsed = !expandedPoleKeys[poleKey];

                                return (
                                  <div key={pole} className="w-full flex flex-col items-center">
                                    <div
                                      className={`w-px h-7 ${CONNECTOR_LINE_CLASS}`}
                                      aria-hidden="true"
                                    />

                                    {/* Pole Header Card */}
                                    <div
                                      className={`relative w-full px-3.5 py-2.5 flex items-center justify-between gap-2 ${CARD_SURFACE_CLASS}`}
                                    >
                                      <div className="flex items-center gap-2.5 min-w-0">
                                        <div className="w-8 h-8 rounded-full bg-[#F4F7FB] dark:bg-[#1F2635] border border-slate-200 dark:border-[#313B50] flex items-center justify-center shrink-0">
                                          <PoleIcon className={`w-4 h-4 ${poleMeta.accentText}`} />
                                        </div>
                                        <div className="min-w-0">
                                          <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                            {poleMeta.label}
                                          </div>
                                          <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                                            {entries.length} membre{entries.length > 1 ? 's' : ''}
                                          </div>
                                        </div>
                                      </div>

                                      {canManageTeams && (
                                        <button
                                          type="button"
                                          data-no-pan="true"
                                          onClick={() =>
                                            openAddModal({ tab: 'assign', teamId: team.id, pole })
                                          }
                                          title={`Ajouter un membre au pôle ${poleMeta.label}`}
                                          aria-label={`Ajouter un membre au pôle ${poleMeta.label} de ${team.name}`}
                                          className={ICON_ACTION_BTN_CLASS}
                                        >
                                          <Plus className="w-3.5 h-3.5" />
                                        </button>
                                      )}

                                      <NodeToggleButton
                                        collapsed={isPoleCollapsed}
                                        onClick={() => toggleCollapsePole(team.id, pole)}
                                        ariaLabel={
                                          isPoleCollapsed
                                            ? `Déplier le pôle ${poleMeta.label}`
                                            : `Replier le pôle ${poleMeta.label}`
                                        }
                                      />
                                    </div>

                                    {/* Member Cards connected via orthogonal elbow from bottom toggle */}
                                    {!isPoleCollapsed && (
                                      <div className="w-full pl-5 pt-7 pb-1 relative space-y-2.5">
                                        <div
                                          className={`absolute left-1/2 top-0 h-3 w-px -translate-x-1/2 ${CONNECTOR_LINE_CLASS}`}
                                          aria-hidden="true"
                                        />
                                        <div
                                          className={`absolute left-5 right-1/2 top-3 h-px ${CONNECTOR_LINE_CLASS}`}
                                          aria-hidden="true"
                                        />
                                        <div
                                          className={`absolute left-5 top-3 h-4 w-px ${CONNECTOR_LINE_CLASS}`}
                                          aria-hidden="true"
                                        />

                                        {entries.length === 0 ? (
                                          <div className="relative pl-4">
                                            <div
                                              className={`absolute left-0 top-0 h-1/2 w-px ${CONNECTOR_LINE_CLASS}`}
                                              aria-hidden="true"
                                            />
                                            <div
                                              className={`absolute left-0 top-1/2 w-4 h-px ${CONNECTOR_LINE_CLASS}`}
                                              aria-hidden="true"
                                            />
                                            <div className="p-3 rounded-xl bg-white/80 dark:bg-[#171B24]/75 border border-dashed border-slate-300 dark:border-[#364155] text-center space-y-2">
                                              <span className="text-xs text-slate-500 dark:text-slate-400 block">
                                                {poleMeta.emptyLabel}
                                              </span>
                                              {canManageTeams && (
                                                <button
                                                  type="button"
                                                  data-no-pan="true"
                                                  onClick={() =>
                                                    openAddModal({
                                                      tab: 'assign',
                                                      teamId: team.id,
                                                      pole
                                                    })
                                                  }
                                                  className="px-2.5 py-1 rounded-lg bg-[#F4F7FB] dark:bg-[#1F2635] hover:bg-blue-50 dark:hover:bg-blue-500/15 border border-slate-200 dark:border-[#313B50] hover:border-blue-400/60 text-xs font-semibold text-blue-700 dark:text-blue-300 cursor-pointer whitespace-nowrap transition-colors"
                                                >
                                                  + Affecter à ce pôle
                                                </button>
                                              )}
                                            </div>
                                          </div>
                                        ) : (
                                          entries.map((entry, entryIdx) => {
                                            const {
                                              member,
                                              teamEntry,
                                              displayName,
                                              accesses,
                                              isOwner
                                            } = entry;
                                            const isSelf = currentUser?.uid === member.uid;
                                            const editable = canEditMember(member);
                                            const isLastEntry = entryIdx === entries.length - 1;
                                            const skills = [
                                              ...(member.instruments || []),
                                              ...(member.vocalRoles || []),
                                              ...(member.regieRoles || [])
                                            ]
                                              .filter(Boolean)
                                              .slice(0, 2);

                                            return (
                                              <div
                                                key={`${pole}-${member.uid}`}
                                                className="relative pl-4"
                                              >
                                                <div
                                                  className={`absolute left-0 top-0 h-1/2 w-px ${CONNECTOR_LINE_CLASS}`}
                                                  aria-hidden="true"
                                                />
                                                {!isLastEntry && (
                                                  <div
                                                    className={`absolute left-0 top-1/2 -bottom-2.5 w-px ${CONNECTOR_LINE_CLASS}`}
                                                    aria-hidden="true"
                                                  />
                                                )}
                                                <div
                                                  className={`absolute left-0 top-1/2 w-4 h-px ${CONNECTOR_LINE_CLASS}`}
                                                  aria-hidden="true"
                                                />
                                                <div
                                                  className={`p-2.5 flex items-center gap-2.5 transition-colors hover:border-blue-400/80 dark:hover:border-blue-500/50 ${CARD_SURFACE_CLASS}`}
                                                >
                                                  <button
                                                    type="button"
                                                    data-no-pan="true"
                                                    onClick={() => handleMemberNodeActivate(member)}
                                                    className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer rounded-lg p-1 -m-1 hover:bg-slate-50 dark:hover:bg-[#1E2432] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
                                                  >
                                                    <UserAvatar
                                                      displayName={displayName}
                                                      sizeClass="w-10 h-10 text-sm"
                                                      iconClass="w-4 h-4"
                                                      fallbackClassName="bg-[#EBF2FC] dark:bg-[#1F2A3E] text-blue-700 dark:text-blue-300 border border-blue-200/70 dark:border-blue-500/30"
                                                    />
                                                    <div className="min-w-0 flex-1">
                                                      <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                                        {displayName}
                                                        {isSelf && (
                                                          <span className="ml-1 font-medium text-blue-600 dark:text-blue-400">
                                                            (Moi)
                                                          </span>
                                                        )}
                                                      </div>
                                                      <div className="text-[11px] font-medium text-slate-600 dark:text-slate-300 truncate">
                                                        {teamEntry.roleLabel || 'Membre'}
                                                      </div>
                                                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                                        {isOwner
                                                          ? 'Propriétaire'
                                                          : ACCESS_DEFINITIONS[
                                                              accesses[0] || 'membre'
                                                            ].shortLabel}
                                                        {skills.length > 0 &&
                                                          ` · ${skills.join(', ')}`}
                                                      </div>
                                                    </div>
                                                  </button>

                                                  <div className="flex items-center gap-1 shrink-0">
                                                    <button
                                                      type="button"
                                                      data-no-pan="true"
                                                      onClick={() => onInspectMember(member)}
                                                      title="Voir la fiche"
                                                      aria-label={`Voir la fiche de ${displayName}`}
                                                      className={ICON_ACTION_BTN_CLASS}
                                                    >
                                                      <Eye className="w-3.5 h-3.5" />
                                                    </button>
                                                    {editable && (
                                                      <button
                                                        type="button"
                                                        data-no-pan="true"
                                                        onClick={() => onEditMember(member)}
                                                        title="Modifier le membre"
                                                        aria-label={`Modifier ${displayName}`}
                                                        className={ICON_ACTION_BTN_CLASS}
                                                      >
                                                        <Edit3 className="w-3.5 h-3.5" />
                                                      </button>
                                                    )}
                                                  </div>
                                                </div>
                                              </div>
                                            );
                                          })
                                        )}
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

                    {/* Unassigned / Hors équipe Collapsible Column inside Tree */}
                    {hasUnassignedColumn && (
                      <section
                        aria-label="Membres hors équipe"
                        className="relative flex flex-col items-center w-[340px] px-4 shrink-0"
                      >
                        {totalColumns > 1 && (
                          <div
                            className={`absolute top-0 left-0 right-1/2 h-px ${CONNECTOR_LINE_CLASS}`}
                            aria-hidden="true"
                          />
                        )}
                        <div className={`w-px h-7 ${CONNECTOR_LINE_CLASS}`} aria-hidden="true" />

                        <div className="relative w-full p-4 space-y-3 bg-white dark:bg-[#171B24] border border-dashed border-slate-400/70 dark:border-[#414E66] rounded-xl shadow-[0_2px_10px_rgba(15,23,42,0.05)] dark:shadow-[0_4px_16px_rgba(0,0,0,0.28)]">
                          <div className="flex items-start gap-3">
                            <div className="w-12 h-12 rounded-full bg-slate-100 dark:bg-[#1F2635] border border-slate-200 dark:border-[#313B50] flex items-center justify-center shrink-0">
                              <Users className="w-5 h-5 text-slate-600 dark:text-slate-300" />
                            </div>
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                                Membres hors équipe
                              </h3>
                              <p className="text-xs text-slate-600 dark:text-slate-300">
                                Non rattachés à une équipe
                              </p>
                              <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 pt-0.5">
                                {teamOrgData.unassignedMembers.length} membre
                                {teamOrgData.unassignedMembers.length > 1 ? 's' : ''}
                              </div>
                            </div>
                          </div>

                          {canManageTeams && teamOrgData.unassignedMembers.length > 0 && (
                            <div className="pt-2.5 border-t border-slate-100 dark:border-[#242D40]">
                              <button
                                type="button"
                                data-no-pan="true"
                                onClick={() =>
                                  openAddModal({
                                    tab: 'assign',
                                    preselectUids: teamOrgData.unassignedMembers
                                      .slice(0, 1)
                                      .map(u => u.member.uid)
                                  })
                                }
                                className="w-full px-3 py-1.5 rounded-lg bg-[#F4F7FB] dark:bg-[#1F2635] hover:bg-slate-200/80 dark:hover:bg-[#2A3347] border border-slate-200 dark:border-[#313B50] text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
                              >
                                <UserPlus className="w-3.5 h-3.5 shrink-0" />
                                <span>Affecter à une équipe</span>
                              </button>
                            </div>
                          )}

                          <NodeToggleButton
                            collapsed={isUnassignedCollapsed}
                            onClick={() => setIsUnassignedCollapsed(v => !v)}
                            ariaLabel={
                              isUnassignedCollapsed
                                ? 'Déplier les membres hors équipe'
                                : 'Replier les membres hors équipe'
                            }
                          />
                        </div>

                        {!isUnassignedCollapsed && (
                          <div className="w-full pl-5 pt-7 pb-1 relative space-y-2.5">
                            <div
                              className={`absolute left-1/2 top-0 h-3 w-px -translate-x-1/2 ${CONNECTOR_LINE_CLASS}`}
                              aria-hidden="true"
                            />
                            <div
                              className={`absolute left-5 right-1/2 top-3 h-px ${CONNECTOR_LINE_CLASS}`}
                              aria-hidden="true"
                            />
                            <div
                              className={`absolute left-5 top-3 h-4 w-px ${CONNECTOR_LINE_CLASS}`}
                              aria-hidden="true"
                            />
                            {teamOrgData.unassignedMembers.length === 0 ? (
                              <div className="relative pl-4">
                                <div
                                  className={`absolute left-0 top-0 h-1/2 w-px ${CONNECTOR_LINE_CLASS}`}
                                  aria-hidden="true"
                                />
                                <div
                                  className={`absolute left-0 top-1/2 w-4 h-px ${CONNECTOR_LINE_CLASS}`}
                                  aria-hidden="true"
                                />
                                <div className="p-3 rounded-xl bg-white/80 dark:bg-[#171B24]/75 border border-dashed border-slate-300 dark:border-[#364155] text-center text-xs text-slate-500 dark:text-slate-400">
                                  Tous les membres sont affectés.
                                </div>
                              </div>
                            ) : (
                              teamOrgData.unassignedMembers.map(
                                ({ member, displayName, accesses, isOwner }, idx) => {
                                  const editable = canEditMember(member);
                                  const isSelf = currentUser?.uid === member.uid;
                                  const isLastUnassigned =
                                    idx === teamOrgData.unassignedMembers.length - 1;
                                  const skills = [
                                    ...(member.instruments || []),
                                    ...(member.vocalRoles || []),
                                    ...(member.regieRoles || [])
                                  ]
                                    .filter(Boolean)
                                    .slice(0, 2);

                                  return (
                                    <div key={member.uid} className="relative pl-4">
                                      <div
                                        className={`absolute left-0 top-0 h-1/2 w-px ${CONNECTOR_LINE_CLASS}`}
                                        aria-hidden="true"
                                      />
                                      {!isLastUnassigned && (
                                        <div
                                          className={`absolute left-0 top-1/2 -bottom-2.5 w-px ${CONNECTOR_LINE_CLASS}`}
                                          aria-hidden="true"
                                        />
                                      )}
                                      <div
                                        className={`absolute left-0 top-1/2 w-4 h-px ${CONNECTOR_LINE_CLASS}`}
                                        aria-hidden="true"
                                      />
                                      <div
                                        className={`p-2.5 flex items-center gap-2.5 transition-colors hover:border-blue-400/80 dark:hover:border-blue-500/50 ${CARD_SURFACE_CLASS}`}
                                      >
                                        <button
                                          type="button"
                                          data-no-pan="true"
                                          onClick={() => handleMemberNodeActivate(member)}
                                          className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer rounded-lg p-1 -m-1 hover:bg-slate-50 dark:hover:bg-[#1E2432] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
                                        >
                                          <UserAvatar
                                            displayName={displayName}
                                            sizeClass="w-10 h-10 text-sm"
                                            iconClass="w-4 h-4"
                                            fallbackClassName="bg-slate-100 dark:bg-[#1F2635] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-[#313B50]"
                                          />
                                          <div className="min-w-0 flex-1">
                                            <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                              {displayName}
                                              {isSelf && (
                                                <span className="ml-1 font-medium text-blue-600 dark:text-blue-400">
                                                  (Moi)
                                                </span>
                                              )}
                                            </div>
                                            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                              {isOwner
                                                ? 'Propriétaire · Admin'
                                                : formatAccessSummary(accesses)}
                                              {skills.length > 0 && ` · ${skills.join(', ')}`}
                                            </div>
                                          </div>
                                        </button>

                                        <div className="flex items-center gap-1 shrink-0">
                                          {canManageTeams && (
                                            <button
                                              type="button"
                                              data-no-pan="true"
                                              onClick={() =>
                                                openAddModal({
                                                  tab: 'assign',
                                                  preselectUids: [member.uid]
                                                })
                                              }
                                              title="Affecter à une équipe"
                                              aria-label={`Affecter ${displayName} à une équipe`}
                                              className={ICON_ACTION_BTN_CLASS}
                                            >
                                              <Plus className="w-3.5 h-3.5" />
                                            </button>
                                          )}
                                          {editable && (
                                            <button
                                              type="button"
                                              data-no-pan="true"
                                              onClick={() => onEditMember(member)}
                                              title="Modifier le membre"
                                              aria-label={`Modifier ${displayName}`}
                                              className={ICON_ACTION_BTN_CLASS}
                                            >
                                              <Edit3 className="w-3.5 h-3.5" />
                                            </button>
                                          )}
                                        </div>
                                      </div>
                                    </div>
                                  );
                                }
                              )
                            )}
                          </div>
                        )}
                      </section>
                    )}
                  </div>
                </div>
              )
            )}
          </div>
        </div>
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
                              Code espace :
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
                        Partagez ce QR Code ou ce lien à un nouveau musicien : dès qu&apos;il rejoint l&apos;espace, il apparaîtra dans l&apos;organigramme pour être affecté à une équipe et un pôle.
                      </p>
                    </>
                  ) : (
                    <div className="py-8 text-xs text-slate-500 dark:text-gray-400">
                      Aucun code d&apos;invitation configuré pour cet espace.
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
