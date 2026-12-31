import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { useApp } from '../context/AppContext';
import { AppSelect } from './AppSelect';
import { 
  Users, 
  Library,
  Plus, 
  KeyRound, 
  Copy, 
  Check, 
  ShieldCheck, 
  UserCheck, 
  Sparkles, 
  Share2, 
  Layers,
  Shield,
  User as UserIcon,
  Lock,
  Trash2,
  Pencil,
  X,
  ChevronDown,
  BookOpen,
  Eye,
  AlertTriangle,
  Loader2,
  UserPlus,
  UserMinus,
  Search,
  Monitor,
  Link2,
  QrCode,
  HardDrive,
  FolderOpen,
  Settings,
  RotateCcw,
  ArrowRight
} from 'lucide-react';
import {
  extractGoogleDriveFolderId,
  getDriveAccessToken,
  getDriveFolderMeta
} from '../services/googleDriveService';
import { AccessPermission, Group } from '../types';
import {
  ACCESS_ORDER,
  ACCESS_DEFINITIONS,
  toggleAccessInList,
  resolveMemberAccesses,
  formatAccessSummary
} from '../utils/accessUtils';
import { AssignMembersModal } from './AssignMembersModal';
import { RoleMatrixModal } from './RoleMatrixModal';
import { GuestQrCodeModal } from './GuestQrCodeModal';
import { GuestQrScannerModal } from './GuestQrScannerModal';
import { UserAvatar } from '../utils/avatarPresets';
import { DuplicateCleanerSection } from './DuplicateCleanerSection';
import { GroupAnalyticsDashboard } from './GroupAnalyticsDashboard';
import { compareMembersByFirstName, formatMemberDisplayName } from '../utils/memberNameUtils';
import { useEscapeKey } from '../utils/useEscapeKey';

const ACCESS_ICONS: Record<AccessPermission, React.FC<{ className?: string }>> = {
  admin: Shield,
  membre: UserCheck,
  regie: Monitor
};

// Sélecteur de filtre par accès cumulable
const AccessFilterDropdown: React.FC<{
  value: 'all' | AccessPermission;
  onChange: (access: 'all' | AccessPermission) => void;
}> = ({ value, onChange }) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
      window.addEventListener('keydown', handleKeyDown);
      return () => {
        document.removeEventListener('mousedown', handleOutsideClick);
        window.removeEventListener('keydown', handleKeyDown);
      };
    }
  }, [isOpen]);

  const currentMeta = value === 'all' ? null : ACCESS_DEFINITIONS[value];
  const CurrentIcon = value === 'all' ? Users : ACCESS_ICONS[value];

  return (
    <div ref={containerRef} className="relative inline-block text-left">
      <button
        type="button"
        onClick={() => setIsOpen(prev => !prev)}
        className={`px-3 py-2 rounded-lg border text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer min-w-[165px] justify-between whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 ${
          isOpen
            ? 'bg-[#EDF1F5] dark:bg-[#1C1C24] border-blue-500 text-slate-900 dark:text-white'
            : !currentMeta
            ? 'bg-[#EDF1F5] dark:bg-[#16161C] border-slate-300 dark:border-[#2E2E3A] text-slate-800 dark:text-gray-200 hover:border-slate-400 dark:hover:border-[#404050]'
            : `${currentMeta.badgeStyle} hover:brightness-105`
        }`}
        aria-expanded={isOpen}
      >
        <span className="flex items-center gap-1.5 truncate">
          <CurrentIcon className="w-3.5 h-3.5 shrink-0" />
          <span>{currentMeta ? `Accès ${currentMeta.label}` : 'Tous les accès'}</span>
        </span>
        <ChevronDown className={`w-3.5 h-3.5 opacity-70 transition-transform duration-150 shrink-0 ${
          isOpen ? 'rotate-180 opacity-100 text-blue-600 dark:text-blue-400' : ''
        }`} />
      </button>

      {isOpen && (
        <div className="absolute left-0 sm:left-auto sm:right-0 top-full mt-1.5 w-60 bg-slate-50 dark:bg-[#141416] border border-slate-300 dark:border-[#2A2A2D] rounded-xl shadow-2xl p-1.5 z-50 animate-in fade-in zoom-in-95 duration-100">
          <div className="px-2.5 py-1.5 mb-1 border-b border-slate-200 dark:border-[#24242C]">
            <span className="text-[11px] font-semibold text-slate-500 dark:text-gray-400">Filtrer par accès</span>
          </div>
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => { onChange('all'); setIsOpen(false); }}
              className={`w-full px-2.5 py-2 sm:py-1.5 rounded-xl sm:rounded-lg border text-xs flex items-center gap-2 transition-colors cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 ${
                value === 'all'
                  ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-400/70 dark:border-blue-500/60 text-blue-800 dark:text-blue-200 font-semibold'
                  : 'bg-white dark:bg-[#101014] border-slate-200/80 dark:border-[#262630] text-slate-700 dark:text-gray-200 hover:bg-slate-100 dark:hover:bg-[#22222C] hover:border-slate-300 dark:hover:border-[#343442]'
              }`}
            >
              <span className="w-5 h-5 rounded-md flex items-center justify-center shrink-0 bg-[#EDF1F5] dark:bg-[#26262E] text-slate-600 dark:text-gray-400 border border-slate-300 dark:border-[#333]">
                <Users className="w-3 h-3" />
              </span>
              <span className="flex-1 truncate">Tous les accès</span>
              <span
                className={`w-4 h-4 rounded-full shrink-0 flex items-center justify-center border transition-colors ${
                  value === 'all'
                    ? 'bg-blue-600 border-blue-500 text-white'
                    : 'border-slate-300 dark:border-[#444] bg-[#EDF1F5] dark:bg-[#1C1C1E]'
                }`}
              >
                {value === 'all' && <Check className="w-2.5 h-2.5 stroke-[3]" />}
              </span>
            </button>

            {ACCESS_ORDER.map((accKey) => {
              const meta = ACCESS_DEFINITIONS[accKey];
              const Icon = ACCESS_ICONS[accKey];
              const isSelected = value === accKey;
              return (
                <button
                  key={accKey}
                  type="button"
                  onClick={() => { onChange(accKey); setIsOpen(false); }}
                  className={`w-full px-2.5 py-2 sm:py-1.5 rounded-xl sm:rounded-lg border text-xs flex items-center gap-2 transition-colors cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 ${
                    isSelected
                      ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-400/70 dark:border-blue-500/60 text-blue-800 dark:text-blue-200 font-semibold'
                      : 'bg-white dark:bg-[#101014] border-slate-200/80 dark:border-[#262630] text-slate-700 dark:text-gray-200 hover:bg-slate-100 dark:hover:bg-[#22222C] hover:border-slate-300 dark:hover:border-[#343442]'
                  }`}
                >
                  <span className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 ${meta.iconBoxStyle}`}>
                    <Icon className="w-3 h-3" />
                  </span>
                  <span className="flex-1 truncate">{meta.label}</span>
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
            })}
          </div>
        </div>
      )}
    </div>
  );
};

// Sélecteur multi-accès cumulables pour un membre dans la bibliothèque active
const AccessSelectorDropdown: React.FC<{
  value: AccessPermission[];
  onChange: (nextAccesses: AccessPermission[]) => void;
  isOwner?: boolean;
  disabled?: boolean;
  align?: 'left' | 'right';
  className?: string;
  triggerLabelOverride?: string;
}> = ({ value, onChange, isOwner = false, disabled = false, align = 'right', className = '', triggerLabelOverride }) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
      window.addEventListener('keydown', handleKeyDown);
      return () => {
        document.removeEventListener('mousedown', handleOutsideClick);
        window.removeEventListener('keydown', handleKeyDown);
      };
    }
  }, [isOpen]);

  const hasAdmin = value.includes('admin');
  const summaryLabel = triggerLabelOverride || (isOwner ? 'Propriétaire · Admin' : formatAccessSummary(value));

  const triggerStyle = hasAdmin
    ? ACCESS_DEFINITIONS.admin.badgeStyle
    : value.length === 1
    ? ACCESS_DEFINITIONS[value[0]].badgeStyle
    : 'bg-[#EDF1F5] dark:bg-[#181820] text-slate-800 dark:text-gray-200 border-slate-300 dark:border-[#2E2E3A]';

  return (
    <div ref={containerRef} className={`relative inline-block text-left ${className}`}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setIsOpen(prev => !prev)}
        className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold flex items-center justify-between gap-2 transition-all cursor-pointer shadow-xs max-w-[230px] whitespace-nowrap ${
          isOpen
            ? 'bg-[#EDF1F5] dark:bg-[#1C1C24] border-blue-500 ring-2 ring-blue-500/30 text-slate-900 dark:text-white'
            : `${triggerStyle} hover:brightness-110`
        } ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
        aria-expanded={isOpen}
        title="Choisir les accès cumulables de ce membre dans cet espace"
      >
        <span className="flex items-center gap-1.5 min-w-0">
          {hasAdmin ? (
            <Shield className="w-3.5 h-3.5 shrink-0 text-blue-600 dark:text-blue-400" />
          ) : value.length === 1 && value[0] === 'regie' ? (
            <Monitor className="w-3.5 h-3.5 shrink-0 text-cyan-700 dark:text-cyan-400" />
          ) : (
            <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-slate-600 dark:text-gray-400" />
          )}
          <span className="truncate">{summaryLabel}</span>
        </span>
        <ChevronDown className={`w-3.5 h-3.5 opacity-70 transition-transform duration-200 shrink-0 ${isOpen ? 'rotate-180 opacity-100 text-blue-600 dark:text-blue-400' : ''}`} />
      </button>

      {isOpen && (
        <div
          className={`absolute ${align === 'right' ? 'left-0 sm:left-auto sm:right-0' : 'left-0'} top-full mt-1.5 w-[min(21rem,calc(100vw-2.5rem))] sm:w-96 bg-white dark:bg-[#121217] border border-slate-300 dark:border-[#2E2E38] rounded-xl shadow-2xl p-2.5 z-50 animate-in fade-in zoom-in-95 duration-100 text-left`}
        >
          <div className="flex items-center justify-between px-2 py-1.5 border-b border-slate-200 dark:border-[#24242C] mb-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
              <Shield className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              <span>Accès cumulables</span>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="text-[11px] font-medium text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white px-2 py-1 rounded-md bg-[#EDF1F5] dark:bg-[#1C1C22] hover:bg-slate-200 dark:hover:bg-[#262630] border border-slate-300 dark:border-[#30303C] cursor-pointer transition-colors"
            >
              Fermer
            </button>
          </div>

          {isOwner && (
            <div className="mb-2 px-2.5 py-2 rounded-lg bg-blue-50 dark:bg-blue-950/30 border border-blue-400/40 dark:border-blue-500/30 text-[11px] text-blue-800 dark:text-blue-200 flex items-center gap-2">
              <Lock className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
              <span>Propriétaire de l'espace : tous les accès restent activés en permanence.</span>
            </div>
          )}

          <div className="space-y-1.5 max-h-[68vh] overflow-y-auto pr-0.5 custom-scrollbar">
            {ACCESS_ORDER.map((accKey) => {
              const meta = ACCESS_DEFINITIONS[accKey];
              const Icon = ACCESS_ICONS[accKey];
              const isChecked = value.includes(accKey);

              return (
                <button
                  key={accKey}
                  type="button"
                  disabled={isOwner}
                  onClick={() => {
                    if (isOwner) return;
                    const next = toggleAccessInList(value, accKey, isOwner);
                    onChange(next);
                  }}
                  className={`w-full p-2.5 rounded-xl sm:rounded-lg border text-left transition-colors flex items-start gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 ${
                    isOwner ? 'opacity-80 cursor-not-allowed' : 'cursor-pointer'
                  } ${
                    isChecked
                      ? 'bg-blue-50 dark:bg-blue-950/40 border-blue-400/70 dark:border-blue-500/60'
                      : 'bg-white dark:bg-[#101014] hover:bg-slate-100 dark:hover:bg-[#22222C] border-slate-200/80 dark:border-[#262630] hover:border-slate-300 dark:hover:border-[#343442]'
                  }`}
                >
                  <div className={`w-4 h-4 mt-0.5 rounded border flex items-center justify-center shrink-0 transition-colors ${
                    isChecked
                      ? 'bg-blue-600 border-blue-500 text-white'
                      : 'bg-[#EDF1F5] dark:bg-[#1C1C1E] border-slate-300 dark:border-[#444]'
                  }`}>
                    {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 ${meta.iconBoxStyle}`}>
                        <Icon className="w-3 h-3" />
                      </span>
                      <span className="font-bold text-xs text-slate-900 dark:text-white">{meta.label}</span>
                      {accKey === 'admin' && (
                        <span className="text-[10px] text-blue-700 dark:text-blue-300 font-medium">· Accès complet</span>
                      )}
                      {accKey === 'regie' && (
                        <span className="text-[10px] text-cyan-700 dark:text-cyan-300 font-medium">· Projections uniquement</span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-gray-400 leading-snug mt-1">
                      {meta.description}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="px-2 pt-2 mt-2 border-t border-slate-200 dark:border-[#24242C] text-[10px] text-slate-600 dark:text-gray-400 flex items-center justify-between gap-2">
            <span>Cochez un ou plusieurs accès</span>
            <span className="text-emerald-700 dark:text-emerald-400 font-medium">Effet immédiat</span>
          </div>
        </div>
      )}
    </div>
  );
};

export const GroupManager: React.FC = () => {
  const { 
    currentUser, 
    currentGroup, 
    groups, 
    songs,
    setlists,
    librarySyncError,
    switchGroup, 
    createGroup, 
    updateGroup,
    deleteGroup,
    joinGroup, 
    allUsers,
    effectiveAccesses,
    updateUserAccesses,
    bulkUpdateUserAccesses,
    bulkRemoveMembersFromGroup,
    bulkDeleteUserAccounts,
    assignMembersToGroup,
    removeMemberFromGroup,
    setIsAuthModalOpen,
    canManageGroups,
    canAccessMembers,
    setActiveTab,
    isSuperAdmin,
    toggleLibraryGuestMode,
    showNotification
  } = useApp();

  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupDesc, setNewGroupDesc] = useState('');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [joinStatus, setJoinStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [isCopied, setIsCopied] = useState(false);
  const [isMemberLinkCopied, setIsMemberLinkCopied] = useState(false);
  const [isUpdatingGuestMode, setIsUpdatingGuestMode] = useState(false);
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);
  const [isJoinQrScannerOpen, setIsJoinQrScannerOpen] = useState(false);

  // Onglets internes de la carte principale & recherche membre
  const [activeSectionTab, setActiveSectionTab] = useState<'members' | 'share' | 'settings'>('members');
  const [memberSearchQuery, setMemberSearchQuery] = useState('');

  // Modal d'assignation multiselect
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [assignModalTargetGroupId, setAssignModalTargetGroupId] = useState<string | undefined>(undefined);
  const [memberAccessFilter, setMemberAccessFilter] = useState<'all' | AccessPermission>('all');
  const [isRoleMatrixOpen, setIsRoleMatrixOpen] = useState(false);

  const openAssignModal = (groupId?: string) => {
    setAssignModalTargetGroupId(groupId || currentGroup?.id);
    setIsAssignModalOpen(true);
  };

  // Group editing state
  const [isEditingGroup, setIsEditingGroup] = useState(false);
  const [editGroupName, setEditGroupName] = useState('');
  const [editGroupDesc, setEditGroupDesc] = useState('');
  const [isSavingGroupEdit, setIsSavingGroupEdit] = useState(false);

  // Google Drive shared folder configuration state
  const [isEditingDriveFolder, setIsEditingDriveFolder] = useState(false);
  const [driveUrlInput, setDriveUrlInput] = useState('');
  const [driveNameInput, setDriveNameInput] = useState('');
  const [driveConfigError, setDriveConfigError] = useState<string | null>(null);
  const [isSavingDriveFolder, setIsSavingDriveFolder] = useState(false);

  // Deletion modal state
  const [libraryToDelete, setLibraryToDelete] = useState<Group | null>(null);
  const [isDeletingLibrary, setIsDeletingLibrary] = useState(false);
  const [deleteAssociatedData, setDeleteAssociatedData] = useState(true);

  const [isDuplicatesOpen, setIsDuplicatesOpen] = useState(false);

  const canDeleteLibrary = (g: Group) => {
    return Boolean(isSuperAdmin || (currentUser?.uid && g.ownerId === currentUser.uid));
  };

  const handleConfirmDelete = async () => {
    if (!libraryToDelete) return;
    setIsDeletingLibrary(true);
    try {
      await deleteGroup(libraryToDelete.id, { deleteAssociatedData });
      if (isEditingGroup && currentGroup?.id === libraryToDelete.id) {
        setIsEditingGroup(false);
      }
      setLibraryToDelete(null);
    } catch (err) {
      console.error('Delete library error:', err);
      showNotification({
        title: 'Erreur de suppression',
        message: err instanceof Error ? err.message : 'Impossible de supprimer cet espace.',
        type: 'error'
      });
    } finally {
      setIsDeletingLibrary(false);
    }
  };

  // Multiselect pour le tableau des membres
  const [selectedUserUids, setSelectedUserUids] = useState<string[]>([]);
  const [isBulkActionLoading, setIsBulkActionLoading] = useState(false);
  const [bulkAccessSelection, setBulkAccessSelection] = useState<AccessPermission[]>(['membre']);
  const [bulkLibraryMenuOpen, setBulkLibraryMenuOpen] = useState(false);
  const bulkLibraryMenuRef = useRef<HTMLDivElement>(null);
  const [isBulkDeleteModalOpen, setIsBulkDeleteModalOpen] = useState(false);

  useEffect(() => {
    if (!bulkLibraryMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (bulkLibraryMenuRef.current && !bulkLibraryMenuRef.current.contains(e.target as Node)) {
        setBulkLibraryMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setBulkLibraryMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [bulkLibraryMenuOpen]);

  // Vérifie si un utilisateur fait partie d'une bibliothèque donnée
  const isMemberOfGroup = useCallback((groupId: string | undefined, members: string[] | undefined, userUid: string): boolean => {
    if (!groupId) return false;
    return (members || []).includes(userUid);
  }, []);

  const libraryMembersCount = useMemo(() => {
    return allUsers.filter(u => isMemberOfGroup(currentGroup?.id, currentGroup?.members, u.uid)).length;
  }, [allUsers, currentGroup?.id, currentGroup?.members, isMemberOfGroup]);

  const activeLibrarySongsCount = useMemo(() => {
    if (!currentGroup?.id) return 0;
    return songs.filter(s => s.groupId === currentGroup.id).length;
  }, [songs, currentGroup?.id]);

  const activeLibrarySetlistsCount = useMemo(() => {
    if (!currentGroup?.id) return 0;
    return setlists.filter(st => st.groupId === currentGroup.id).length;
  }, [setlists, currentGroup?.id]);

  const canShowSettingsTab = Boolean(
    currentGroup && (canManageGroups || currentGroup.googleDriveFolderId)
  );

  useEffect(() => {
    if (activeSectionTab === 'settings' && !canShowSettingsTab) {
      setActiveSectionTab('members');
    }
  }, [activeSectionTab, canShowSettingsTab]);

  const filteredUsers = useMemo(() => {
    const normalize = (s: string) =>
      s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const q = normalize(memberSearchQuery.trim());

    return allUsers
      .filter(u => {
        if (!isMemberOfGroup(currentGroup?.id, currentGroup?.members, u.uid)) return false;
        if (memberAccessFilter !== 'all') {
          const memberAccesses = resolveMemberAccesses(currentGroup, u.uid, u.role, u.accesses);
          if (!memberAccesses.includes(memberAccessFilter)) return false;
        }
        if (q) {
          const displayName = normalize(formatMemberDisplayName(u, 'Utilisateur'));
          const email = normalize(u.email || '');
          if (!displayName.includes(q) && !email.includes(q)) return false;
        }
        return true;
      })
      .sort(compareMembersByFirstName);
  }, [allUsers, memberAccessFilter, memberSearchQuery, currentGroup, isMemberOfGroup]);

  const isAllSelected = filteredUsers.length > 0 && filteredUsers.every(u => selectedUserUids.includes(u.uid));
  const isSomeSelected = filteredUsers.some(u => selectedUserUids.includes(u.uid)) && !isAllSelected;

  const toggleSelectUser = (uid: string) => {
    setSelectedUserUids(prev => 
      prev.includes(uid) ? prev.filter(id => id !== uid) : [...prev, uid]
    );
  };

  const toggleSelectAll = () => {
    if (isAllSelected) {
      const visibleUids = new Set(filteredUsers.map(u => u.uid));
      setSelectedUserUids(prev => prev.filter(id => !visibleUids.has(id)));
    } else {
      const combined = new Set([...selectedUserUids, ...filteredUsers.map(u => u.uid)]);
      setSelectedUserUids(Array.from(combined));
    }
  };

  const handleBulkApplyAccesses = async (nextAccesses: AccessPermission[]) => {
    setBulkAccessSelection(nextAccesses);
    if (selectedUserUids.length === 0) return;
    setIsBulkActionLoading(true);
    try {
      await bulkUpdateUserAccesses(selectedUserUids, nextAccesses);
    } catch (err) {
      showNotification({
        title: 'Erreur de mise à jour des accès',
        message: err instanceof Error ? err.message : 'Impossible de modifier les accès sélectionnés.',
        type: 'error'
      });
    } finally {
      setIsBulkActionLoading(false);
    }
  };

  const handleBulkAddToLibrary = async (targetGroupId: string) => {
    if (selectedUserUids.length === 0) return;
    setIsBulkActionLoading(true);
    setBulkLibraryMenuOpen(false);
    try {
      await assignMembersToGroup(targetGroupId, selectedUserUids);
    } catch (err) {
      showNotification({
        title: "Erreur d'assignation",
        message: err instanceof Error ? err.message : 'Impossible d’ajouter les membres à cet espace.',
        type: 'error'
      });
    } finally {
      setIsBulkActionLoading(false);
    }
  };

  const handleBulkRemoveFromCurrentLibrary = async () => {
    if (!currentGroup || selectedUserUids.length === 0) return;
    setIsBulkActionLoading(true);
    try {
      await bulkRemoveMembersFromGroup(currentGroup.id, selectedUserUids);
    } catch (err) {
      showNotification({
        title: 'Erreur de retrait',
        message: err instanceof Error ? err.message : 'Impossible de retirer les membres sélectionnés.',
        type: 'error'
      });
    } finally {
      setIsBulkActionLoading(false);
    }
  };

  const handleBulkDeleteConfirm = async () => {
    if (selectedUserUids.length === 0) return;
    setIsBulkActionLoading(true);
    try {
      await bulkDeleteUserAccounts(selectedUserUids);
      setSelectedUserUids([]);
      setIsBulkDeleteModalOpen(false);
    } catch (err) {
      showNotification({
        title: 'Erreur de suppression',
        message: err instanceof Error ? err.message : 'Impossible de supprimer les comptes sélectionnés.',
        type: 'error'
      });
    } finally {
      setIsBulkActionLoading(false);
    }
  };

  // Copy invite code or link
  const handleCopyInviteCode = () => {
    if (!currentGroup?.inviteCode) return;
    navigator.clipboard.writeText(currentGroup.inviteCode);
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2000);
  };

  const handleCopyInviteLink = () => {
    if (!currentGroup?.inviteCode) return;
    const url = `${window.location.origin}/?inviteCode=${encodeURIComponent(currentGroup.inviteCode)}`;
    navigator.clipboard.writeText(url);
    setIsMemberLinkCopied(true);
    setTimeout(() => setIsMemberLinkCopied(false), 2000);
  };

  const handleToggleGuestMode = async () => {
    if (!currentGroup || isUpdatingGuestMode) return;
    setIsUpdatingGuestMode(true);
    try {
      await toggleLibraryGuestMode(currentGroup.id, !currentGroup.guestEnabled);
    } catch (err) {
      showNotification({
        title: 'Erreur mode visiteur',
        message: err instanceof Error ? err.message : 'Impossible de modifier le mode visiteur.',
        type: 'error'
      });
    } finally {
      setIsUpdatingGuestMode(false);
    }
  };

  useEscapeKey(Boolean(libraryToDelete) && !isDeletingLibrary, () => setLibraryToDelete(null));
  useEscapeKey(isBulkDeleteModalOpen && !isBulkActionLoading, () => setIsBulkDeleteModalOpen(false));

  const [createStatus, setCreateStatus] = useState<string | null>(null);

  const startEditGroup = () => {
    if (!currentGroup) return;
    setEditGroupName(currentGroup.name);
    setEditGroupDesc(currentGroup.description || '');
    setIsEditingGroup(true);
  };

  const handleSaveGroupEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentGroup || !editGroupName.trim()) return;
    setIsSavingGroupEdit(true);
    try {
      await updateGroup(currentGroup.id, {
        name: editGroupName.trim(),
        description: editGroupDesc.trim()
      });
      setIsEditingGroup(false);
    } catch (err) {
      showNotification({
        title: "Erreur d'enregistrement",
        message: err instanceof Error ? err.message : 'Impossible de mettre à jour cet espace.',
        type: 'error'
      });
    } finally {
      setIsSavingGroupEdit(false);
    }
  };

  useEffect(() => {
    setIsEditingGroup(false);
    setIsEditingDriveFolder(false);
    setDriveConfigError(null);
    setMemberSearchQuery('');
    setSelectedUserUids([]);
    setBulkLibraryMenuOpen(false);
  }, [currentGroup?.id]);

  const startEditDriveFolder = () => {
    if (!currentGroup) return;
    setDriveUrlInput(currentGroup.googleDriveFolderUrl || currentGroup.googleDriveFolderId || '');
    setDriveNameInput(currentGroup.googleDriveFolderName || '');
    setDriveConfigError(null);
    setIsEditingDriveFolder(true);
  };

  const handleSaveDriveFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentGroup) return;
    const raw = driveUrlInput.trim();
    if (!raw) {
      setDriveConfigError('Collez le lien ou l’identifiant du dossier Google Drive.');
      return;
    }
    const folderId = extractGoogleDriveFolderId(raw);
    if (!folderId) {
      setDriveConfigError('Lien ou identifiant Google Drive invalide. Exemple : https://drive.google.com/drive/folders/...');
      return;
    }

    setIsSavingDriveFolder(true);
    setDriveConfigError(null);
    try {
      let resolvedName = driveNameInput.trim();
      const existingToken = getDriveAccessToken();
      if (!resolvedName && existingToken) {
        try {
          const meta = await getDriveFolderMeta(folderId, existingToken);
          resolvedName = meta.name;
        } catch {}
      }

      const normalizedUrl = raw.startsWith('http')
        ? raw.slice(0, 500)
        : `https://drive.google.com/drive/folders/${folderId}`;

      const ok = await updateGroup(currentGroup.id, {
        googleDriveFolderId: folderId,
        googleDriveFolderUrl: normalizedUrl,
        googleDriveFolderName: resolvedName ? resolvedName.slice(0, 200) : null
      });
      if (ok) {
        setIsEditingDriveFolder(false);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Impossible d'enregistrer le dossier Google Drive.";
      setDriveConfigError(msg);
      showNotification({ title: 'Erreur Google Drive', message: msg, type: 'error' });
    } finally {
      setIsSavingDriveFolder(false);
    }
  };

  const handleClearDriveFolder = async () => {
    if (!currentGroup) return;
    setIsSavingDriveFolder(true);
    try {
      await updateGroup(currentGroup.id, {
        googleDriveFolderId: null,
        googleDriveFolderUrl: null,
        googleDriveFolderName: null
      });
      setIsEditingDriveFolder(false);
      setDriveUrlInput('');
      setDriveNameInput('');
      setDriveConfigError(null);
    } catch (err) {
      showNotification({
        title: 'Erreur Google Drive',
        message: err instanceof Error ? err.message : 'Impossible de dissocier le dossier Google Drive.',
        type: 'error'
      });
    } finally {
      setIsSavingDriveFolder(false);
    }
  };

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGroupName.trim()) return;
    const name = newGroupName.trim();
    try {
      await createGroup(name, newGroupDesc.trim());
      setNewGroupName('');
      setNewGroupDesc('');
      setCreateStatus(`L’espace « ${name} » a été créé avec succès.`);
      setTimeout(() => setCreateStatus(null), 4000);
    } catch (err) {
      showNotification({
        title: 'Erreur de création',
        message: err instanceof Error ? err.message : 'Impossible de créer l’espace.',
        type: 'error'
      });
    }
  };

  const handleJoinGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCodeInput.trim()) return;
    try {
      const success = await joinGroup(joinCodeInput.trim());
      if (success) {
        setJoinStatus('success');
        setJoinCodeInput('');
        setTimeout(() => setJoinStatus('idle'), 3000);
      } else {
        setJoinStatus('error');
        setTimeout(() => setJoinStatus('idle'), 3000);
      }
    } catch (err) {
      setJoinStatus('error');
      setTimeout(() => setJoinStatus('idle'), 3000);
      showNotification({
        title: "Erreur d'adhésion",
        message: err instanceof Error ? err.message : 'Impossible de rejoindre cet espace.',
        type: 'error'
      });
    }
  };

  const handleScannedJoinCode = async (scannedCode: string) => {
    setIsJoinQrScannerOpen(false);
    setJoinCodeInput(scannedCode);
    try {
      const success = await joinGroup(scannedCode);
      if (success) {
        setJoinStatus('success');
        setJoinCodeInput('');
        setTimeout(() => setJoinStatus('idle'), 3000);
      } else {
        setJoinStatus('error');
        setTimeout(() => setJoinStatus('idle'), 3000);
      }
    } catch (err) {
      setJoinStatus('error');
      setTimeout(() => setJoinStatus('idle'), 3000);
      showNotification({
        title: "Erreur d'adhésion",
        message: err instanceof Error ? err.message : 'Impossible de rejoindre cet espace.',
        type: 'error'
      });
    }
  };

  const isCurrentUserOwner = Boolean(currentGroup && currentUser?.uid && currentGroup.ownerId === currentUser.uid);
  const visibleGroups = groups.filter(
    g => isSuperAdmin || !currentUser?.uid || g.ownerId === currentUser.uid || (g.members || []).includes(currentUser.uid)
  );
  const hasActiveMemberFilters = memberAccessFilter !== 'all' || memberSearchQuery.trim().length > 0;

  return (
    <div className="max-w-5xl mx-auto px-3 sm:px-6 py-4 sm:py-6 pb-12 text-slate-900 dark:text-[#E0E0E0]">

      {/* Carte principale : Bandeau compact, compteurs et onglets internes */}
      <div className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-2xl mb-6 overflow-hidden">

        {/* 1. Bandeau compact d'identité + actions rapides de partage */}
        <div className="p-4 sm:p-6 pb-4 sm:pb-5 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex-1 min-w-0 space-y-1.5">
              <div className="flex items-center gap-2.5 flex-wrap">
                <div className="min-w-[230px] max-w-full sm:max-w-md flex-1">
                  <AppSelect
                    ariaLabel="Choisir l'espace actif"
                    value={currentGroup?.id || ''}
                    disabled={groups.length === 0}
                    placeholder="Aucun espace"
                    leftIcon={<Library className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />}
                    onChange={(val) => {
                      if (val) switchGroup(val);
                    }}
                    options={
                      groups.length === 0
                        ? [{ value: '', label: 'Aucun espace' }]
                        : visibleGroups.map((g) => {
                            const isOwner = Boolean(currentUser?.uid && g.ownerId === currentUser.uid);
                            const isMember = Boolean(currentUser?.uid && (g.members || []).includes(currentUser.uid));
                            const memberCount = (g.members || []).length;
                            const roleSuffix = isOwner ? 'Propriétaire' : isMember ? 'Membre' : 'Supervision';
                            return {
                              value: g.id,
                              label: `${g.name} · ${roleSuffix} · ${memberCount} membre${memberCount > 1 ? 's' : ''}`,
                              selectedLabel: g.name
                            };
                          })
                    }
                    triggerClassName="w-full bg-[#EDF1F5] dark:bg-[#16161C] hover:bg-slate-200/80 dark:hover:bg-[#1C1C24] border border-slate-300 dark:border-[#2E2E3A] hover:border-slate-400 dark:hover:border-[#3E3E4A] rounded-lg px-3 py-2 text-sm font-bold text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              {currentGroup && (
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-gray-400">
                  {currentGroup.description && (
                    <span className="truncate max-w-xl text-slate-600 dark:text-gray-300">
                      {currentGroup.description}
                    </span>
                  )}
                  {currentGroup.description && <span aria-hidden="true">·</span>}
                  <span>
                    {isCurrentUserOwner
                      ? 'Propriétaire'
                      : canManageGroups
                      ? 'Administrateur'
                      : 'Consultation seule'}
                  </span>
                  {currentGroup.guestEnabled && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                        Lecture visiteur activée
                      </span>
                    </>
                  )}
                </div>
              )}
            </div>

            {currentGroup && (
              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                <button
                  type="button"
                  onClick={() => setActiveSectionTab('share')}
                  className={`px-3 py-2 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 ${
                    activeSectionTab === 'share'
                      ? 'bg-blue-50 dark:bg-blue-950/40 border-blue-400/70 dark:border-blue-500/60 text-blue-700 dark:text-blue-300'
                      : 'bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#252529] border-slate-300 dark:border-[#333] text-slate-800 dark:text-gray-200'
                  }`}
                >
                  <Share2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  <span>Partager</span>
                </button>

                {currentGroup.inviteCode && (
                  <button
                    type="button"
                    onClick={() => setIsQrModalOpen(true)}
                    className="px-3 py-2 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#252529] border border-slate-300 dark:border-[#333] text-xs font-semibold text-slate-800 dark:text-gray-200 flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
                    title="Afficher et télécharger le QR Code de l’espace"
                  >
                    <QrCode className="w-3.5 h-3.5 text-cyan-700 dark:text-cyan-400" />
                    <span>QR Code</span>
                  </button>
                )}

                {canManageGroups && (
                  <button
                    type="button"
                    onClick={() => openAssignModal(currentGroup.id)}
                    className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Ajouter des membres</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Compteurs clés tabulaires */}
          {currentGroup && (
            <div className="grid grid-cols-3 divide-x divide-slate-200 dark:divide-[#222226] border-t border-slate-200 dark:border-[#222226] pt-4">
              <div className="pr-3 sm:pr-5">
                <div className="text-[11px] font-medium text-slate-500 dark:text-gray-400">Membres</div>
                <div className="mt-0.5 text-lg sm:text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                  {libraryMembersCount}
                </div>
              </div>
              <div className="px-3 sm:px-5">
                <div className="text-[11px] font-medium text-slate-500 dark:text-gray-400">Chants</div>
                <div className="mt-0.5 text-lg sm:text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                  {activeLibrarySongsCount}
                </div>
              </div>
              <div className="pl-3 sm:pl-5">
                <div className="text-[11px] font-medium text-slate-500 dark:text-gray-400">Setlists</div>
                <div className="mt-0.5 text-lg sm:text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                  {activeLibrarySetlistsCount}
                </div>
              </div>
            </div>
          )}

          {currentGroup && librarySyncError && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
              <span className="leading-relaxed">{librarySyncError}</span>
            </div>
          )}
        </div>

        {/* Barre d'onglets internes */}
        {currentGroup && (
          <div className="px-4 sm:px-6 border-t border-b border-slate-200 dark:border-[#222224] bg-[#F8FAFC] dark:bg-[#0D0D0F] flex items-center gap-1 overflow-x-auto scrollbar-none">
            <button
              type="button"
              onClick={() => setActiveSectionTab('members')}
              className={`px-3.5 py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-none ${
                activeSectionTab === 'members'
                  ? 'border-blue-600 text-blue-700 dark:text-blue-400'
                  : 'border-transparent text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Accès en masse</span>
              <span className="font-mono tabular-nums text-[11px] opacity-75">{libraryMembersCount}</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveSectionTab('share')}
              className={`px-3.5 py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-none ${
                activeSectionTab === 'share'
                  ? 'border-blue-600 text-blue-700 dark:text-blue-400'
                  : 'border-transparent text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>Partage & invitations</span>
            </button>

            {canShowSettingsTab && (
              <button
                type="button"
                onClick={() => setActiveSectionTab('settings')}
                className={`px-3.5 py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-none ${
                  activeSectionTab === 'settings'
                    ? 'border-blue-600 text-blue-700 dark:text-blue-400'
                    : 'border-transparent text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Settings className="w-3.5 h-3.5" />
                <span>Intégrations & réglages</span>
              </button>
            )}
          </div>
        )}

        {/* Contenu de l'onglet actif */}
        <div className="p-4 sm:p-6">
          {!currentGroup ? (
            <div className="py-8 text-center space-y-2">
              <Library className="w-7 h-7 text-slate-400 mx-auto" />
              <p className="text-sm font-semibold text-slate-900 dark:text-white">Aucun espace sélectionné</p>
              <p className="text-xs text-slate-500 dark:text-gray-400">
                Rejoignez ou créez un espace ci-dessous pour commencer.
              </p>
            </div>
          ) : activeSectionTab === 'members' ? (
            <div className="space-y-4">
              {/* Orientation vers l'annuaire Membres */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-[#222226] text-xs">
                <p className="text-slate-600 dark:text-gray-400">
                  Gérez ici les droits d&apos;accès et l&apos;affectation par lot. Pour les fiches, compétences, équipes et coordonnées, utilisez <strong className="text-slate-900 dark:text-white font-semibold">Membres</strong>.
                </p>
                {canAccessMembers && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('members')}
                    className="px-3 py-1.5 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#252529] border border-slate-300 dark:border-[#333] text-xs font-semibold text-slate-800 dark:text-gray-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-center"
                  >
                    <Users className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    <span>Ouvrir Membres</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Barre d'outils : Recherche + Filtre + Tableau des accès */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                <div className="relative flex-1 min-w-0">
                  <Search className="w-3.5 h-3.5 text-slate-400 dark:text-gray-500 pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={memberSearchQuery}
                    onChange={(e) => setMemberSearchQuery(e.target.value)}
                    placeholder="Rechercher un membre par nom ou e-mail..."
                    aria-label="Rechercher un membre par nom ou e-mail"
                    className="w-full bg-[#EDF1F5] dark:bg-[#16161C] border border-slate-300 dark:border-[#2E2E3A] focus:border-blue-500 rounded-lg pl-9 pr-8 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-500 dark:placeholder:text-gray-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/30"
                  />
                  {memberSearchQuery && (
                    <button
                      type="button"
                      onClick={() => setMemberSearchQuery('')}
                      aria-label="Effacer la recherche"
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-md bg-white dark:bg-[#101014] border border-slate-300 dark:border-[#2E2E38] text-slate-500 hover:text-slate-900 dark:hover:text-white flex items-center justify-center cursor-pointer transition-colors"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2 flex-wrap shrink-0">
                  <AccessFilterDropdown
                    value={memberAccessFilter}
                    onChange={setMemberAccessFilter}
                  />

                  <button
                    type="button"
                    onClick={() => setIsRoleMatrixOpen(true)}
                    className="px-3 py-2 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#252529] border border-slate-300 dark:border-[#333] text-xs font-semibold text-slate-800 dark:text-gray-200 flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                    title="Consulter le tableau comparatif des accès cumulables"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    <span>Tableau des accès</span>
                  </button>

                  {!canManageGroups && !currentUser && (
                    <button
                      type="button"
                      onClick={() => setIsAuthModalOpen(true)}
                      className="px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <UserIcon className="w-3.5 h-3.5" />
                      <span>Se connecter</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Barre d'actions en masse contextuelle */}
              {canManageGroups && selectedUserUids.length > 0 && (
                <div className="p-3 rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-blue-400/50 dark:border-blue-500/35 flex flex-wrap items-center justify-between gap-2.5 text-xs">
                  <div className="flex items-center gap-2.5 text-blue-800 dark:text-blue-200 font-semibold">
                    <span className="font-mono tabular-nums">
                      {selectedUserUids.length} membre{selectedUserUids.length > 1 ? 's' : ''} sélectionné{selectedUserUids.length > 1 ? 's' : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedUserUids([])}
                      className="px-2 py-1 rounded-md bg-white dark:bg-[#14141A] hover:bg-slate-100 dark:hover:bg-[#1E1E26] border border-blue-300/70 dark:border-blue-500/30 text-[11px] font-medium text-slate-700 dark:text-gray-300 cursor-pointer transition-colors"
                    >
                      Effacer
                    </button>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <AccessSelectorDropdown
                      value={bulkAccessSelection}
                      onChange={handleBulkApplyAccesses}
                      disabled={isBulkActionLoading}
                      align="right"
                      triggerLabelOverride="Appliquer des accès..."
                    />

                    {groups.length > 1 && (
                      <div ref={bulkLibraryMenuRef} className="relative">
                        <button
                          type="button"
                          disabled={isBulkActionLoading}
                          onClick={() => setBulkLibraryMenuOpen(prev => !prev)}
                          aria-expanded={bulkLibraryMenuOpen}
                          className="px-2.5 py-1.5 rounded-lg bg-[#EDF1F5] dark:bg-[#181822] hover:bg-slate-200 dark:hover:bg-[#22222E] border border-slate-300 dark:border-[#2E2E3A] text-slate-800 dark:text-gray-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                        >
                          <Library className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                          <span>Ajouter à…</span>
                          <ChevronDown className={`w-3.5 h-3.5 opacity-70 transition-transform duration-150 ${bulkLibraryMenuOpen ? 'rotate-180' : ''}`} />
                        </button>
                        {bulkLibraryMenuOpen && (
                          <div className="absolute right-0 top-full mt-1.5 w-60 bg-slate-50 dark:bg-[#141416] border border-slate-300 dark:border-[#2A2A2D] rounded-xl shadow-2xl p-1.5 z-50 space-y-1 animate-in fade-in zoom-in-95 duration-100">
                            {groups.filter(g => g.id !== currentGroup?.id).map(g => (
                              <button
                                key={g.id}
                                type="button"
                                onClick={() => handleBulkAddToLibrary(g.id)}
                                className="w-full text-left px-2.5 py-2 sm:py-1.5 rounded-xl sm:rounded-lg border border-slate-200/80 dark:border-[#262630] bg-white dark:bg-[#101014] hover:bg-slate-100 dark:hover:bg-[#22222C] hover:border-slate-300 dark:hover:border-[#343442] text-xs font-medium text-slate-800 dark:text-gray-200 truncate cursor-pointer transition-colors"
                              >
                                {g.name}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    <button
                      type="button"
                      disabled={isBulkActionLoading}
                      onClick={handleBulkRemoveFromCurrentLibrary}
                      className="px-2.5 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-500/30 text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap"
                    >
                      <UserMinus className="w-3.5 h-3.5" />
                      <span>Retirer</span>
                    </button>

                    <button
                      type="button"
                      disabled={isBulkActionLoading}
                      onClick={() => setIsBulkDeleteModalOpen(true)}
                      className="px-2.5 py-1.5 rounded-lg bg-rose-600/20 hover:bg-rose-600/30 text-rose-800 dark:text-rose-200 border border-rose-500/40 text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Supprimer</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Liste des membres */}
              {libraryMembersCount === 0 ? (
                <div className="py-10 px-4 text-center rounded-xl border border-dashed border-slate-300 dark:border-[#2A2A32] bg-[#F8FAFC] dark:bg-[#141416] space-y-2.5">
                  <Users className="w-7 h-7 text-slate-400 mx-auto" />
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    Aucun membre dans cet espace
                  </p>
                  <p className="text-xs text-slate-500 dark:text-gray-400 max-w-sm mx-auto">
                    Ajoutez des comptes existants ou partagez le code d'invitation pour constituer votre équipe.
                  </p>
                  {canManageGroups && (
                    <div className="pt-1 flex items-center justify-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => openAssignModal(currentGroup.id)}
                        className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>Ajouter des membres</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveSectionTab('share')}
                        className="px-3.5 py-2 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#252529] border border-slate-300 dark:border-[#333] text-slate-800 dark:text-gray-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <Share2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                        <span>Voir le code d'invitation</span>
                      </button>
                    </div>
                  )}
                </div>
              ) : filteredUsers.length === 0 ? (
                <div className="py-10 px-4 text-center rounded-xl border border-dashed border-slate-300 dark:border-[#2A2A32] bg-[#F8FAFC] dark:bg-[#141416] space-y-2.5">
                  <Search className="w-6 h-6 text-slate-400 mx-auto" />
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    Aucun membre ne correspond à votre recherche
                  </p>
                  <p className="text-xs text-slate-500 dark:text-gray-400">
                    Essayez un autre nom, une autre adresse e-mail ou réinitialisez les filtres actifs.
                  </p>
                  {hasActiveMemberFilters && (
                    <button
                      type="button"
                      onClick={() => {
                        setMemberSearchQuery('');
                        setMemberAccessFilter('all');
                      }}
                      className="mt-1 px-3 py-1.5 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#252529] border border-slate-300 dark:border-[#333] text-xs font-semibold text-slate-800 dark:text-gray-200 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Réinitialiser les filtres</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="border border-slate-200 dark:border-[#222228] rounded-xl overflow-hidden bg-white dark:bg-[#111114]">
                  {/* En-tête de liste */}
                  <div className="px-3.5 py-2.5 bg-[#F8FAFC] dark:bg-[#151519] border-b border-slate-200 dark:border-[#222228] flex items-center justify-between text-xs text-slate-600 dark:text-gray-400">
                    <div className="flex items-center gap-2.5">
                      {canManageGroups ? (
                        <button
                          type="button"
                          onClick={toggleSelectAll}
                          className="flex items-center gap-2 px-2 py-1 -ml-2 rounded-md bg-transparent hover:bg-slate-200/70 dark:hover:bg-[#202028] transition-colors cursor-pointer"
                        >
                          <div className={`w-4 h-4 rounded border flex items-center justify-center transition-colors ${
                            isAllSelected
                              ? 'bg-blue-600 border-blue-500 text-white'
                              : isSomeSelected
                              ? 'bg-blue-600/40 border-blue-400 text-white'
                              : 'border-slate-300 dark:border-[#444] bg-[#EDF1F5] dark:bg-[#181820]'
                          }`}>
                            {isAllSelected ? (
                              <Check className="w-3 h-3 stroke-[3]" />
                            ) : isSomeSelected ? (
                              <span className="w-2 h-0.5 bg-white rounded" />
                            ) : null}
                          </div>
                          <span className="font-semibold text-xs text-slate-700 dark:text-gray-300">
                            {isAllSelected ? 'Tout désélectionner' : 'Tout sélectionner'}
                          </span>
                        </button>
                      ) : (
                        <span className="font-semibold text-slate-700 dark:text-gray-300">Membres inscrits</span>
                      )}
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-gray-400">
                      {filteredUsers.length} / {libraryMembersCount}
                    </div>
                  </div>

                  <div className="divide-y divide-slate-200 dark:divide-[#202026]">
                    {filteredUsers.map((u, index) => {
                      const memberAccesses = resolveMemberAccesses(currentGroup, u.uid, u.role, u.accesses);
                      const isOwner = Boolean(currentGroup?.ownerId && currentGroup.ownerId === u.uid);
                      const isMemberAdmin = memberAccesses.includes('admin');
                      const isMemberMembre = memberAccesses.includes('membre');
                      const isRegieOnlyMember = memberAccesses.length === 1 && memberAccesses[0] === 'regie';
                      const isSelf = currentUser?.uid === u.uid;
                      const isAssigned = isMemberOfGroup(currentGroup?.id, currentGroup?.members, u.uid);
                      const isSelected = selectedUserUids.includes(u.uid);
                      const userKey = u.uid ? `user-${u.uid}-${index}` : (u.email ? `user-${u.email}-${index}` : `user-${index}`);

                      return (
                        <div
                          key={userKey}
                          className={`px-3.5 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-3 text-xs transition-colors ${
                            isSelected ? 'bg-blue-50/70 dark:bg-blue-950/25' : 'hover:bg-slate-50 dark:hover:bg-[#17171C]'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            {canManageGroups && (
                              <button
                                type="button"
                                onClick={() => toggleSelectUser(u.uid)}
                                className="shrink-0 cursor-pointer p-1 rounded-md hover:bg-slate-200/70 dark:hover:bg-[#22222A] transition-colors"
                                aria-label={isSelected ? 'Désélectionner' : 'Sélectionner'}
                              >
                                <div className={`w-4 h-4 rounded border flex items-center justify-center transition-colors ${
                                  isSelected
                                    ? 'bg-blue-600 border-blue-500 text-white'
                                    : 'border-slate-300 dark:border-[#444] bg-[#EDF1F5] dark:bg-[#181820] hover:border-blue-400'
                                }`}>
                                  {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                                </div>
                              </button>
                            )}

                            <UserAvatar
                              displayName={formatMemberDisplayName(u, 'Utilisateur')}
                              sizeClass="w-8 h-8 text-xs"
                              iconClass="w-3.5 h-3.5"
                              fallbackClassName={
                                isMemberAdmin
                                  ? 'bg-blue-600/20 text-blue-700 dark:text-blue-300 border border-blue-500/35'
                                  : isMemberMembre
                                  ? 'bg-emerald-600/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/35'
                                  : isRegieOnlyMember
                                  ? 'bg-cyan-600/20 text-cyan-700 dark:text-cyan-300 border border-cyan-500/35'
                                  : 'bg-[#EDF1F5] dark:bg-[#222228] text-slate-700 dark:text-gray-300 border border-slate-300 dark:border-[#333]'
                              }
                            />
                            <div className="min-w-0 flex-1">
                              <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5 min-w-0">
                                <span className="truncate">{formatMemberDisplayName(u, 'Utilisateur')}</span>
                                {(isSelf || isOwner) && (
                                  <span className="text-[11px] font-medium text-blue-600 dark:text-blue-400 shrink-0">
                                    · {[isSelf ? 'Vous' : '', isOwner ? 'Propriétaire' : ''].filter(Boolean).join(' · ')}
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-gray-400 truncate font-mono">
                                {u.email || 'Sans e-mail'}
                              </div>
                            </div>
                          </div>

                          <div className={`flex items-center justify-between sm:justify-end gap-2 shrink-0 flex-wrap ${canManageGroups ? 'pl-8 sm:pl-0' : 'pl-11 sm:pl-0'}`}>
                            {canManageGroups && currentGroup && !isOwner && (
                              isAssigned ? (
                                <button
                                  type="button"
                                  onClick={() => removeMemberFromGroup(currentGroup.id, u.uid)}
                                  className="order-2 sm:order-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-rose-700 dark:text-rose-300 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 transition-colors cursor-pointer flex items-center gap-1.5 shrink-0 whitespace-nowrap"
                                  title="Retirer de cet espace"
                                >
                                  <UserMinus className="w-3.5 h-3.5" />
                                  <span>Retirer</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => assignMembersToGroup(currentGroup.id, [u.uid])}
                                  className="order-2 sm:order-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-blue-700 dark:text-blue-300 bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/30 transition-colors cursor-pointer flex items-center gap-1.5 shrink-0 whitespace-nowrap"
                                  title="Assigner à cet espace"
                                >
                                  <UserPlus className="w-3.5 h-3.5" />
                                  <span>Assigner</span>
                                </button>
                              )
                            )}

                            {canManageGroups ? (
                              <div className="order-1 sm:order-2">
                                <AccessSelectorDropdown
                                  value={memberAccesses}
                                  isOwner={isOwner}
                                  onChange={(nextAccesses) => updateUserAccesses(u.uid, nextAccesses)}
                                  align="right"
                                />
                              </div>
                            ) : (
                              <span className="order-1 sm:order-2 text-[11px] font-medium text-slate-600 dark:text-gray-300 whitespace-nowrap">
                                {formatAccessSummary(memberAccesses)}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          ) : activeSectionTab === 'share' ? (
            <div className="divide-y divide-slate-200 dark:divide-[#222226]">
              {/* Code, lien et QR code */}
              <div className="pb-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                    <KeyRound className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    <span>Invitation par code, lien ou QR Code</span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-gray-400 max-w-xl">
                    Partagez ce code ou ce lien pour permettre aux membres de rejoindre « {currentGroup.name} ».
                  </p>
                  <div className="pt-1.5 flex items-center gap-2">
                    <span className="text-[11px] text-slate-500 dark:text-gray-400">Code actif :</span>
                    <span className="font-mono text-base font-bold tracking-widest text-blue-700 dark:text-blue-300 select-all">
                      {currentGroup.inviteCode}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap shrink-0">
                  <button
                    type="button"
                    onClick={handleCopyInviteCode}
                    className="px-3 py-2 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#252529] border border-slate-300 dark:border-[#333] text-slate-800 dark:text-gray-200 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {isCopied ? <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{isCopied ? 'Code copié' : 'Copier le code'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleCopyInviteLink}
                    className="px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                    title="Copier le lien unique de l’espace"
                  >
                    {isMemberLinkCopied ? <Check className="w-3.5 h-3.5" /> : <Link2 className="w-3.5 h-3.5" />}
                    <span>{isMemberLinkCopied ? 'Lien copié' : 'Copier le lien'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsQrModalOpen(true)}
                    className="px-3 py-2 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#252529] border border-slate-300 dark:border-[#333] text-slate-800 dark:text-gray-200 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                    title="Afficher et télécharger le QR Code de l’espace"
                  >
                    <QrCode className="w-3.5 h-3.5 text-cyan-700 dark:text-cyan-400" />
                    <span>Afficher le QR Code</span>
                  </button>
                </div>
              </div>

              {/* Accès visiteurs sans compte */}
              {(isCurrentUserOwner || isSuperAdmin) && (
                <div className="pt-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                      <Eye className={`w-4 h-4 ${currentGroup.guestEnabled ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'}`} />
                      <span>Visiteurs sans compte (lecture seule)</span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-gray-400 max-w-xl">
                      Autorise toute personne disposant du lien ou du QR Code à consulter les chants et setlists sans créer de compte.
                    </p>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={Boolean(currentGroup.guestEnabled)}
                    aria-label="Activer ou désactiver la consultation sans compte en lecture seule"
                    onClick={handleToggleGuestMode}
                    disabled={isUpdatingGuestMode}
                    className="px-3.5 py-2 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#252529] border border-slate-300 dark:border-[#333] inline-flex items-center gap-2.5 cursor-pointer disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 shrink-0 self-start sm:self-center transition-colors"
                  >
                    <span
                      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border border-transparent transition-colors duration-150 ${
                        currentGroup.guestEnabled ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-[#2E2E36]'
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform duration-150 ${
                          currentGroup.guestEnabled ? 'translate-x-4' : 'translate-x-0.5'
                        }`}
                      />
                    </span>
                    <span className={`text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap ${
                      currentGroup.guestEnabled ? 'text-emerald-700 dark:text-emerald-300' : 'text-slate-700 dark:text-gray-300'
                    }`}>
                      {isUpdatingGuestMode && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>{currentGroup.guestEnabled ? 'Activé' : 'Désactivé'}</span>
                    </span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-[#222226]">
              {/* Identité de la bibliothèque */}
              {canManageGroups && (
                <div className="pb-5">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1 flex-1 min-w-0">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <Pencil className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                        <span>Identité de l’espace</span>
                      </h3>
                      {!isEditingGroup && (
                        <div className="pt-1 space-y-0.5 text-xs">
                          <div className="font-semibold text-slate-900 dark:text-white">{currentGroup.name}</div>
                          <div className="text-slate-500 dark:text-gray-400">
                            {currentGroup.description || 'Aucune description renseignée.'}
                          </div>
                        </div>
                      )}
                    </div>

                    {!isEditingGroup && (
                      <button
                        type="button"
                        onClick={startEditGroup}
                        className="px-3 py-2 rounded-lg text-xs font-semibold bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#252529] text-slate-800 dark:text-gray-200 border border-slate-300 dark:border-[#333] flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 self-start"
                      >
                        <Pencil className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                        <span>Modifier</span>
                      </button>
                    )}
                  </div>

                  {isEditingGroup && (
                    <form onSubmit={handleSaveGroupEdit} className="mt-3 space-y-3 max-w-xl">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="text-[11px] font-semibold text-slate-600 dark:text-gray-400 block mb-1">
                            Nom de l’espace
                          </label>
                          <input
                            type="text"
                            value={editGroupName}
                            onChange={(e) => setEditGroupName(e.target.value)}
                            className="w-full bg-[#EDF1F5] dark:bg-[#16161C] border border-slate-300 dark:border-[#2E2E3A] rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                            required
                          />
                        </div>
                        <div>
                          <label className="text-[11px] font-semibold text-slate-600 dark:text-gray-400 block mb-1">
                            Description (optionnelle)
                          </label>
                          <input
                            type="text"
                            value={editGroupDesc}
                            onChange={(e) => setEditGroupDesc(e.target.value)}
                            className="w-full bg-[#EDF1F5] dark:bg-[#16161C] border border-slate-300 dark:border-[#2E2E3A] rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                          />
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="submit"
                          disabled={isSavingGroupEdit || !editGroupName.trim()}
                          className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                        >
                          {isSavingGroupEdit ? 'Enregistrement...' : 'Enregistrer'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setIsEditingGroup(false)}
                          className="px-3.5 py-2 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#252529] border border-slate-300 dark:border-[#333] text-slate-800 dark:text-gray-200 font-semibold text-xs transition-colors cursor-pointer whitespace-nowrap"
                        >
                          Annuler
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              )}

              {/* Dossier Google Drive partagé */}
              {(canManageGroups || currentGroup.googleDriveFolderId) && (
                <div className={`${canManageGroups ? 'py-5' : 'pb-2'}`}>
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1 flex-1 min-w-0">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <HardDrive className={`w-4 h-4 ${currentGroup.googleDriveFolderId ? 'text-blue-600 dark:text-blue-400' : 'text-slate-400'}`} />
                        <span>Dossier Google Drive partagé (Projection)</span>
                      </h3>
                      {!isEditingDriveFolder && (
                        <div className="pt-1 text-xs text-slate-600 dark:text-gray-400 flex items-center gap-1.5 flex-wrap">
                          {currentGroup.googleDriveFolderId ? (
                            <span className="font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                              <FolderOpen className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                              <span className="truncate max-w-md">
                                {currentGroup.googleDriveFolderName || currentGroup.googleDriveFolderId}
                              </span>
                            </span>
                          ) : (
                            <span>Aucun dossier Google Drive associé à cet espace.</span>
                          )}
                        </div>
                      )}
                    </div>

                    {canManageGroups && !isEditingDriveFolder && (
                      <button
                        type="button"
                        onClick={startEditDriveFolder}
                        className="px-3 py-2 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#252529] text-slate-800 dark:text-gray-200 border border-slate-300 dark:border-[#333] text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 self-start"
                      >
                        <Pencil className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                        <span>{currentGroup.googleDriveFolderId ? 'Modifier' : 'Configurer'}</span>
                      </button>
                    )}
                  </div>

                  {isEditingDriveFolder && canManageGroups && (
                    <form onSubmit={handleSaveDriveFolder} className="mt-3 space-y-3 max-w-2xl">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <input
                          type="text"
                          value={driveUrlInput}
                          onChange={(e) => {
                            setDriveUrlInput(e.target.value);
                            if (driveConfigError) setDriveConfigError(null);
                          }}
                          placeholder="https://drive.google.com/drive/folders/..."
                          aria-label="Lien ou identifiant du dossier Google Drive"
                          className="sm:col-span-2 bg-[#EDF1F5] dark:bg-[#16161C] border border-slate-300 dark:border-[#2E2E3A] focus:border-blue-500 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-gray-500 focus:outline-none font-mono"
                        />
                        <input
                          type="text"
                          value={driveNameInput}
                          onChange={(e) => setDriveNameInput(e.target.value)}
                          placeholder="Nom affiché (optionnel)"
                          aria-label="Nom affiché du dossier Google Drive"
                          maxLength={120}
                          className="bg-[#EDF1F5] dark:bg-[#16161C] border border-slate-300 dark:border-[#2E2E3A] focus:border-blue-500 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-gray-500 focus:outline-none"
                        />
                      </div>
                      {driveConfigError && (
                        <p className="text-[11px] text-rose-600 dark:text-rose-400 font-medium">
                          {driveConfigError}
                        </p>
                      )}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <button
                            type="submit"
                            disabled={isSavingDriveFolder}
                            className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                          >
                            {isSavingDriveFolder && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                            <span>Enregistrer</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setIsEditingDriveFolder(false);
                              setDriveConfigError(null);
                            }}
                            className="px-3.5 py-2 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#252529] border border-slate-300 dark:border-[#333] text-slate-800 dark:text-gray-200 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                          >
                            Annuler
                          </button>
                        </div>
                        {currentGroup.googleDriveFolderId && (
                          <button
                            type="button"
                            onClick={handleClearDriveFolder}
                            disabled={isSavingDriveFolder}
                            className="px-3 py-2 rounded-lg text-xs font-semibold bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-700 dark:text-rose-300 transition-colors inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Dissocier ce dossier</span>
                          </button>
                        )}
                      </div>
                    </form>
                  )}
                </div>
              )}

              {/* Zone de danger */}
              {canDeleteLibrary(currentGroup) && (
                <div className="pt-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <h3 className="text-sm font-bold text-rose-700 dark:text-rose-400">
                      Zone de danger
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-gray-400">
                      Supprime définitivement « {currentGroup.name} » et révoque son code d'invitation.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLibraryToDelete(currentGroup)}
                    className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-rose-500/10 hover:bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-500/35 flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-center"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Supprimer cet espace</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <GroupAnalyticsDashboard />

      {/* Section : Rejoindre ou créer un espace */}
      <section className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-2xl p-4 sm:p-6 mb-6">
        <div className="flex items-center gap-2.5 pb-4 mb-5 border-b border-slate-200 dark:border-[#222224]">
          <div className="w-8 h-8 rounded-lg bg-blue-600/15 border border-blue-500/30 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
            <Library className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
              Rejoindre ou créer un espace
            </h2>
            <p className="text-xs text-slate-500 dark:text-gray-400">
              Intégrez un espace existant avec son code ou démarrez un nouvel espace partagé.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-[#222226]">
          {/* Rejoindre */}
          <div className="space-y-3 lg:pr-6">
            <div>
              <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>Rejoindre un espace existant</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-gray-400 mt-0.5">
                Saisissez le code fourni par l&apos;administrateur ou scannez le QR Code.
              </p>
            </div>

            <form onSubmit={handleJoinGroup} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <input
                type="text"
                placeholder="Ex. LOUAN7"
                value={joinCodeInput}
                onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                className="flex-1 bg-[#EDF1F5] dark:bg-[#16161C] border border-slate-300 dark:border-[#2E2E3A] rounded-lg px-3 py-2 text-center font-mono font-bold text-xs tracking-widest text-blue-700 dark:text-blue-300 placeholder:text-slate-400 dark:placeholder:text-gray-500 focus:outline-none focus:border-blue-500"
                maxLength={8}
                required
              />
              <button
                type="submit"
                disabled={!joinCodeInput.trim()}
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                Rejoindre
              </button>
              <button
                type="button"
                onClick={() => setIsJoinQrScannerOpen(true)}
                className="px-3 py-2 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#252529] border border-slate-300 dark:border-[#333] text-slate-800 dark:text-gray-200 font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                title="Scanner un QR code d'invitation membre"
              >
                <QrCode className="w-3.5 h-3.5 text-cyan-700 dark:text-cyan-400" />
                <span>Scanner</span>
              </button>
            </form>

            {joinStatus === 'success' && (
              <div className="p-2.5 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-semibold border border-emerald-500/30 flex items-center justify-center gap-1.5">
                <Check className="w-3.5 h-3.5" />
                <span>Espace rejoint avec succès.</span>
              </div>
            )}
            {joinStatus === 'error' && (
              <div className="p-2.5 rounded-lg bg-rose-500/15 text-rose-700 dark:text-rose-300 text-xs font-semibold border border-rose-500/30 text-center">
                Code d&apos;invitation introuvable.
              </div>
            )}
          </div>

          {/* Créer */}
          <div className="space-y-3 pt-5 lg:pt-0 lg:pl-6">
            <div>
              <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Plus className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>Créer un nouvel espace</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-gray-400 mt-0.5">
                Vous en serez automatiquement le propriétaire et pourrez inviter vos équipes.
              </p>
            </div>

            {currentUser ? (
              <form onSubmit={handleCreateGroup} className="space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    placeholder="Nom de l'espace"
                    value={newGroupName}
                    onChange={(e) => setNewGroupName(e.target.value)}
                    className="bg-[#EDF1F5] dark:bg-[#16161C] border border-slate-300 dark:border-[#2E2E3A] rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-gray-500 focus:outline-none focus:border-blue-500"
                    required
                  />
                  <input
                    type="text"
                    placeholder="Description facultative"
                    value={newGroupDesc}
                    onChange={(e) => setNewGroupDesc(e.target.value)}
                    className="bg-[#EDF1F5] dark:bg-[#16161C] border border-slate-300 dark:border-[#2E2E3A] rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-gray-500 focus:outline-none focus:border-blue-500"
                  />
                </div>
                <button
                  type="submit"
                  disabled={!newGroupName.trim()}
                  className="w-full py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs transition-colors disabled:opacity-50 cursor-pointer"
                >
                  Créer l&apos;espace
                </button>
                {createStatus && (
                  <div className="p-2.5 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-semibold border border-emerald-500/30 flex items-center justify-center gap-1.5">
                    <Check className="w-3.5 h-3.5" />
                    <span>{createStatus}</span>
                  </div>
                )}
              </form>
            ) : (
              <div className="p-3.5 rounded-xl bg-[#F8FAFC] dark:bg-[#151518] border border-dashed border-slate-300 dark:border-[#2A2A32] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <span className="text-xs text-slate-600 dark:text-gray-400">
                  Connectez-vous pour créer votre propre espace.
                </span>
                <button
                  type="button"
                  onClick={() => setIsAuthModalOpen(true)}
                  className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                >
                  <UserIcon className="w-3.5 h-3.5" />
                  <span>Se connecter</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Nettoyage des doublons (réservé au propriétaire de la bibliothèque active ou Admin Suprême) */}
      {currentGroup && (isSuperAdmin || (currentUser?.uid && currentGroup.ownerId === currentUser.uid)) && (
        <div className="mb-8">
          <DuplicateCleanerSection
            isOpen={isDuplicatesOpen}
            onToggle={() => setIsDuplicatesOpen(prev => !prev)}
          />
        </div>
      )}

      {/* Modal de suppression de bibliothèque avec avertissement et options */}
      {libraryToDelete && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Supprimer l’espace"
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
        >
          <div className="bg-slate-50 dark:bg-[#141418] border border-slate-300 dark:border-[#2E2E38] rounded-2xl max-w-md w-full p-5 sm:p-6 shadow-2xl space-y-4 animate-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-600 dark:text-rose-400 shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Supprimer l’espace ?
                </h3>
                <p className="text-xs text-slate-700 dark:text-gray-300 mt-0.5 truncate">
                  « <strong className="text-slate-900 dark:text-white">{libraryToDelete.name}</strong> »
                </p>
              </div>
              <button
                type="button"
                onClick={() => !isDeletingLibrary && setLibraryToDelete(null)}
                className="p-1 rounded-lg text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#202028] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Avertissement */}
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-500/30 text-rose-700 dark:text-rose-200 text-xs flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              <div className="leading-relaxed">
                Cette action est <strong>irréversible</strong>. Les musiciens utilisant le code d'invitation <span className="font-mono font-bold text-rose-800 dark:text-white bg-white dark:bg-black/40 border border-rose-500/25 px-1.5 py-0.5 rounded">{libraryToDelete.inviteCode}</span> ne pourront plus y accéder.
              </div>
            </div>

            {/* Infos sur le contenu lié */}
            {(() => {
              const songCount = songs.filter(s => s.groupId === libraryToDelete.id).length;
              const setlistCount = setlists.filter(st => st.groupId === libraryToDelete.id).length;
              return (
                <div className="bg-[#F4F6F9] dark:bg-[#0D0D10] border border-slate-200 dark:border-[#222228] rounded-xl p-3 text-xs space-y-2">
                  <div className="text-[11px] font-semibold text-slate-600 dark:text-gray-400">
                    Contenu rattaché à cet espace :
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-slate-700 dark:text-gray-300">
                    <div className="p-2 rounded-lg bg-white dark:bg-[#16161C] border border-slate-200 dark:border-[#262632] flex items-center gap-2">
                      <BookOpen className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                      <span className="font-mono tabular-nums"><strong>{songCount}</strong> chant{songCount > 1 ? 's' : ''}</span>
                    </div>
                    <div className="p-2 rounded-lg bg-white dark:bg-[#16161C] border border-slate-200 dark:border-[#262632] flex items-center gap-2">
                      <Layers className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                      <span className="font-mono tabular-nums"><strong>{setlistCount}</strong> setlist{setlistCount > 1 ? 's' : ''}</span>
                    </div>
                  </div>

                  <label className="flex items-center gap-2.5 pt-1.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={deleteAssociatedData}
                      onChange={(e) => setDeleteAssociatedData(e.target.checked)}
                      className="w-4 h-4 rounded border-slate-300 dark:border-[#333] text-rose-600 focus:ring-0 focus:outline-none accent-rose-600 cursor-pointer"
                    />
                    <span className="text-[11px] text-slate-700 dark:text-gray-300">
                      Supprimer également tous les chants et setlists rattachés
                    </span>
                  </label>
                </div>
              );
            })()}

            {/* Actions */}
            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-200 dark:border-[#222228]">
              <button
                type="button"
                disabled={isDeletingLibrary}
                onClick={() => setLibraryToDelete(null)}
                className="px-3.5 py-2 rounded-lg bg-[#EDF1F5] dark:bg-[#1E1E24] hover:bg-slate-200 dark:hover:bg-[#282832] border border-slate-300 dark:border-[#333] text-slate-800 dark:text-gray-200 text-xs font-semibold transition-colors cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={isDeletingLibrary}
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold flex items-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
              >
                {isDeletingLibrary ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Suppression en cours...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Supprimer définitivement</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal du tableau comparatif des accès cumulables */}
      <RoleMatrixModal
        isOpen={isRoleMatrixOpen}
        onClose={() => setIsRoleMatrixOpen(false)}
        currentAccesses={effectiveAccesses}
        currentRole={currentUser?.role}
      />

      {/* Modal d'assignation des membres avec multiselect */}
      <AssignMembersModal
        isOpen={isAssignModalOpen}
        onClose={() => setIsAssignModalOpen(false)}
        targetGroupId={assignModalTargetGroupId}
      />

      {/* Modal de confirmation suppression de comptes en masse */}
      {isBulkDeleteModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Supprimer les comptes sélectionnés"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs animate-in fade-in duration-150"
        >
          <div className="w-full max-w-md bg-slate-50 dark:bg-[#16161C] border border-slate-300 dark:border-[#2E2E3C] rounded-2xl p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3 text-rose-600 dark:text-rose-400">
              <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">Supprimer {selectedUserUids.length} compte{selectedUserUids.length > 1 ? 's' : ''} ?</h3>
                <p className="text-xs text-slate-600 dark:text-gray-400">Action irréversible sur la base de données</p>
              </div>
            </div>

            <p className="text-xs text-slate-700 dark:text-gray-300 leading-relaxed">
              Les comptes sélectionnés seront définitivement supprimés et automatiquement retirés de tous les espaces partagés.
            </p>

            {currentUser && selectedUserUids.includes(currentUser.uid) && (
              <div className="p-2.5 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-[11px]">
                Information : votre propre compte actif restera préservé et ne sera pas supprimé.
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-300 dark:border-[#262634]">
              <button
                type="button"
                onClick={() => setIsBulkDeleteModalOpen(false)}
                className="px-3.5 py-2 rounded-lg bg-[#EDF1F5] dark:bg-[#202028] hover:bg-slate-200 dark:hover:bg-[#2A2A34] border border-slate-300 dark:border-[#333] text-slate-800 dark:text-gray-200 text-xs font-semibold transition-colors cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={isBulkActionLoading}
                onClick={handleBulkDeleteConfirm}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold text-xs transition-colors cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
              >
                {isBulkActionLoading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Suppression...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Confirmer la suppression</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {currentGroup && isQrModalOpen && currentGroup.inviteCode && (
        <GuestQrCodeModal
          isOpen
          onClose={() => setIsQrModalOpen(false)}
          code={currentGroup.inviteCode}
          libraryName={currentGroup.name}
          guestEnabled={Boolean(currentGroup.guestEnabled)}
        />
      )}

      <GuestQrScannerModal
        isOpen={isJoinQrScannerOpen}
        onClose={() => setIsJoinQrScannerOpen(false)}
        onScanCode={handleScannedJoinCode}
        mode="member"
      />

    </div>
  );
};
