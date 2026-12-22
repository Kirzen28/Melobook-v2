import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, Reorder, motion, useDragControls } from 'motion/react';
import {
  Check,
  ChevronDown,
  Clock,
  Copy,
  Edit3,
  GripVertical,
  Link2,
  ListMusic,
  MapPin,
  Mic2,
  Monitor,
  MoreHorizontal,
  Music2,
  Navigation,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Share2,
  ShieldCheck,
  SlidersHorizontal,
  Tag,
  Trash2,
  UserCheck,
  Users,
  X
} from 'lucide-react';
import {
  PlanningAvailability,
  PlanningLocation,
  PlanningMoment,
  PlanningPole,
  PlanningTeam,
  Setlist,
  Song,
  UserProfile
} from '../types';
import {
  MAX_PLANNING_EVENT_TYPES,
  MAX_PLANNING_MOMENTS,
  PLANNING_POLE_META,
  PLANNING_POLE_ORDER,
  buildDerouleSetlistEntry,
  buildGoogleMapsDirectionsUrl,
  buildTimeSelectOptions,
  formatMemberLeadOptionLabel,
  hasPlanningMomentsOrderChanged,
  normalizePlanningTimeFromEight,
  normalizePreferredPlanningPoles,
  resolvePlanningLocationAddress,
  sanitizeDerouleSetlistMoments,
  sortMembersByAvailability,
  togglePreferredPlanningPole
} from '../utils/planningUtils';
import { APPROXIMATE_SETLIST_DURATION_TITLE, computeSetlistDurationSummary } from '../utils/chordUtils';
import { formatMemberDisplayName } from '../utils/memberNameUtils';
import { MODAL_BACKDROP_MOTION, MODAL_PANEL_MOTION } from '../utils/motionPresets';
import { SuperAdminEditBadgeButton } from './SuperAdminEditBadgeButton';
import { SetlistSongsPanel } from './SetlistSongsPanel';
import { AppSelect, AppSelectGroup, AppSelectOption } from './AppSelect';

interface PlanningTimeSelectProps {
  value: string;
  onChange: (value: string) => void;
  ariaLabel?: string;
  emptyLabel?: string;
  className?: string;
}

export const PlanningTimeSelect: React.FC<PlanningTimeSelectProps> = ({
  value,
  onChange,
  ariaLabel,
  emptyLabel = '—',
  className = ''
}) => {
  const options = buildTimeSelectOptions(value);
  const selectOptions: AppSelectOption[] = [
    { value: '', label: emptyLabel },
    ...options.map(slot => ({ value: slot, label: slot }))
  ];
  return (
    <AppSelect
      value={value}
      onChange={onChange}
      options={selectOptions}
      ariaLabel={ariaLabel}
      placeholder={emptyLabel}
      menuMinWidth={140}
      labelClassName="tabular-nums"
      triggerClassName={
        className ||
        'w-full bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] hover:border-slate-400 dark:hover:border-[#444] rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white'
      }
    />
  );
};

interface PlanningDirectionsLinkProps {
  destination?: string | null;
  label?: string;
  compact?: boolean;
  className?: string;
}

export const PlanningDirectionsLink: React.FC<PlanningDirectionsLinkProps> = ({
  destination,
  label = 'Itinéraire',
  compact = false,
  className = ''
}) => {
  const url = buildGoogleMapsDirectionsUrl(destination);
  if (!url) return null;

  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      title={`Ouvrir l'itinéraire Google Maps vers : ${destination}`}
      className={`inline-flex items-center gap-1 rounded-md border border-blue-500/30 bg-blue-500/10 hover:bg-blue-500/20 text-blue-700 dark:text-blue-300 font-semibold transition-colors whitespace-nowrap shrink-0 ${
        compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-1 text-[11px]'
      } ${className}`}
    >
      <Navigation className={compact ? 'w-2.5 h-2.5' : 'w-3 h-3'} />
      <span>{label}</span>
    </a>
  );
};

const CUSTOM_LOCATION_SENTINEL = '__custom__';

interface PlanningLocationSelectorProps {
  locationName: string;
  locationAddress: string;
  locations: PlanningLocation[];
  onChange: (next: { name: string; address: string; location?: PlanningLocation }) => void;
  canManageLocations?: boolean;
  onOpenManageLocations?: () => void;
  selectClassName?: string;
  inputClassName?: string;
  compact?: boolean;
}

export const PlanningLocationSelector: React.FC<PlanningLocationSelectorProps> = ({
  locationName,
  locationAddress,
  locations,
  onChange,
  canManageLocations = false,
  onOpenManageLocations,
  selectClassName,
  inputClassName,
  compact = false
}) => {
  const matchedLocation = locations.find(
    loc => loc.name.trim().toLowerCase() === locationName.trim().toLowerCase()
  );
  const hasUnknownValue = Boolean(locationName.trim() && !matchedLocation);
  const [customActive, setCustomActive] = useState<boolean>(hasUnknownValue);

  useEffect(() => {
    if (matchedLocation) {
      setCustomActive(false);
    } else if (locationName.trim()) {
      setCustomActive(true);
    }
  }, [matchedLocation?.id, locationName]);

  const selectValue = matchedLocation
    ? matchedLocation.id
    : customActive
      ? CUSTOM_LOCATION_SENTINEL
      : '';

  const resolvedAddress = resolvePlanningLocationAddress(locationName, locationAddress, locations);

  const baseSelectCls =
    selectClassName ||
    'w-full bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 cursor-pointer';
  const baseInputCls =
    inputClassName ||
    'w-full bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500';

  const handleSelectChange = (val: string) => {
    if (!val) {
      setCustomActive(false);
      onChange({ name: '', address: '' });
      return;
    }
    if (val === CUSTOM_LOCATION_SENTINEL) {
      setCustomActive(true);
      onChange({ name: hasUnknownValue ? locationName : '', address: hasUnknownValue ? locationAddress : '' });
      return;
    }
    const found = locations.find(l => l.id === val);
    if (found) {
      setCustomActive(false);
      onChange({ name: found.name, address: found.address || '', location: found });
    }
  };

  const locationOptions: AppSelectOption[] = [
    { value: '', label: '— Choisir un lieu —' },
    ...locations.map(loc => ({ value: loc.id, label: loc.name, searchText: loc.address || '' })),
    { value: CUSTOM_LOCATION_SENTINEL, label: 'Autre lieu ponctuel…' }
  ];

  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-1.5">
        <AppSelect
          value={selectValue}
          onChange={handleSelectChange}
          options={locationOptions}
          ariaLabel="Choisir un lieu"
          className="min-w-0 flex-1"
          triggerClassName={baseSelectCls}
        />

        {resolvedAddress && <PlanningDirectionsLink destination={resolvedAddress} compact={compact} />}
      </div>

      {customActive && (
        <div className="grid grid-cols-1 gap-1.5">
          <input
            type="text"
            value={locationName}
            onChange={(e) => onChange({ name: e.target.value, address: locationAddress })}
            placeholder="Nom du lieu ponctuel"
            maxLength={200}
            className={baseInputCls}
          />
          <input
            type="text"
            value={locationAddress}
            onChange={(e) => onChange({ name: locationName, address: e.target.value })}
            placeholder="Adresse complète pour Google Maps (optionnel)"
            maxLength={300}
            className={baseInputCls}
          />
        </div>
      )}

      {!customActive && matchedLocation?.address && (
        <div className="text-[11px] text-slate-500 dark:text-gray-400 truncate">
          {matchedLocation.address}
        </div>
      )}

      {canManageLocations && onOpenManageLocations && (
        <div className="flex items-center justify-end">
          <button
            type="button"
            onClick={onOpenManageLocations}
            className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
          >
            {locations.length === 0 ? '+ Ajouter un lieu par défaut' : 'Gérer les lieux'}
          </button>
        </div>
      )}
    </div>
  );
};

type LocationMutationPayload = {
  name: string;
  address?: string;
  notes?: string;
  defaultCallTime?: string;
  defaultServiceTime?: string;
  defaultRehearsalLocation?: string;
  defaultRehearsalLocationAddress?: string;
  defaultRehearsalTime?: string;
};

interface PlanningLocationsModalProps {
  isOpen: boolean;
  onClose: () => void;
  locations: PlanningLocation[];
  canManageLocations: boolean;
  onCreateLocation: (data: LocationMutationPayload) => Promise<string>;
  onUpdateLocation: (id: string, data: Partial<LocationMutationPayload>) => Promise<void>;
  onDeleteLocation: (id: string) => Promise<void>;
}

const MODAL_TIME_SELECT_CLS =
  'w-full bg-white dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white tabular-nums focus:outline-none focus:border-blue-500 cursor-pointer';
const MODAL_SELECT_CLS =
  'w-full bg-white dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 cursor-pointer';
const MODAL_INPUT_CLS =
  'w-full bg-white dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500';

export const PlanningLocationsModal: React.FC<PlanningLocationsModalProps> = ({
  isOpen,
  onClose,
  locations,
  canManageLocations,
  onCreateLocation,
  onUpdateLocation,
  onDeleteLocation
}) => {
  const [newName, setNewName] = useState('');
  const [newAddress, setNewAddress] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [newCallTime, setNewCallTime] = useState('');
  const [newServiceTime, setNewServiceTime] = useState('');
  const [newRehLocation, setNewRehLocation] = useState('');
  const [newRehLocationAddress, setNewRehLocationAddress] = useState('');
  const [newRehTime, setNewRehTime] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editCallTime, setEditCallTime] = useState('');
  const [editServiceTime, setEditServiceTime] = useState('');
  const [editRehLocation, setEditRehLocation] = useState('');
  const [editRehLocationAddress, setEditRehLocationAddress] = useState('');
  const [editRehTime, setEditRehTime] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setEditingId(null);
      setConfirmDeleteId(null);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageLocations || !newName.trim() || isSubmitting) return;
    setIsSubmitting(true);
    try {
      await onCreateLocation({
        name: newName.trim(),
        address: newAddress.trim() || undefined,
        notes: newNotes.trim() || undefined,
        defaultCallTime: newCallTime.trim() || undefined,
        defaultServiceTime: newServiceTime.trim() || undefined,
        defaultRehearsalLocation: newRehLocation.trim() || undefined,
        defaultRehearsalLocationAddress: newRehLocationAddress.trim() || undefined,
        defaultRehearsalTime: newRehTime.trim() || undefined
      });
      setNewName('');
      setNewAddress('');
      setNewNotes('');
      setNewCallTime('');
      setNewServiceTime('');
      setNewRehLocation('');
      setNewRehLocationAddress('');
      setNewRehTime('');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent, id: string) => {
    e.preventDefault();
    if (!canManageLocations || !editName.trim()) return;
    await onUpdateLocation(id, {
      name: editName.trim(),
      address: editAddress.trim(),
      notes: editNotes.trim(),
      defaultCallTime: editCallTime.trim(),
      defaultServiceTime: editServiceTime.trim(),
      defaultRehearsalLocation: editRehLocation.trim(),
      defaultRehearsalLocationAddress: editRehLocationAddress.trim(),
      defaultRehearsalTime: editRehTime.trim()
    });
    setEditingId(null);
  };

  const editingLocation =
    editingId && canManageLocations
      ? locations.find((loc) => loc.id === editingId) ?? null
      : null;

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          {...MODAL_BACKDROP_MOTION}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={onClose}
        >
          <motion.div
            {...MODAL_PANEL_MOTION}
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl w-full max-w-2xl max-h-[88vh] flex flex-col shadow-2xl overflow-hidden"
          >
            <div className="p-4 border-b border-slate-200 dark:border-[#222224] flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>Bibliothèque des lieux ({locations.length})</span>
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-gray-400 mt-0.5">
                  Lieux, horaires Louange et répétitions par défaut · Géré par les Admins et Responsables planning
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fermer"
                className="p-1 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {editingLocation ? (
                <form
                  onSubmit={(e) => handleSaveEdit(e, editingLocation.id)}
                  className="bg-[#F8FAFC] dark:bg-[#16161A] border border-slate-200 dark:border-[#242429] rounded-xl p-3.5 space-y-3"
                >
                  <div className="text-xs font-semibold text-slate-900 dark:text-white">
                    Modifier le lieu
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-gray-400 mb-1">
                        Nom du lieu *
                      </label>
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        placeholder="Nom du lieu *"
                        maxLength={120}
                        required
                        className={MODAL_INPUT_CLS}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-gray-400 mb-1">
                        Adresse (Google Maps)
                      </label>
                      <input
                        type="text"
                        value={editAddress}
                        onChange={(e) => setEditAddress(e.target.value)}
                        placeholder="Adresse complète (Google Maps)"
                        maxLength={300}
                        className={MODAL_INPUT_CLS}
                      />
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-200/80 dark:border-[#242429] grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-gray-400 mb-1">
                        Balance par défaut
                      </label>
                      <PlanningTimeSelect
                        value={editCallTime}
                        onChange={setEditCallTime}
                        ariaLabel="Horaire de balance par défaut"
                        className={MODAL_TIME_SELECT_CLS}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-gray-400 mb-1">
                        Service par défaut
                      </label>
                      <PlanningTimeSelect
                        value={editServiceTime}
                        onChange={setEditServiceTime}
                        ariaLabel="Horaire de service par défaut"
                        className={MODAL_TIME_SELECT_CLS}
                      />
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-200/80 dark:border-[#242429] grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-gray-400 mb-1">
                        Lieu de répétition par défaut
                      </label>
                      <PlanningLocationSelector
                        locationName={editRehLocation}
                        locationAddress={editRehLocationAddress}
                        locations={locations}
                        onChange={(next) => {
                          setEditRehLocation(next.name);
                          setEditRehLocationAddress(next.address);
                        }}
                        selectClassName={MODAL_SELECT_CLS}
                        inputClassName={MODAL_INPUT_CLS}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-gray-400 mb-1">
                        Horaire répétition
                      </label>
                      <PlanningTimeSelect
                        value={editRehTime}
                        onChange={setEditRehTime}
                        ariaLabel="Horaire de répétition par défaut"
                        className={MODAL_TIME_SELECT_CLS}
                      />
                    </div>
                  </div>

                  <input
                    type="text"
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    placeholder="Note d'accès (optionnel)"
                    maxLength={300}
                    className={MODAL_INPUT_CLS}
                  />
                  <div className="flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="px-2.5 py-1 rounded text-xs text-slate-600 dark:text-gray-400 cursor-pointer"
                    >
                      Annuler
                    </button>
                    <button
                      type="submit"
                      disabled={!editName.trim()}
                      className="px-3 py-1 rounded text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-50 cursor-pointer"
                    >
                      Enregistrer
                    </button>
                  </div>
                </form>
              ) : (
                <>
              {canManageLocations && (
                <form
                  onSubmit={handleCreate}
                  className="bg-[#F8FAFC] dark:bg-[#16161A] border border-slate-200 dark:border-[#242429] rounded-xl p-3.5 space-y-3"
                >
                  <div className="text-xs font-semibold text-slate-900 dark:text-white">
                    Ajouter un lieu par défaut
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-gray-400 mb-1">
                        Nom du lieu *
                      </label>
                      <input
                        type="text"
                        value={newName}
                        onChange={(e) => setNewName(e.target.value)}
                        placeholder="ex: Grande salle, Salle annexe..."
                        maxLength={120}
                        required
                        className={MODAL_INPUT_CLS}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-gray-400 mb-1">
                        Adresse (Google Maps)
                      </label>
                      <input
                        type="text"
                        value={newAddress}
                        onChange={(e) => setNewAddress(e.target.value)}
                        placeholder="ex: 12 rue de la Paix, 75002 Paris"
                        maxLength={300}
                        className={MODAL_INPUT_CLS}
                      />
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-200/80 dark:border-[#242429] grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-gray-400 mb-1">
                        Balance par défaut
                      </label>
                      <PlanningTimeSelect
                        value={newCallTime}
                        onChange={setNewCallTime}
                        ariaLabel="Horaire de balance par défaut"
                        className={MODAL_TIME_SELECT_CLS}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-gray-400 mb-1">
                        Service par défaut
                      </label>
                      <PlanningTimeSelect
                        value={newServiceTime}
                        onChange={setNewServiceTime}
                        ariaLabel="Horaire de service par défaut"
                        className={MODAL_TIME_SELECT_CLS}
                      />
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-200/80 dark:border-[#242429] grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-gray-400 mb-1">
                        Lieu de répétition par défaut
                      </label>
                      <PlanningLocationSelector
                        locationName={newRehLocation}
                        locationAddress={newRehLocationAddress}
                        locations={locations}
                        onChange={(next) => {
                          setNewRehLocation(next.name);
                          setNewRehLocationAddress(next.address);
                        }}
                        selectClassName={MODAL_SELECT_CLS}
                        inputClassName={MODAL_INPUT_CLS}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-gray-400 mb-1">
                        Horaire répétition
                      </label>
                      <PlanningTimeSelect
                        value={newRehTime}
                        onChange={setNewRehTime}
                        ariaLabel="Horaire de répétition par défaut"
                        className={MODAL_TIME_SELECT_CLS}
                      />
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                    <input
                      type="text"
                      value={newNotes}
                      onChange={(e) => setNewNotes(e.target.value)}
                      placeholder="Indication d'accès (optionnel, ex: code portail, parking)"
                      maxLength={300}
                      className={`flex-1 ${MODAL_INPUT_CLS}`}
                    />
                    <button
                      type="submit"
                      disabled={!newName.trim() || isSubmitting}
                      className="px-3.5 py-1.5 rounded-md text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-50 inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Ajouter</span>
                    </button>
                  </div>
                </form>
              )}

              {locations.length === 0 ? (
                <div className="border border-dashed border-slate-200 dark:border-[#242429] rounded-xl p-6 text-center space-y-1">
                  <div className="text-xs font-semibold text-slate-700 dark:text-gray-200">
                    Aucun lieu enregistré
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-gray-400">
                    Ajoutez vos salles, adresses et horaires habituels pour pré-remplir automatiquement le Planning.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-[#222226] border border-slate-200 dark:border-[#242429] rounded-xl overflow-hidden bg-white dark:bg-[#141417]">
                  {locations.map(loc => {

                    const louangeScheduleParts = [
                      loc.defaultCallTime ? `Balance ${loc.defaultCallTime}` : null,
                      loc.defaultServiceTime ? `Service ${loc.defaultServiceTime}` : null
                    ].filter(Boolean);
                    const rehearsalScheduleParts = [
                      loc.defaultRehearsalLocation || null,
                      loc.defaultRehearsalTime || null
                    ].filter(Boolean);

                    return (
                      <div
                        key={loc.id}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                            {loc.name}
                          </div>
                          {loc.address ? (
                            <div className="text-[11px] text-slate-600 dark:text-gray-300 truncate">
                              {loc.address}
                            </div>
                          ) : (
                            <div className="text-[11px] text-slate-400 dark:text-gray-500">
                              Aucune adresse renseignée
                            </div>
                          )}
                          {(louangeScheduleParts.length > 0 || rehearsalScheduleParts.length > 0) && (
                            <div className="text-[11px] text-slate-600 dark:text-gray-400 tabular-nums truncate">
                              {[
                                louangeScheduleParts.length > 0 ? louangeScheduleParts.join(' · ') : null,
                                rehearsalScheduleParts.length > 0
                                  ? `Répétition : ${rehearsalScheduleParts.join(' · ')}`
                                  : null
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </div>
                          )}
                          {loc.notes && (
                            <div className="text-[11px] text-slate-500 dark:text-gray-400 truncate">
                              {loc.notes}
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {loc.address && <PlanningDirectionsLink destination={loc.address} />}
                          {canManageLocations && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingId(loc.id);
                                  setEditName(loc.name);
                                  setEditAddress(loc.address || '');
                                  setEditNotes(loc.notes || '');
                                  setEditCallTime(normalizePlanningTimeFromEight(loc.defaultCallTime));
                                  setEditServiceTime(normalizePlanningTimeFromEight(loc.defaultServiceTime));
                                  setEditRehLocation(loc.defaultRehearsalLocation || '');
                                  setEditRehLocationAddress(loc.defaultRehearsalLocationAddress || '');
                                  setEditRehTime(normalizePlanningTimeFromEight(loc.defaultRehearsalTime));
                                  setConfirmDeleteId(null);
                                }}
                                title="Modifier ce lieu"
                                className="p-1.5 rounded-md text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1F1F26] cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (confirmDeleteId === loc.id) {
                                    void onDeleteLocation(loc.id);
                                    setConfirmDeleteId(null);
                                  } else {
                                    setConfirmDeleteId(loc.id);
                                  }
                                }}
                                title={
                                  confirmDeleteId === loc.id
                                    ? 'Confirmer la suppression'
                                    : 'Supprimer ce lieu'
                                }
                                className={`p-1.5 rounded-md cursor-pointer transition-colors ${
                                  confirmDeleteId === loc.id
                                    ? 'bg-rose-600 text-white'
                                    : 'text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-[#1F1F26]'
                                }`}
                              >
                                {confirmDeleteId === loc.id ? (
                                  <Check className="w-3.5 h-3.5" />
                                ) : (
                                  <Trash2 className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
                </>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

interface PlanningLeadMemberSelectProps {
  valueUid?: string | null;
  valueName?: string | null;
  users: UserProfile[];
  availabilitiesForDate: PlanningAvailability[];
  emptyLabel: string;
  allowEmpty?: boolean;
  ariaLabel?: string;
  disabled?: boolean;
  onChange: (next: { uid: string | null; name: string | null }) => void;
  className?: string;
}

export const PlanningLeadMemberSelect: React.FC<PlanningLeadMemberSelectProps> = ({
  valueUid,
  valueName,
  users,
  availabilitiesForDate,
  emptyLabel,
  allowEmpty = true,
  ariaLabel,
  disabled = false,
  onChange,
  className = ''
}) => {
  const sortedMembers = useMemo(
    () => sortMembersByAvailability(users, availabilitiesForDate),
    [users, availabilitiesForDate]
  );

  const availableMembers = useMemo(
    () => sortedMembers.filter(m => m.availability?.status === 'available'),
    [sortedMembers]
  );
  const otherMembers = useMemo(
    () => sortedMembers.filter(m => !m.availability || m.availability.status === 'maybe'),
    [sortedMembers]
  );
  const unavailableMembers = useMemo(
    () => sortedMembers.filter(m => m.availability?.status === 'unavailable'),
    [sortedMembers]
  );

  const trimmedName = (valueName || '').trim();
  const matchedUser = useMemo(() => {
    if (valueUid) {
      const byUid = users.find(u => u.uid === valueUid);
      if (byUid) return byUid;
    }
    if (trimmedName) {
      const lower = trimmedName.toLowerCase();
      return users.find(
        u => formatMemberDisplayName(u.displayName || u.email, 'Membre').toLowerCase() === lower
      );
    }
    return undefined;
  }, [users, valueUid, trimmedName]);

  const selectValue = matchedUser
    ? matchedUser.uid
    : trimmedName
      ? `__custom__:${trimmedName}`
      : '';

  const topOptions: AppSelectOption[] = [
    ...((allowEmpty || !selectValue) ? [{ value: '', label: emptyLabel }] : []),
    ...(!matchedUser && trimmedName
      ? [{ value: `__custom__:${trimmedName}`, label: trimmedName }]
      : [])
  ];

  const memberGroups: AppSelectGroup[] = [
    ...(availableMembers.length > 0
      ? [{
          label: 'Disponibles',
          options: availableMembers.map(({ user, availability }) => ({
            value: user.uid,
            label: formatMemberLeadOptionLabel(user, availability),
            selectedLabel: formatMemberDisplayName(user.displayName || user.email, 'Membre')
          }))
        }]
      : []),
    ...(otherMembers.length > 0
      ? [{
          label: 'Autres membres',
          options: otherMembers.map(({ user, availability }) => ({
            value: user.uid,
            label: formatMemberLeadOptionLabel(user, availability),
            selectedLabel: formatMemberDisplayName(user.displayName || user.email, 'Membre')
          }))
        }]
      : []),
    ...(unavailableMembers.length > 0
      ? [{
          label: 'Absents',
          options: unavailableMembers.map(({ user, availability }) => ({
            value: user.uid,
            label: formatMemberLeadOptionLabel(user, availability),
            selectedLabel: formatMemberDisplayName(user.displayName || user.email, 'Membre')
          }))
        }]
      : [])
  ];

  return (
    <AppSelect
      value={selectValue}
      disabled={disabled}
      ariaLabel={ariaLabel}
      placeholder={emptyLabel}
      options={topOptions}
      groups={memberGroups}
      menuMinWidth={240}
      onChange={(nextVal) => {
        if (!nextVal) {
          onChange({ uid: null, name: null });
          return;
        }
        if (nextVal.startsWith('__custom__:')) return;
        const user = users.find(u => u.uid === nextVal);
        if (!user) return;
        onChange({
          uid: user.uid,
          name: formatMemberDisplayName(user.displayName || user.email, 'Membre')
        });
      }}
      triggerClassName={
        className ||
        'w-full bg-white dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] hover:border-slate-400 dark:hover:border-[#444] rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white'
      }
    />
  );
};

interface PlanningEventTypeSelectorProps {
  value: string;
  eventTypes: string[];
  onChange: (value: string) => void;
  onQuickCreateType?: (newType: string) => void | Promise<void>;
  isSuperAdmin?: boolean;
  onOpenManageTypes?: () => void;
  selectClassName?: string;
  inputClassName?: string;
  ariaLabel?: string;
  allowEmpty?: boolean;
  allowCustom?: boolean;
}

export const PlanningEventTypeSelector: React.FC<PlanningEventTypeSelectorProps> = ({
  value,
  eventTypes,
  onChange,
  onQuickCreateType,
  isSuperAdmin = false,
  onOpenManageTypes,
  selectClassName,
  ariaLabel = "Type d'événement",
  allowEmpty = false,
  allowCustom = true
}) => {
  const trimmed = value.trim();
  const matchedEvent = eventTypes.find(t => t.toLowerCase() === trimmed.toLowerCase());
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) {
      setSearchQuery('');
      return;
    }
    const handleOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [isOpen]);

  const allOptions = useMemo(() => {
    if (trimmed && !matchedEvent) {
      return [trimmed, ...eventTypes];
    }
    return eventTypes;
  }, [eventTypes, matchedEvent, trimmed]);

  const searchTrimmed = searchQuery.trim().slice(0, 80);
  const filteredOptions = useMemo(() => {
    if (!searchTrimmed) return allOptions;
    const q = searchTrimmed.toLowerCase();
    return allOptions.filter(opt => opt.toLowerCase().includes(q));
  }, [allOptions, searchTrimmed]);

  const exactMatch = useMemo(
    () => allOptions.find(opt => opt.toLowerCase() === searchTrimmed.toLowerCase()) || null,
    [allOptions, searchTrimmed]
  );

  const canQuickCreate = Boolean(
    searchTrimmed &&
      !exactMatch &&
      ((isSuperAdmin && onQuickCreateType) || allowCustom)
  );

  const handleQuickCreate = () => {
    if (!searchTrimmed) return;
    if (exactMatch) {
      onChange(exactMatch);
      setSearchQuery('');
      setIsOpen(false);
      return;
    }
    if (isSuperAdmin && onQuickCreateType) {
      void onQuickCreateType(searchTrimmed);
    } else if (!allowCustom) {
      return;
    }
    onChange(searchTrimmed);
    setSearchQuery('');
    setIsOpen(false);
  };

  const displayLabel = matchedEvent || trimmed || '— Choisir un événement —';

  return (
    <div ref={dropdownRef} className="relative w-full">
      <button
        type="button"
        onClick={() => setIsOpen(v => !v)}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={ariaLabel}
        className={
          selectClassName
            ? `${selectClassName} flex items-center justify-between gap-2 text-left`
            : `w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs font-medium text-left transition-colors cursor-pointer ${
                isOpen
                  ? 'bg-[#EDF1F5] dark:bg-[#1C1C1E] border-blue-500 text-slate-900 dark:text-white'
                  : 'bg-[#EDF1F5] dark:bg-[#1C1C1E] border-slate-300 dark:border-[#333] hover:border-slate-400 dark:hover:border-[#444] text-slate-900 dark:text-white'
              }`
        }
      >
        <span className="flex items-center gap-2 min-w-0">
          <Tag className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
          <span className={`truncate ${!matchedEvent && !trimmed ? 'text-slate-400 dark:text-gray-500' : ''}`}>
            {displayLabel}
          </span>
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 text-slate-400 transition-transform duration-150 ${
            isOpen ? 'rotate-180 text-blue-600 dark:text-blue-400' : ''
          }`}
        />
      </button>

      {isOpen && (
        <div
          role="listbox"
          aria-label={ariaLabel}
          className="absolute left-0 mt-1.5 w-full min-w-[260px] bg-slate-50 dark:bg-[#141416] border border-slate-300 dark:border-[#2A2A2D] rounded-lg shadow-2xl p-2.5 z-50 text-xs animate-in fade-in zoom-in-95 duration-100"
        >
          {/* Header with Title & Active Value */}
          <div className="flex items-center justify-between gap-2 mb-2 px-0.5">
            <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white text-xs">
              <Tag className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
              <span>{ariaLabel}</span>
            </div>
            {trimmed ? (
              <span className="text-[11px] text-blue-600 dark:text-blue-400 font-semibold truncate max-w-[140px]">
                {matchedEvent || trimmed}
              </span>
            ) : (
              <span className="text-[11px] text-gray-500">Aucun</span>
            )}
          </div>

          {/* Search & Quick Creation Field */}
          <div className="flex items-center gap-1.5 mb-2">
            <input
              type="text"
              placeholder="Rechercher ou créer un type..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  if (canQuickCreate || exactMatch) {
                    handleQuickCreate();
                  } else if (filteredOptions.length === 1) {
                    onChange(filteredOptions[0]);
                    setIsOpen(false);
                  }
                }
              }}
              maxLength={80}
              autoFocus
              className="flex-1 bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded px-2.5 py-1.5 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-500 focus:outline-none focus:border-blue-500"
            />
            {canQuickCreate && (
              <button
                type="button"
                onClick={handleQuickCreate}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer"
                title={
                  isSuperAdmin && onQuickCreateType
                    ? 'Créer et ajouter ce type à la liste globale'
                    : 'Utiliser ce type pour cet événement'
                }
              >
                <Plus className="w-3 h-3" />
                <span>Créer</span>
              </button>
            )}
          </div>

          {/* Single-Select List */}
          <div className="max-h-52 overflow-y-auto space-y-1 pr-1">
            {filteredOptions.length === 0 ? (
              <div className="py-3 text-center text-gray-500 text-xs">
                {canQuickCreate ? (
                  <div>
                    <span>Aucun type correspondant.</span>
                    <button
                      type="button"
                      onClick={handleQuickCreate}
                      className="block mx-auto mt-1 text-blue-600 dark:text-blue-400 font-semibold hover:underline cursor-pointer"
                    >
                      + Créer &quot;{searchTrimmed}&quot;
                    </button>
                  </div>
                ) : (
                  'Aucun type disponible'
                )}
              </div>
            ) : (
              filteredOptions.map((typeLabel) => {
                const isSelected = Boolean(trimmed && trimmed.toLowerCase() === typeLabel.toLowerCase());
                const isCustomTemporary =
                  trimmed.toLowerCase() === typeLabel.toLowerCase() && !matchedEvent;
                return (
                  <button
                    key={typeLabel}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      onChange(typeLabel);
                      setSearchQuery('');
                      setIsOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded cursor-pointer transition-colors text-left ${
                      isSelected
                        ? 'bg-blue-600/15 text-blue-700 dark:text-blue-300 font-medium'
                        : 'hover:bg-slate-200/70 dark:hover:bg-[#1C1C1E] text-slate-700 dark:text-gray-300'
                    }`}
                  >
                    <span className="flex items-center gap-2 truncate pr-2">
                      <span className="truncate">{typeLabel}</span>
                      {isCustomTemporary && (
                        <span className="text-[10px] text-slate-500 dark:text-gray-400 bg-[#F4F6F9] dark:bg-[#0A0A0B] px-1.5 py-0.2 rounded border border-slate-200 dark:border-[#222224]">
                          Perso
                        </span>
                      )}
                    </span>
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
              })
            )}
          </div>

          {/* Footer Bar */}
          <div className="flex items-center justify-between gap-2 pt-2 mt-2 border-t border-slate-200 dark:border-[#222224]">
            <div className="flex items-center gap-2 min-w-0">
              {allowEmpty && trimmed && (
                <button
                  type="button"
                  onClick={() => {
                    onChange('');
                    setSearchQuery('');
                    setIsOpen(false);
                  }}
                  className="text-[11px] text-slate-600 dark:text-gray-400 hover:text-rose-800 dark:hover:text-rose-400 transition-colors cursor-pointer"
                >
                  Effacer
                </button>
              )}
              {isSuperAdmin && onOpenManageTypes && (
                <SuperAdminEditBadgeButton
                  isSuperAdmin={isSuperAdmin}
                  onClick={() => {
                    setIsOpen(false);
                    onOpenManageTypes();
                  }}
                  label="Admin Suprême · Gérer"
                  title="Créer, éditer ou supprimer les types d'événements"
                />
              )}
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="px-3 py-1 rounded bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#2A2A2D] text-slate-700 dark:text-gray-300 text-[11px] font-medium border border-slate-300 dark:border-[#333] transition-colors cursor-pointer shrink-0"
            >
              Fermer
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

interface PlanningEventTypesModalProps {
  isOpen: boolean;
  onClose: () => void;
  eventTypes: string[];
  isSuperAdmin: boolean;
  onSaveEventTypes: (nextTypes: string[]) => Promise<void>;
  onResetEventTypes: () => Promise<void>;
}

export const PlanningEventTypesModal: React.FC<PlanningEventTypesModalProps> = ({
  isOpen,
  onClose,
  eventTypes,
  isSuperAdmin,
  onSaveEventTypes,
  onResetEventTypes
}) => {
  const [newLabel, setNewLabel] = useState('');
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editingValue, setEditingValue] = useState('');
  const [confirmDeleteIndex, setConfirmDeleteIndex] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setNewLabel('');
      setEditingIndex(null);
      setEditingValue('');
      setConfirmDeleteIndex(null);
      setError(null);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const handleAddEventType = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin || isSaving) return;
    const trimmed = newLabel.trim().slice(0, 80);
    if (!trimmed) return;
    if (eventTypes.length >= MAX_PLANNING_EVENT_TYPES) {
      setError(`Maximum ${MAX_PLANNING_EVENT_TYPES} types d’événements.`);
      return;
    }
    if (eventTypes.some(t => t.toLowerCase() === trimmed.toLowerCase())) {
      setError(`« ${trimmed} » existe déjà.`);
      return;
    }
    setError(null);
    setIsSaving(true);
    try {
      await onSaveEventTypes([...eventTypes, trimmed]);
      setNewLabel('');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveEventRename = async (idx: number) => {
    if (!isSuperAdmin || isSaving) return;
    const trimmed = editingValue.trim().slice(0, 80);
    if (!trimmed) return;
    if (eventTypes.some((t, i) => i !== idx && t.toLowerCase() === trimmed.toLowerCase())) {
      setError(`« ${trimmed} » existe déjà.`);
      return;
    }
    setError(null);
    setIsSaving(true);
    try {
      await onSaveEventTypes(eventTypes.map((t, i) => (i === idx ? trimmed : t)));
      setEditingIndex(null);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteEventType = async (idx: number) => {
    if (!isSuperAdmin || isSaving) return;
    if (eventTypes.length <= 1) {
      setError('Au moins un type d’événement doit être conservé.');
      return;
    }
    setError(null);
    setIsSaving(true);
    try {
      await onSaveEventTypes(eventTypes.filter((_, i) => i !== idx));
      setConfirmDeleteIndex(null);
    } finally {
      setIsSaving(false);
    }
  };

  const handleReset = async () => {
    if (!isSuperAdmin || isSaving) return;
    setError(null);
    setIsSaving(true);
    try {
      await onResetEventTypes();
      setEditingIndex(null);
      setConfirmDeleteIndex(null);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && isSuperAdmin && (
        <motion.div
          {...MODAL_BACKDROP_MOTION}
          className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={onClose}
        >
          <motion.div
            {...MODAL_PANEL_MOTION}
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl w-full max-w-md max-h-[85vh] flex flex-col shadow-2xl overflow-hidden"
          >
            <div className="p-4 border-b border-slate-200 dark:border-[#222224] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-amber-500 shrink-0" />
                  <span>Types d’événements ({eventTypes.length})</span>
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-gray-400 mt-0.5">
                  Liste globale gérée par l’Admin Suprême
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fermer"
                className="p-1 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {error && (
                <div className="px-3 py-2 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2">
                  <span>{error}</span>
                  <button type="button" onClick={() => setError(null)} className="cursor-pointer">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <form onSubmit={handleAddEventType} className="flex items-center gap-2">
                <input
                  type="text"
                  value={newLabel}
                  onChange={(e) => setNewLabel(e.target.value)}
                  placeholder="Nouveau type (ex: Soirée de prière...)"
                  maxLength={80}
                  className={`flex-1 ${MODAL_INPUT_CLS}`}
                />
                <button
                  type="submit"
                  disabled={!newLabel.trim() || isSaving}
                  className="px-3 py-1.5 rounded-md text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-50 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Ajouter</span>
                </button>
              </form>

              <div className="divide-y divide-slate-200 dark:divide-[#222226] border border-slate-200 dark:border-[#242429] rounded-xl overflow-hidden bg-white dark:bg-[#141417]">
                {eventTypes.map((typeLabel, idx) => {
                  const isEditing = editingIndex === idx;
                  return (
                    <div key={`${idx}_${typeLabel}`} className="px-3 py-2 flex items-center justify-between gap-2">
                      {isEditing ? (
                        <div className="flex items-center gap-1.5 flex-1 min-w-0">
                          <input
                            type="text"
                            autoFocus
                            maxLength={80}
                            value={editingValue}
                            onChange={(e) => setEditingValue(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Escape') {
                                setEditingIndex(null);
                                return;
                              }
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                void handleSaveEventRename(idx);
                              }
                            }}
                            className={`flex-1 ${MODAL_INPUT_CLS}`}
                          />
                          <button
                            type="button"
                            disabled={isSaving || !editingValue.trim()}
                            onClick={() => void handleSaveEventRename(idx)}
                            className="p-1.5 rounded-md bg-blue-600 text-white cursor-pointer disabled:opacity-50"
                            aria-label="Valider"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingIndex(null)}
                            className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                            aria-label="Annuler"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <>
                          <span className="text-xs font-medium text-slate-900 dark:text-white truncate">
                            {typeLabel}
                          </span>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingIndex(idx);
                                setEditingValue(typeLabel);
                                setConfirmDeleteIndex(null);
                              }}
                              title="Renommer"
                              className="p-1.5 rounded-md text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1F1F26] cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={eventTypes.length <= 1 || isSaving}
                              onClick={() => {
                                if (confirmDeleteIndex === idx) {
                                  void handleDeleteEventType(idx);
                                } else {
                                  setConfirmDeleteIndex(idx);
                                }
                              }}
                              title={
                                eventTypes.length <= 1
                                  ? 'Au moins un type requis'
                                  : confirmDeleteIndex === idx
                                    ? 'Confirmer la suppression'
                                    : 'Supprimer'
                              }
                              className={`p-1.5 rounded-md cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                                confirmDeleteIndex === idx
                                  ? 'bg-rose-600 text-white'
                                  : 'text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-[#1F1F26]'
                              }`}
                            >
                              {confirmDeleteIndex === idx ? (
                                <Check className="w-3.5 h-3.5" />
                              ) : (
                                <Trash2 className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="px-4 py-3 border-t border-slate-200 dark:border-[#222224] flex items-center justify-between gap-2 bg-[#F8FAFC] dark:bg-[#141417]">
              <button
                type="button"
                disabled={isSaving}
                onClick={() => void handleReset()}
                className="text-xs font-medium text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Valeurs par défaut</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1.5 rounded-md text-xs font-semibold bg-slate-200 dark:bg-[#242429] text-slate-800 dark:text-gray-200 hover:bg-slate-300 dark:hover:bg-[#2E2E36] cursor-pointer"
              >
                Fermer
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

interface PlanningDerouleSetlistsEditorProps {
  entries: PlanningMoment[];
  canEdit: boolean;
  canEditSetlists?: boolean;
  canAccessStage?: boolean;
  readOnly?: boolean;
  compact?: boolean;
  resetKey?: string | null;
  focusedSetlistId?: string | null;
  onClearFocusedSetlist?: () => void;
  setlists: Setlist[];
  songsById?: Map<string, Song>;
  onChange: (nextEntries: PlanningMoment[]) => void;
  onCreateSetlist?: () => void;
  onLinkSetlist?: () => void;
  onLaunchLive?: (setlist: Setlist, startIndex?: number) => void;
  onOpenAddSongs?: (setlist: Setlist) => void;
  onOpenShareSetlist?: (setlist: Setlist) => void;
  onEditSetlist?: (setlist: Setlist) => void;
  onDuplicateSetlist?: (setlist: Setlist) => void | Promise<void>;
  onDeleteSetlist?: (setlist: Setlist) => void | Promise<void>;
}

export const PlanningDerouleSetlistsEditor: React.FC<PlanningDerouleSetlistsEditorProps> = ({
  entries,
  canEdit,
  canEditSetlists = false,
  canAccessStage = false,
  readOnly = false,
  compact = false,
  resetKey = null,
  focusedSetlistId = null,
  onClearFocusedSetlist,
  setlists,
  songsById,
  onChange,
  onCreateSetlist,
  onLinkSetlist,
  onLaunchLive,
  onOpenAddSongs,
  onOpenShareSetlist,
  onEditSetlist,
  onDuplicateSetlist,
  onDeleteSetlist
}) => {
  const orderedEntries = useMemo(() => sanitizeDerouleSetlistMoments(entries), [entries]);
  const [localEntries, setLocalEntries] = useState<PlanningMoment[]>(orderedEntries);
  const latestEntriesRef = useRef<PlanningMoment[]>(orderedEntries);
  const isDraggingRef = useRef(false);
  const [draggingId, setDraggingId] = useState<string | null>(null);

  const [expandedEntryIds, setExpandedEntryIds] = useState<string[]>(() => {
    if (compact) return [];
    if (focusedSetlistId) {
      const match = orderedEntries.find((e) => e.setlistId === focusedSetlistId);
      if (match) return [match.id];
    }
    return orderedEntries.length === 1 ? [orderedEntries[0].id] : [];
  });
  const [editingTimeEntryId, setEditingTimeEntryId] = useState<string | null>(null);
  const [compactPickerOpen, setCompactPickerOpen] = useState(false);
  const [compactSearch, setCompactSearch] = useState('');
  const compactPickerRef = useRef<HTMLDivElement>(null);

  const lastResetKeyRef = useRef<string | null>(resetKey);
  const prevCountRef = useRef<number>(orderedEntries.length);

  const setlistsById = useMemo(() => new Map(setlists.map((s) => [s.id, s])), [setlists]);

  useEffect(() => {
    if (isDraggingRef.current) return;
    latestEntriesRef.current = orderedEntries;
    setLocalEntries(orderedEntries);
  }, [orderedEntries]);

  useEffect(() => {
    if (compact) {
      setExpandedEntryIds([]);
      setEditingTimeEntryId(null);
      return;
    }

    const validIds = new Set(orderedEntries.map((e) => e.id));
    if (lastResetKeyRef.current !== resetKey) {
      lastResetKeyRef.current = resetKey;
      prevCountRef.current = orderedEntries.length;
      setEditingTimeEntryId(null);
      const focused = focusedSetlistId
        ? orderedEntries.find((e) => e.setlistId === focusedSetlistId)
        : undefined;
      if (focused) {
        setExpandedEntryIds([focused.id]);
        onClearFocusedSetlist?.();
      } else if (orderedEntries.length === 1) {
        setExpandedEntryIds([orderedEntries[0].id]);
      } else {
        setExpandedEntryIds([]);
      }
      return;
    }

    if (focusedSetlistId) {
      const focused = orderedEntries.find((e) => e.setlistId === focusedSetlistId);
      if (focused) {
        setExpandedEntryIds((prev) => {
          const filtered = prev.filter((id) => validIds.has(id));
          return filtered.includes(focused.id) ? filtered : [...filtered, focused.id];
        });
        onClearFocusedSetlist?.();
        prevCountRef.current = orderedEntries.length;
        return;
      }
    }

    if (prevCountRef.current !== orderedEntries.length && orderedEntries.length === 1) {
      setExpandedEntryIds([orderedEntries[0].id]);
    } else {
      setExpandedEntryIds((prev) => prev.filter((id) => validIds.has(id)));
    }
    prevCountRef.current = orderedEntries.length;
  }, [compact, orderedEntries, resetKey, focusedSetlistId, onClearFocusedSetlist]);

  useEffect(() => {
    if (!compactPickerOpen) {
      setCompactSearch('');
      return;
    }
    const handleOutside = (e: MouseEvent) => {
      if (compactPickerRef.current && !compactPickerRef.current.contains(e.target as Node)) {
        setCompactPickerOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCompactPickerOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [compactPickerOpen]);

  const effectiveCanEdit = canEdit && !readOnly;
  const effectiveCanEditSetlists = canEditSetlists && !readOnly;

  const toggleExpand = (entryId: string) => {
    setExpandedEntryIds((prev) =>
      prev.includes(entryId) ? prev.filter((id) => id !== entryId) : [...prev, entryId]
    );
  };

  const handleReorder = (nextEntries: PlanningMoment[]) => {
    latestEntriesRef.current = nextEntries;
    setLocalEntries(nextEntries);
  };

  const handleDragStart = (entryId: string) => {
    isDraggingRef.current = true;
    setDraggingId(entryId);
  };

  const handleDragEnd = () => {
    isDraggingRef.current = false;
    setDraggingId(null);
    if (!effectiveCanEdit) return;
    const finalEntries = latestEntriesRef.current;
    if (!hasPlanningMomentsOrderChanged(orderedEntries, finalEntries)) return;
    onChange(sanitizeDerouleSetlistMoments(finalEntries.map((m, idx) => ({ ...m, order: idx }))));
  };

  const handleUpdateTime = (entryId: string, nextTime: string) => {
    if (!effectiveCanEdit) return;
    const clean = nextTime.trim().slice(0, 20);
    const next = orderedEntries.map((entry) => {
      if (entry.id !== entryId) return entry;
      const updated = { ...entry };
      if (clean) {
        updated.startTime = clean;
      } else {
        delete updated.startTime;
      }
      return updated;
    });
    onChange(sanitizeDerouleSetlistMoments(next));
  };

  const handleRemoveFromDeroule = (entryId: string) => {
    if (!effectiveCanEdit) return;
    const next = orderedEntries
      .filter((entry) => entry.id !== entryId)
      .map((entry, idx) => ({ ...entry, order: idx }));
    onChange(next);
    if (editingTimeEntryId === entryId) {
      setEditingTimeEntryId(null);
    }
  };

  const handleCompactAddSetlist = (st: Setlist) => {
    if (!effectiveCanEdit || orderedEntries.length >= MAX_PLANNING_MOMENTS) return;
    const newEntry = buildDerouleSetlistEntry({ id: st.id, name: st.name }, orderedEntries.length);
    onChange(sanitizeDerouleSetlistMoments([...orderedEntries, newEntry]));
    setCompactPickerOpen(false);
    setCompactSearch('');
  };

  const filteredCompactSetlists = useMemo(() => {
    const q = compactSearch.trim().toLowerCase();
    const sorted = [...setlists].sort((a, b) => {
      const da = a.date || '';
      const db = b.date || '';
      if (da !== db) return db.localeCompare(da);
      return a.name.localeCompare(b.name, 'fr');
    });
    if (!q) return sorted;
    return sorted.filter(
      (st) =>
        st.name.toLowerCase().includes(q) ||
        (st.directorName || '').toLowerCase().includes(q)
    );
  }, [setlists, compactSearch]);

  const totalSummary = useMemo(() => {
    let songCount = 0;
    const durationItems: Array<{ song: Song; overrideDuration?: string }> = [];
    for (const entry of orderedEntries) {
      const st = entry.setlistId ? setlistsById.get(entry.setlistId) : undefined;
      if (!st) continue;
      for (const sid of st.songIds) {
        const song = songsById?.get(sid);
        if (song) {
          songCount += 1;
          durationItems.push({ song, overrideDuration: st.songOverrides?.[sid]?.duration });
        } else if (!songsById) {
          songCount += 1;
        }
      }
    }
    const durSummary = computeSetlistDurationSummary(durationItems);
    return {
      songCount,
      durationLabel: durSummary.label || null,
      isDurationApproximate: durSummary.isApproximate
    };
  }, [orderedEntries, setlistsById, songsById]);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="min-w-0">
          <div className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5 flex-wrap tabular-nums">
            <span>
              {orderedEntries.length} {orderedEntries.length > 1 ? 'setlists' : 'setlist'}
            </span>
            {!compact && totalSummary.songCount > 0 && (
              <>
                <span className="text-slate-300 dark:text-gray-600">·</span>
                <span className="text-[11px] font-medium text-slate-500 dark:text-gray-400">
                  {totalSummary.songCount} {totalSummary.songCount > 1 ? 'chants' : 'chant'}
                </span>
              </>
            )}
            {!compact && totalSummary.durationLabel && (
              <>
                <span className="text-slate-300 dark:text-gray-600">·</span>
                <span
                  title={totalSummary.isDurationApproximate ? APPROXIMATE_SETLIST_DURATION_TITLE : undefined}
                  className="text-[11px] font-mono text-slate-500 dark:text-gray-400"
                >
                  {totalSummary.durationLabel}
                </span>
              </>
            )}
          </div>
        </div>

        {effectiveCanEdit && compact && orderedEntries.length < MAX_PLANNING_MOMENTS && (
          <div ref={compactPickerRef} className="relative">
            <button
              type="button"
              onClick={() => setCompactPickerOpen((v) => !v)}
              className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-[#2A2A32] bg-white dark:bg-[#19191F] hover:bg-slate-50 dark:hover:bg-[#22222A] text-slate-700 dark:text-gray-200 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3 h-3 text-blue-600 dark:text-blue-400" />
              <span>Ajouter une setlist</span>
            </button>

            {compactPickerOpen && (
              <div className="absolute right-0 mt-1.5 w-72 max-w-[85vw] bg-white dark:bg-[#141417] border border-slate-200 dark:border-[#2A2A2D] rounded-lg shadow-xl p-2 z-50 space-y-2">
                <input
                  type="text"
                  autoFocus
                  value={compactSearch}
                  onChange={(e) => setCompactSearch(e.target.value)}
                  placeholder="Filtrer les setlists..."
                  className={MODAL_INPUT_CLS}
                />
                <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 dark:divide-[#202026]">
                  {filteredCompactSetlists.length === 0 ? (
                    <p className="py-3 text-center text-[11px] text-slate-500 dark:text-gray-400">
                      Aucune setlist disponible
                    </p>
                  ) : (
                    filteredCompactSetlists.map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => handleCompactAddSetlist(st)}
                        className="w-full px-2 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-[#1F1F26] rounded transition-colors cursor-pointer flex items-center justify-between gap-2"
                      >
                        <span className="min-w-0">
                          <span className="block text-xs font-medium text-slate-900 dark:text-white truncate">
                            {st.name}
                          </span>
                          <span className="block text-[11px] text-slate-500 dark:text-gray-400 truncate tabular-nums">
                            {st.songIds.length} chant{st.songIds.length > 1 ? 's' : ''}
                            {st.directorName ? ` · Dir. ${st.directorName}` : ''}
                          </span>
                        </span>
                        <Plus className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {effectiveCanEdit && !compact && orderedEntries.length < MAX_PLANNING_MOMENTS && (
          <div className="flex items-center gap-1.5 shrink-0">
            {onLinkSetlist && setlists.length > 0 && (
              <button
                type="button"
                onClick={onLinkSetlist}
                className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-[#2A2A32] bg-white dark:bg-[#19191F] hover:bg-slate-50 dark:hover:bg-[#22222A] text-[11px] font-semibold text-slate-700 dark:text-gray-200 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <Link2 className="w-3 h-3 text-slate-500 dark:text-gray-400" />
                <span>Lier</span>
              </button>
            )}
            {onCreateSetlist && (
              <button
                type="button"
                onClick={onCreateSetlist}
                className="px-2.5 py-1 rounded-md bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3 h-3" />
                <span>Nouvelle setlist</span>
              </button>
            )}
          </div>
        )}
      </div>

      {localEntries.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 dark:border-[#2A2A32] bg-[#F8FAFC]/60 dark:bg-[#16161B]/60 p-5 text-center space-y-2.5">
          <div className="w-9 h-9 rounded-full bg-slate-100 dark:bg-[#22222A] flex items-center justify-center mx-auto">
            <ListMusic className="w-4 h-4 text-slate-400 dark:text-gray-500" />
          </div>
          <div className="space-y-1">
            <p className="text-xs font-semibold text-slate-800 dark:text-gray-200">
              {compact ? 'Aucune setlist existante ajoutée' : 'Aucune setlist dans le déroulé'}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-gray-400">
              {compact
                ? 'Ajoutez des setlists existantes pour composer le déroulé louange.'
                : 'Ajoutez ou liez une ou plusieurs setlists pour structurer la louange.'}
            </p>
          </div>
          {effectiveCanEdit && !compact && (onCreateSetlist || (onLinkSetlist && setlists.length > 0)) && (
            <div className="flex items-center justify-center gap-2 flex-wrap pt-0.5">
              {onCreateSetlist && (
                <button
                  type="button"
                  onClick={onCreateSetlist}
                  className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Créer une setlist</span>
                </button>
              )}
              {onLinkSetlist && setlists.length > 0 && (
                <button
                  type="button"
                  onClick={onLinkSetlist}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-[#333] bg-white dark:bg-[#1C1C22] text-slate-700 dark:text-gray-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Link2 className="w-3.5 h-3.5" />
                  <span>Lier une setlist</span>
                </button>
              )}
            </div>
          )}
        </div>
      ) : (
        <Reorder.Group
          axis="y"
          as="div"
          values={localEntries}
          onReorder={handleReorder}
          className={
            compact
              ? 'divide-y divide-slate-200 dark:divide-[#24242C] border border-slate-200 dark:border-[#25252E] rounded-xl bg-white dark:bg-[#141418] overflow-visible'
              : 'space-y-3 overflow-visible'
          }
        >
          {localEntries.map((entry, idx) => {
            const linkedSetlist = entry.setlistId ? setlistsById.get(entry.setlistId) : undefined;
            const isExpanded = !compact && expandedEntryIds.includes(entry.id);

            return (
              <SortableDerouleSetlistRow
                key={entry.id}
                entry={entry}
                idx={idx}
                compact={compact}
                readOnly={readOnly}
                canEdit={effectiveCanEdit}
                canEditSetlists={effectiveCanEditSetlists}
                canAccessStage={canAccessStage}
                showHandle={effectiveCanEdit && localEntries.length > 1}
                canDrag={effectiveCanEdit && localEntries.length > 1 && editingTimeEntryId === null}
                isDragging={draggingId === entry.id}
                isExpanded={isExpanded}
                isEditingTime={editingTimeEntryId === entry.id}
                linkedSetlist={linkedSetlist}
                songsById={songsById}
                onToggleExpand={() => toggleExpand(entry.id)}
                onToggleEditTime={() =>
                  setEditingTimeEntryId((prev) => (prev === entry.id ? null : entry.id))
                }
                onCloseEditTime={() => setEditingTimeEntryId(null)}
                onUpdateTime={(nextTime) => handleUpdateTime(entry.id, nextTime)}
                onRemoveFromDeroule={() => handleRemoveFromDeroule(entry.id)}
                onLaunchLive={onLaunchLive}
                onOpenAddSongs={onOpenAddSongs}
                onOpenShareSetlist={onOpenShareSetlist}
                onEditSetlist={onEditSetlist}
                onDuplicateSetlist={onDuplicateSetlist}
                onDeleteSetlist={onDeleteSetlist}
                onDragStart={() => handleDragStart(entry.id)}
                onDragEnd={handleDragEnd}
              />
            );
          })}
        </Reorder.Group>
      )}
    </div>
  );
};

interface SortableDerouleSetlistRowProps {
  entry: PlanningMoment;
  idx: number;
  compact: boolean;
  readOnly: boolean;
  canEdit: boolean;
  canEditSetlists: boolean;
  canAccessStage: boolean;
  showHandle: boolean;
  canDrag: boolean;
  isDragging: boolean;
  isExpanded: boolean;
  isEditingTime: boolean;
  linkedSetlist?: Setlist;
  songsById?: Map<string, Song>;
  onToggleExpand: () => void;
  onToggleEditTime: () => void;
  onCloseEditTime: () => void;
  onUpdateTime: (nextTime: string) => void;
  onRemoveFromDeroule: () => void;
  onLaunchLive?: (setlist: Setlist, startIndex?: number) => void;
  onOpenAddSongs?: (setlist: Setlist) => void;
  onOpenShareSetlist?: (setlist: Setlist) => void;
  onEditSetlist?: (setlist: Setlist) => void;
  onDuplicateSetlist?: (setlist: Setlist) => void | Promise<void>;
  onDeleteSetlist?: (setlist: Setlist) => void | Promise<void>;
  onDragStart: () => void;
  onDragEnd: () => void;
}

const SortableDerouleSetlistRow: React.FC<SortableDerouleSetlistRowProps> = ({
  entry,
  idx,
  compact,
  readOnly,
  canEdit,
  canEditSetlists,
  canAccessStage,
  showHandle,
  canDrag,
  isDragging,
  isExpanded,
  isEditingTime,
  linkedSetlist,
  songsById,
  onToggleExpand,
  onToggleEditTime,
  onCloseEditTime,
  onUpdateTime,
  onRemoveFromDeroule,
  onLaunchLive,
  onOpenAddSongs,
  onOpenShareSetlist,
  onEditSetlist,
  onDuplicateSetlist,
  onDeleteSetlist,
  onDragStart,
  onDragEnd
}) => {
  const dragControls = useDragControls();
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) {
      setConfirmDelete(false);
      return;
    }
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [menuOpen]);

  const title = linkedSetlist?.name || entry.setlistName || entry.label || 'Setlist';
  const resolvedSongs = useMemo(() => {
    if (!linkedSetlist) return [];
    return linkedSetlist.songIds
      .map((sid) => songsById?.get(sid))
      .filter((s): s is Song => Boolean(s));
  }, [linkedSetlist, songsById]);

  const songCount = linkedSetlist
    ? songsById
      ? resolvedSongs.length
      : linkedSetlist.songIds.length
    : 0;

  const durationSummary = useMemo(
    () =>
      computeSetlistDurationSummary(
        resolvedSongs.map((s) => ({
          song: s,
          overrideDuration: linkedSetlist?.songOverrides?.[s.id]?.duration
        }))
      ),
    [resolvedSongs, linkedSetlist?.songOverrides]
  );
  const durationLabel = durationSummary.label || null;
  const directorLabel = linkedSetlist?.directorName?.trim() || null;

  const hasOverflowActions = Boolean(
    !compact &&
      (canEdit ||
        (linkedSetlist && (canEditSetlists || onOpenShareSetlist)))
  );

  return (
    <Reorder.Item
      as="div"
      value={entry}
      dragListener={false}
      dragControls={dragControls}
      layout="position"
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      className={
        compact
          ? isDragging
            ? 'relative z-20 bg-white dark:bg-[#1C1C23] shadow-lg ring-1 ring-blue-500/40 rounded-lg'
            : 'transition-colors'
          : isDragging
            ? 'relative z-20 rounded-xl border border-blue-500/60 bg-white dark:bg-[#181820] shadow-xl ring-1 ring-blue-500/40'
            : 'rounded-xl border border-slate-200/90 dark:border-[#292934] bg-white dark:bg-[#101014] shadow-xs transition-colors'
      }
    >
      <div
        className={
          compact
            ? 'px-2.5 py-2 flex items-center justify-between gap-2'
            : `px-3.5 py-3 bg-[#EDF1F5] dark:bg-[#1E202B] border-l-4 border-l-blue-600 dark:border-l-blue-500 ${
                isExpanded
                  ? 'rounded-t-[11px] border-b border-slate-300/90 dark:border-[#2E3040]'
                  : 'rounded-[11px]'
              }`
        }
      >
        {compact ? (
          <>
            <div className="flex items-center gap-2 min-w-0 flex-1">
              {showHandle && (
                <button
                  type="button"
                  disabled={!canDrag}
                  onPointerDown={
                    canDrag
                      ? (e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          dragControls.start(e);
                        }
                      : undefined
                  }
                  onClick={(e) => e.stopPropagation()}
                  aria-label={`Réorganiser « ${title} »`}
                  className={`p-0.5 rounded shrink-0 ${
                    canDrag
                      ? 'text-slate-300 dark:text-gray-600 hover:text-slate-600 dark:hover:text-gray-300 cursor-grab active:cursor-grabbing touch-none'
                      : 'text-slate-200 dark:text-gray-700 opacity-50 cursor-not-allowed'
                  }`}
                >
                  <GripVertical className="w-3.5 h-3.5" />
                </button>
              )}
              <span className="font-mono text-[11px] font-semibold text-slate-400 dark:text-gray-500 tabular-nums shrink-0">
                {String(idx + 1).padStart(2, '0')}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                  {title}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-gray-400 truncate tabular-nums">
                  {songCount} chant{songCount > 1 ? 's' : ''}
                  {directorLabel ? ` · Dir. ${directorLabel}` : ''}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {canEdit && (
                <div className="w-24">
                  <PlanningTimeSelect
                    value={entry.startTime || ''}
                    onChange={onUpdateTime}
                    emptyLabel="Horaire"
                    ariaLabel={`Horaire pour ${title}`}
                    className={MODAL_TIME_SELECT_CLS}
                  />
                </div>
              )}
              {canEdit && (
                <button
                  type="button"
                  onClick={onRemoveFromDeroule}
                  title="Retirer du déroulé"
                  aria-label={`Retirer « ${title} » du déroulé`}
                  className="p-1 rounded text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </>
        ) : (
          <div className="space-y-2">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center sm:items-start gap-x-2 gap-y-2 sm:gap-y-1">
            <div className="flex items-center gap-2 min-w-0">
              {showHandle && (
                <button
                  type="button"
                  disabled={!canDrag}
                  onPointerDown={
                    canDrag
                      ? (e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          dragControls.start(e);
                        }
                      : undefined
                  }
                  onClick={(e) => e.stopPropagation()}
                  aria-label={`Réorganiser « ${title} » par glisser-déposer`}
                  title="Glisser pour réorganiser"
                  className={`p-1 -ml-1 rounded-md border shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                    canDrag
                      ? 'border-slate-200/80 dark:border-[#2C2C38] bg-white/70 dark:bg-[#14141A] text-slate-500 dark:text-gray-400 hover:text-slate-800 dark:hover:text-gray-100 hover:bg-white dark:hover:bg-[#262632] cursor-grab active:cursor-grabbing touch-none'
                      : 'border-transparent text-slate-300 dark:text-gray-700 opacity-50 cursor-not-allowed'
                  }`}
                >
                  <GripVertical className="w-3.5 h-3.5" />
                </button>
              )}

              <button
                type="button"
                onClick={onToggleExpand}
                aria-expanded={isExpanded}
                className="min-w-0 flex-1 flex items-center gap-2 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-md"
              >
                <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-blue-600/12 dark:bg-blue-500/20 border border-blue-600/30 dark:border-blue-400/35 text-blue-700 dark:text-blue-300 text-[10px] font-bold tracking-tight shrink-0 tabular-nums whitespace-nowrap">
                  Setlist {String(idx + 1).padStart(2, '0')}
                </span>
                {entry.startTime && (
                  <span className="font-mono text-[11px] font-semibold text-blue-600 dark:text-blue-400 tabular-nums shrink-0">
                    {entry.startTime}
                  </span>
                )}
                <span className="hidden sm:inline text-sm font-bold text-slate-900 dark:text-white truncate">
                  {title}
                </span>
              </button>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {linkedSetlist && canAccessStage && songCount > 0 && onLaunchLive && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onLaunchLive(linkedSetlist, 0);
                  }}
                  className="h-7 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 border border-emerald-500/30 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors"
                >
                  <Play className="w-3 h-3 fill-current" />
                  <span>Live</span>
                </button>
              )}

              <button
                type="button"
                onClick={onToggleExpand}
                aria-label={isExpanded ? `Replier « ${title} »` : `Déplier « ${title} »`}
                title={isExpanded ? 'Replier' : 'Voir les chants'}
                className="h-7 w-7 rounded-lg border border-slate-200/80 dark:border-[#2C2C38] bg-white/80 dark:bg-[#14141A] text-slate-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-white dark:hover:bg-[#22222C] inline-flex items-center justify-center cursor-pointer transition-colors"
              >
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform duration-150 ${
                    isExpanded ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {hasOverflowActions && (
                <div ref={menuRef} className="relative">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setMenuOpen((v) => !v);
                    }}
                    aria-haspopup="menu"
                    aria-expanded={menuOpen}
                    aria-label={`Actions pour « ${title} »`}
                    className="h-7 w-7 rounded-lg border border-slate-200/80 dark:border-[#2C2C38] bg-white/80 dark:bg-[#14141A] text-slate-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-white dark:hover:bg-[#22222C] inline-flex items-center justify-center cursor-pointer transition-colors"
                  >
                    <MoreHorizontal className="w-3.5 h-3.5" />
                  </button>

                  {menuOpen && (
                    <div
                      role="menu"
                      className="absolute right-0 mt-1 w-52 bg-white dark:bg-[#16161B] border border-slate-200 dark:border-[#2A2A32] rounded-lg shadow-xl py-1 z-40 text-xs"
                    >
                        {linkedSetlist && canEditSetlists && onOpenAddSongs && (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setMenuOpen(false);
                              onOpenAddSongs(linkedSetlist);
                            }}
                            className="w-full px-3 py-1.5 text-left text-slate-700 dark:text-gray-200 hover:bg-slate-100 dark:hover:bg-[#23232C] flex items-center gap-2 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                            <span>Ajouter des chants</span>
                          </button>
                        )}
                        {canEdit && (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setMenuOpen(false);
                              onToggleEditTime();
                            }}
                            className="w-full px-3 py-1.5 text-left text-slate-700 dark:text-gray-200 hover:bg-slate-100 dark:hover:bg-[#23232C] flex items-center gap-2 cursor-pointer"
                          >
                            <Clock className="w-3.5 h-3.5 text-slate-400" />
                            <span>{entry.startTime ? "Modifier l'horaire" : 'Ajouter un horaire'}</span>
                          </button>
                        )}
                        {linkedSetlist && canEditSetlists && onEditSetlist && (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setMenuOpen(false);
                              onEditSetlist(linkedSetlist);
                            }}
                            className="w-full px-3 py-1.5 text-left text-slate-700 dark:text-gray-200 hover:bg-slate-100 dark:hover:bg-[#23232C] flex items-center gap-2 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5 text-slate-400" />
                            <span>Modifier les infos</span>
                          </button>
                        )}
                        {linkedSetlist && onOpenShareSetlist && (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setMenuOpen(false);
                              onOpenShareSetlist(linkedSetlist);
                            }}
                            className="w-full px-3 py-1.5 text-left text-slate-700 dark:text-gray-200 hover:bg-slate-100 dark:hover:bg-[#23232C] flex items-center gap-2 cursor-pointer"
                          >
                            <Share2 className="w-3.5 h-3.5 text-slate-400" />
                            <span>Partager / PDF</span>
                          </button>
                        )}
                        {linkedSetlist && canEditSetlists && onDuplicateSetlist && (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setMenuOpen(false);
                              void onDuplicateSetlist(linkedSetlist);
                            }}
                            className="w-full px-3 py-1.5 text-left text-slate-700 dark:text-gray-200 hover:bg-slate-100 dark:hover:bg-[#23232C] flex items-center gap-2 cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5 text-slate-400" />
                            <span>Dupliquer la setlist</span>
                          </button>
                        )}
                        {(canEdit || (linkedSetlist && canEditSetlists && onDeleteSetlist)) && (
                          <div className="my-1 border-t border-slate-200 dark:border-[#24242C]" />
                        )}
                        {canEdit && (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setMenuOpen(false);
                              onRemoveFromDeroule();
                            }}
                            className="w-full px-3 py-1.5 text-left text-slate-700 dark:text-gray-200 hover:bg-slate-100 dark:hover:bg-[#23232C] flex items-center gap-2 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5 text-slate-400" />
                            <span>Retirer du déroulé</span>
                          </button>
                        )}
                        {linkedSetlist && canEditSetlists && onDeleteSetlist && (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              if (confirmDelete) {
                                setMenuOpen(false);
                                setConfirmDelete(false);
                                void onDeleteSetlist(linkedSetlist);
                              } else {
                                setConfirmDelete(true);
                              }
                            }}
                            className={`w-full px-3 py-1.5 text-left flex items-center gap-2 cursor-pointer ${
                              confirmDelete
                                ? 'bg-rose-600 text-white font-semibold'
                                : 'text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30'
                            }`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>{confirmDelete ? 'Confirmer la suppression' : 'Supprimer la setlist'}</span>
                          </button>
                        )}
                      </div>
                    )}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={onToggleExpand}
              aria-expanded={isExpanded}
              className={`col-span-2 sm:col-span-1 ${
                showHandle ? 'sm:pl-7' : ''
              } w-full text-left space-y-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-md`}
            >
              <div className="sm:hidden text-sm font-bold text-slate-900 dark:text-white leading-snug">
                {title}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-gray-400 flex items-center gap-x-1.5 gap-y-0.5 flex-wrap tabular-nums">
                {directorLabel ? (
                  <span className="text-slate-700 dark:text-gray-300 font-medium truncate">
                    Dir. {directorLabel}
                  </span>
                ) : (
                  <span>Aucune direction</span>
                )}
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <span aria-hidden="true" className="text-slate-300 dark:text-gray-600">
                    ·
                  </span>
                  <span>
                    {songCount} {songCount > 1 ? 'chants' : 'chant'}
                  </span>
                </span>
                {durationLabel && (
                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                    <span aria-hidden="true" className="text-slate-300 dark:text-gray-600">
                      ·
                    </span>
                    <span
                      title={durationSummary.isApproximate ? APPROXIMATE_SETLIST_DURATION_TITLE : undefined}
                      className="font-mono"
                    >
                      {durationLabel}
                    </span>
                  </span>
                )}
              </div>
            </button>
          </div>

          {isEditingTime && canEdit && (
              <div className="pl-6 flex items-center gap-2 pt-0.5">
                <span className="text-[11px] text-slate-500 dark:text-gray-400 shrink-0">
                  Horaire :
                </span>
                <div className="w-32">
                  <PlanningTimeSelect
                    value={entry.startTime || ''}
                    onChange={(nextTime) => {
                      onUpdateTime(nextTime);
                      onCloseEditTime();
                    }}
                    emptyLabel="Aucun horaire"
                    ariaLabel={`Horaire pour ${title}`}
                    className={MODAL_TIME_SELECT_CLS}
                  />
                </div>
                {entry.startTime && (
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateTime('');
                      onCloseEditTime();
                    }}
                    className="text-[11px] font-medium text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                  >
                    Effacer
                  </button>
                )}
                <button
                  type="button"
                  onClick={onCloseEditTime}
                  aria-label="Fermer"
                  className="p-1 rounded text-slate-400 hover:text-slate-800 dark:hover:text-white cursor-pointer ml-auto"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {!compact && isExpanded && (
        <div className="rounded-b-xl bg-white dark:bg-[#101014]">
          {linkedSetlist ? (
            <SetlistSongsPanel
              setlist={linkedSetlist}
              onLaunchLive={(st, songIdx) => onLaunchLive?.(st, songIdx)}
              onOpenAddSongs={canEditSetlists ? onOpenAddSongs : undefined}
              readOnly={readOnly}
              hideLaunchLive={true}
              hideHeaderMeta={false}
              variant="deroule"
            />
          ) : (
            <div className="px-4 py-4 text-center space-y-2">
              <p className="text-xs text-slate-500 dark:text-gray-400">
                Cette setlist n’est plus disponible.
              </p>
              {canEdit && (
                <button
                  type="button"
                  onClick={onRemoveFromDeroule}
                  className="text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                >
                  Retirer du déroulé
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </Reorder.Item>
  );
};

interface PlanningTeamsMultiSelectProps {
  selectedIds: string[];
  teams: PlanningTeam[];
  onChange: (nextIds: string[]) => void;
  emptyLabel?: string;
  ariaLabel?: string;
  triggerClassName?: string;
  dropdownAlign?: 'left' | 'right';
}

export const PlanningTeamsMultiSelect: React.FC<PlanningTeamsMultiSelectProps> = ({
  selectedIds,
  teams,
  onChange,
  emptyLabel = 'Aucune équipe',
  ariaLabel = 'Équipe assignée',
  triggerClassName,
  dropdownAlign = 'left'
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey, true);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey, true);
    };
  }, [isOpen]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selectedTeams = useMemo(() => {
    const byId = new Map(teams.map(t => [t.id, t]));
    return selectedIds.map(id => byId.get(id)).filter((t): t is PlanningTeam => Boolean(t));
  }, [selectedIds, teams]);

  const displayLabel =
    selectedTeams.length === 0
      ? emptyLabel
      : selectedTeams.map(t => t.name).join(', ');

  const toggleTeam = (teamId: string) => {
    if (selectedSet.has(teamId)) {
      onChange(selectedIds.filter(id => id !== teamId));
    } else {
      onChange([...selectedIds, teamId]);
    }
  };

  return (
    <div ref={dropdownRef} className="relative w-full">
      <button
        type="button"
        onClick={() => setIsOpen(v => !v)}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={ariaLabel}
        className={
          triggerClassName
            ? `${triggerClassName} flex items-center justify-between gap-2 text-left`
            : `w-full flex items-center justify-between gap-2 px-3 py-1.5 rounded-md border text-xs font-medium text-left transition-colors cursor-pointer ${
                isOpen
                  ? 'bg-[#EDF1F5] dark:bg-[#1C1C1E] border-blue-500 text-slate-900 dark:text-white'
                  : 'bg-[#EDF1F5] dark:bg-[#1C1C1E] border-slate-300 dark:border-[#333] hover:border-slate-400 dark:hover:border-[#444] text-slate-900 dark:text-white'
              }`
        }
      >
        <span className="flex items-center gap-2 min-w-0">
          <Users className="w-3.5 h-3.5 text-slate-500 dark:text-gray-400 shrink-0" />
          <span
            className={`truncate ${
              selectedTeams.length === 0 ? 'text-slate-600 dark:text-gray-400 font-normal' : ''
            }`}
          >
            {displayLabel}
          </span>
        </span>
        <span className="flex items-center gap-1.5 shrink-0">
          {selectedTeams.length > 1 && (
            <span className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 tabular-nums">
              {selectedTeams.length}
            </span>
          )}
          <ChevronDown
            className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-150 ${
              isOpen ? 'rotate-180 text-blue-600 dark:text-blue-400' : ''
            }`}
          />
        </span>
      </button>

      {isOpen && (
        <div
          role="listbox"
          aria-multiselectable="true"
          aria-label={ariaLabel}
          className={`absolute ${
            dropdownAlign === 'right' ? 'right-0' : 'left-0'
          } mt-1.5 w-full min-w-[230px] bg-slate-50 dark:bg-[#141416] border border-slate-300 dark:border-[#2A2A2D] rounded-lg shadow-2xl p-1.5 z-50 text-xs`}
        >
          <div className="flex items-center justify-between gap-2 px-2 py-1 mb-1 border-b border-slate-200 dark:border-[#25252A]">
            <span className="text-[11px] font-semibold text-slate-700 dark:text-gray-200 truncate">
              {ariaLabel}
            </span>
            {selectedTeams.length > 0 && (
              <button
                type="button"
                onClick={() => onChange([])}
                className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                Tout effacer
              </button>
            )}
          </div>

          <div className="max-h-52 overflow-y-auto space-y-0.5">
            {teams.map((team) => {
              const isChecked = selectedSet.has(team.id);
              return (
                <button
                  key={team.id}
                  type="button"
                  role="option"
                  aria-selected={isChecked}
                  onClick={() => toggleTeam(team.id)}
                  className={`w-full px-2 py-1.5 rounded-md flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                    isChecked
                      ? 'bg-blue-50 dark:bg-blue-950/35 text-slate-900 dark:text-white'
                      : 'text-slate-700 dark:text-gray-200 hover:bg-slate-200/70 dark:hover:bg-[#1E1E24]'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span
                      aria-hidden="true"
                      className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                        isChecked
                          ? 'bg-blue-600 border-blue-600 text-white'
                          : 'bg-white dark:bg-[#1C1C22] border-slate-300 dark:border-[#3A3A44]'
                      }`}
                    >
                      {isChecked && <Check className="w-3 h-3" strokeWidth={2.5} />}
                    </span>
                    <span className="truncate font-medium">{team.name}</span>
                  </span>
                  <span className="text-[11px] text-slate-400 dark:text-gray-500 tabular-nums shrink-0">
                    {team.members.length}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="mt-1.5 pt-1.5 px-1.5 border-t border-slate-200 dark:border-[#25252A] flex items-center justify-between gap-2">
            <span className="text-[11px] text-slate-500 dark:text-gray-400 tabular-nums truncate">
              {selectedTeams.length === 0
                ? 'Aucune sélection'
                : `${selectedTeams.length} sélectionnée${selectedTeams.length > 1 ? 's' : ''}`}
            </span>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="min-h-[28px] px-3 py-1 rounded-md bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            >
              OK
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

const POLE_VISUAL_CONFIG: Record<
  PlanningPole,
  {
    Icon: React.FC<{ className?: string }>;
    iconTileClass: string;
    miniIconClass: string;
    activeRowClass: string;
    checkboxActiveClass: string;
  }
> = {
  musique: {
    Icon: Music2,
    iconTileClass: 'bg-blue-500/12 text-blue-600 dark:bg-blue-500/20 dark:text-blue-400',
    miniIconClass: 'bg-blue-500/12 text-blue-600 dark:bg-blue-500/20 dark:text-blue-400',
    activeRowClass: 'bg-blue-50/90 dark:bg-blue-950/35 text-slate-900 dark:text-white',
    checkboxActiveClass: 'bg-blue-600 border-blue-600 text-white'
  },
  chant: {
    Icon: Mic2,
    iconTileClass: 'bg-purple-500/12 text-purple-600 dark:bg-purple-500/20 dark:text-purple-400',
    miniIconClass: 'bg-purple-500/12 text-purple-600 dark:bg-purple-500/20 dark:text-purple-400',
    activeRowClass: 'bg-purple-50/90 dark:bg-purple-950/35 text-slate-900 dark:text-white',
    checkboxActiveClass: 'bg-purple-600 border-purple-600 text-white'
  },
  regie: {
    Icon: Monitor,
    iconTileClass: 'bg-cyan-500/12 text-cyan-700 dark:bg-cyan-500/20 dark:text-cyan-400',
    miniIconClass: 'bg-cyan-500/12 text-cyan-700 dark:bg-cyan-500/20 dark:text-cyan-400',
    activeRowClass: 'bg-cyan-50/90 dark:bg-cyan-950/35 text-slate-900 dark:text-white',
    checkboxActiveClass: 'bg-cyan-600 border-cyan-600 text-white'
  }
};

interface PlanningPreferredPolesSelectProps {
  selectedPoles: PlanningPole[];
  onChange: (nextPoles: PlanningPole[]) => void;
  emptyLabel?: string;
  ariaLabel?: string;
}

export const PlanningPreferredPolesSelect: React.FC<PlanningPreferredPolesSelectProps> = ({
  selectedPoles,
  onChange,
  emptyLabel = 'Choisir un ou plusieurs pôles',
  ariaLabel = 'Pôles souhaités'
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [isOpen]);

  const normalizedSelected = useMemo(
    () => normalizePreferredPlanningPoles(selectedPoles),
    [selectedPoles]
  );

  const selectedLabel =
    normalizedSelected.length === 0
      ? emptyLabel
      : normalizedSelected.map(pole => PLANNING_POLE_META[pole].shortLabel).join(' · ');

  return (
    <div ref={dropdownRef} className="relative flex-1 min-w-[210px] sm:max-w-[280px]">
      <button
        type="button"
        onClick={() => setIsOpen(v => !v)}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={ariaLabel}
        className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-xs transition-all cursor-pointer shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 ${
          isOpen
            ? 'bg-white dark:bg-[#191920] border-blue-500 text-slate-900 dark:text-white'
            : normalizedSelected.length > 0
              ? 'bg-white dark:bg-[#191920] border-blue-500/50 dark:border-blue-500/45 text-slate-900 dark:text-white hover:border-blue-500'
              : 'bg-white/95 dark:bg-[#191920] border-slate-300/90 dark:border-[#32323C] text-slate-600 dark:text-gray-300 hover:border-slate-400 dark:hover:border-[#444452]'
        }`}
      >
        <span className="flex items-center gap-1.5 min-w-0">
          {normalizedSelected.length > 0 ? (
            <span className="flex items-center gap-1 shrink-0" aria-hidden="true">
              {normalizedSelected.map(pole => {
                const { Icon, miniIconClass } = POLE_VISUAL_CONFIG[pole];
                return (
                  <span
                    key={pole}
                    className={`w-5 h-5 rounded-md flex items-center justify-center ${miniIconClass}`}
                  >
                    <Icon className="w-3 h-3" />
                  </span>
                );
              })}
            </span>
          ) : (
            <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400 dark:text-gray-500 shrink-0" />
          )}
          <span
            className={`truncate ${
              normalizedSelected.length > 0
                ? 'font-semibold text-slate-900 dark:text-white'
                : 'font-medium text-slate-500 dark:text-gray-400'
            }`}
          >
            {selectedLabel}
          </span>
        </span>

        <span className="flex items-center gap-1.5 shrink-0">
          {normalizedSelected.length > 1 && (
            <span className="text-[11px] font-bold text-blue-600 dark:text-blue-400 tabular-nums">
              {normalizedSelected.length}
            </span>
          )}
          <ChevronDown
            className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-150 ${
              isOpen ? 'rotate-180 text-blue-600 dark:text-blue-400' : ''
            }`}
          />
        </span>
      </button>

      {isOpen && (
        <div
          role="listbox"
          aria-multiselectable="true"
          aria-label={ariaLabel}
          className="absolute right-0 mt-1.5 w-full min-w-[248px] bg-white dark:bg-[#141418] border border-slate-200 dark:border-[#2C2C35] rounded-xl shadow-2xl p-1.5 z-50 text-xs"
        >
          <div className="flex items-center justify-between gap-2 px-2 py-1 mb-1 border-b border-slate-200/80 dark:border-[#24242C]">
            <span className="text-[11px] font-semibold text-slate-700 dark:text-gray-200">
              {ariaLabel}
            </span>
            {normalizedSelected.length > 0 && (
              <button
                type="button"
                onClick={() => onChange([])}
                className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                Tout effacer
              </button>
            )}
          </div>

          <div className="space-y-1">
            {PLANNING_POLE_ORDER.map(pole => {
              const meta = PLANNING_POLE_META[pole];
              const visual = POLE_VISUAL_CONFIG[pole];
              const Icon = visual.Icon;
              const isChecked = normalizedSelected.includes(pole);

              return (
                <button
                  key={pole}
                  type="button"
                  role="option"
                  aria-selected={isChecked}
                  onClick={() => onChange(togglePreferredPlanningPole(normalizedSelected, pole))}
                  className={`w-full px-2 py-1.5 rounded-lg flex items-center justify-between gap-2.5 text-left transition-colors cursor-pointer ${
                    isChecked
                      ? visual.activeRowClass
                      : 'text-slate-700 dark:text-gray-200 hover:bg-slate-100 dark:hover:bg-[#1D1D24]'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span
                      aria-hidden="true"
                      className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                        isChecked
                          ? visual.checkboxActiveClass
                          : 'bg-white dark:bg-[#1C1C22] border-slate-300 dark:border-[#3A3A44]'
                      }`}
                    >
                      {isChecked && <Check className="w-3 h-3" strokeWidth={2.5} />}
                    </span>
                    <span
                      aria-hidden="true"
                      className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${visual.iconTileClass}`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </span>
                    <span className="min-w-0">
                      <span className="block font-semibold text-slate-900 dark:text-white truncate leading-tight">
                        {meta.shortLabel}
                      </span>
                      <span className="block text-[11px] text-slate-500 dark:text-gray-400 truncate leading-tight">
                        {meta.label}
                      </span>
                    </span>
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

