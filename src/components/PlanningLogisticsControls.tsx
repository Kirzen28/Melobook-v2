import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, Reorder, motion, useDragControls } from 'motion/react';
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  Clock,
  Edit3,
  GripVertical,
  ListMusic,
  MapPin,
  Mic2,
  Monitor,
  Music2,
  Navigation,
  Plus,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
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
  PlanningMomentType,
  PlanningMomentTypeColor,
  PlanningMomentTypeOption,
  PlanningPole,
  PlanningTeam,
  Setlist,
  Song,
  UserProfile
} from '../types';
import {
  MAX_PLANNING_EVENT_TYPES,
  MAX_PLANNING_MOMENTS,
  MAX_PLANNING_MOMENT_TYPES,
  PLANNING_MOMENT_TYPE_COLORS,
  PLANNING_MOMENT_TYPE_OPTIONS,
  PLANNING_POLE_META,
  PLANNING_POLE_ORDER,
  applyPlanningMomentsOrder,
  buildGoogleMapsDirectionsUrl,
  buildPlanningMomentTypeSlug,
  buildPresetMomentsForEvent,
  buildTimeSelectOptions,
  computeTotalMomentsDuration,
  formatMemberLeadOptionLabel,
  getPlanningMomentTypeLabel,
  getPlanningMomentTypeMeta,
  hasPlanningMomentsOrderChanged,
  normalizePlanningMomentType,
  normalizePlanningTimeFromEight,
  normalizePreferredPlanningPoles,
  resolvePlanningLocationAddress,
  resolveSetlistSongLead,
  sanitizePlanningMoments,
  sortMembersByAvailability,
  togglePreferredPlanningPole
} from '../utils/planningUtils';
import { formatMemberDisplayName } from '../utils/memberNameUtils';
import { MODAL_BACKDROP_MOTION, MODAL_PANEL_MOTION } from '../utils/motionPresets';
import { SuperAdminEditBadgeButton } from './SuperAdminEditBadgeButton';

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
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label={ariaLabel}
      className={
        className ||
        'w-full bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white tabular-nums focus:outline-none focus:border-blue-500 cursor-pointer'
      }
    >
      <option value="">{emptyLabel}</option>
      {options.map(slot => (
        <option key={slot} value={slot}>
          {slot}
        </option>
      ))}
    </select>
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

  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-1.5">
        <select
          value={selectValue}
          onChange={(e) => handleSelectChange(e.target.value)}
          className={`${baseSelectCls} min-w-0 flex-1`}
        >
          <option value="">— Choisir un lieu —</option>
          {locations.map(loc => (
            <option key={loc.id} value={loc.id}>
              {loc.name}
            </option>
          ))}
          <option value={CUSTOM_LOCATION_SENTINEL}>Autre lieu ponctuel…</option>
        </select>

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

  return (
    <select
      value={selectValue}
      disabled={disabled}
      aria-label={ariaLabel}
      onChange={(e) => {
        const nextVal = e.target.value;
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
      className={
        className ||
        'w-full bg-white dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 focus-visible:ring-2 focus-visible:ring-blue-500/40 cursor-pointer disabled:opacity-60 disabled:cursor-default'
      }
    >
      {(allowEmpty || !selectValue) && (
        <option value="">{emptyLabel}</option>
      )}
      {!matchedUser && trimmedName && (
        <option value={`__custom__:${trimmedName}`}>{trimmedName}</option>
      )}
      {availableMembers.length > 0 && (
        <optgroup label="Disponibles">
          {availableMembers.map(({ user, availability }) => (
            <option key={user.uid} value={user.uid}>
              {formatMemberLeadOptionLabel(user, availability)}
            </option>
          ))}
        </optgroup>
      )}
      {otherMembers.length > 0 && (
        <optgroup label="Autres membres">
          {otherMembers.map(({ user, availability }) => (
            <option key={user.uid} value={user.uid}>
              {formatMemberLeadOptionLabel(user, availability)}
            </option>
          ))}
        </optgroup>
      )}
      {unavailableMembers.length > 0 && (
        <optgroup label="Absents">
          {unavailableMembers.map(({ user, availability }) => (
            <option key={user.uid} value={user.uid}>
              {formatMemberLeadOptionLabel(user, availability)}
            </option>
          ))}
        </optgroup>
      )}
    </select>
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

const MOMENT_COLOR_META: Record<
  PlanningMomentTypeColor,
  { label: string; dotClass: string; badgeClass: string; ringClass: string }
> = {
  sky: {
    label: 'Bleu ciel',
    dotClass: 'bg-sky-500',
    badgeClass: 'bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/25',
    ringClass: 'ring-sky-500'
  },
  emerald: {
    label: 'Émeraude',
    dotClass: 'bg-emerald-500',
    badgeClass: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25',
    ringClass: 'ring-emerald-500'
  },
  indigo: {
    label: 'Indigo',
    dotClass: 'bg-indigo-500',
    badgeClass: 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-500/25',
    ringClass: 'ring-indigo-500'
  },
  rose: {
    label: 'Rose',
    dotClass: 'bg-rose-500',
    badgeClass: 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25',
    ringClass: 'ring-rose-500'
  },
  purple: {
    label: 'Violet',
    dotClass: 'bg-purple-500',
    badgeClass: 'bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-500/25',
    ringClass: 'ring-purple-500'
  },
  amber: {
    label: 'Ambre',
    dotClass: 'bg-amber-500',
    badgeClass: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25',
    ringClass: 'ring-amber-500'
  },
  cyan: {
    label: 'Cyan',
    dotClass: 'bg-cyan-500',
    badgeClass: 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border-cyan-500/25',
    ringClass: 'ring-cyan-500'
  },
  slate: {
    label: 'Neutre',
    dotClass: 'bg-slate-400',
    badgeClass: 'bg-slate-500/10 text-slate-700 dark:text-gray-300 border-slate-500/25',
    ringClass: 'ring-slate-400'
  }
};

interface PlanningMomentTypeSelectorProps {
  value: PlanningMomentType;
  momentTypes: PlanningMomentTypeOption[];
  onChange: (value: PlanningMomentType) => void;
  isSuperAdmin?: boolean;
  onQuickCreateType?: (newType: {
    label: string;
    color: PlanningMomentTypeColor;
  }) => Promise<PlanningMomentTypeOption | null | void> | PlanningMomentTypeOption | null | void;
  onOpenManageTypes?: () => void;
  ariaLabel?: string;
}

export const PlanningMomentTypeSelector: React.FC<PlanningMomentTypeSelectorProps> = ({
  value,
  momentTypes,
  onChange,
  isSuperAdmin = false,
  onQuickCreateType,
  onOpenManageTypes,
  ariaLabel = 'Type de Moment'
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [quickColor, setQuickColor] = useState<PlanningMomentTypeColor>('sky');
  const [isCreating, setIsCreating] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) {
      setSearchQuery('');
      setQuickColor('sky');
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

  const activeMeta = useMemo(
    () => getPlanningMomentTypeMeta(value, momentTypes),
    [value, momentTypes]
  );

  const allOptions = useMemo(() => {
    if (momentTypes.some(o => o.value === value)) {
      return momentTypes;
    }
    return [activeMeta, ...momentTypes];
  }, [momentTypes, value, activeMeta]);

  const searchTrimmed = searchQuery.trim().slice(0, 80);
  const filteredOptions = useMemo(() => {
    if (!searchTrimmed) return allOptions;
    const q = searchTrimmed.toLowerCase();
    return allOptions.filter(opt => opt.label.toLowerCase().includes(q));
  }, [allOptions, searchTrimmed]);

  const exactMatch = useMemo(
    () => allOptions.find(opt => opt.label.toLowerCase() === searchTrimmed.toLowerCase()) || null,
    [allOptions, searchTrimmed]
  );

  const canQuickCreate = Boolean(
    searchTrimmed && !exactMatch && isSuperAdmin && onQuickCreateType
  );

  const handleQuickCreate = async () => {
    if (!searchTrimmed || isCreating) return;
    if (exactMatch) {
      onChange(exactMatch.value);
      setSearchQuery('');
      setIsOpen(false);
      return;
    }
    if (!isSuperAdmin || !onQuickCreateType) return;
    setIsCreating(true);
    try {
      const created = await onQuickCreateType({ label: searchTrimmed, color: quickColor });
      const fallbackSlug = buildPlanningMomentTypeSlug(
        searchTrimmed,
        momentTypes.map(o => o.value)
      );
      onChange(created?.value || fallbackSlug);
      setSearchQuery('');
      setIsOpen(false);
    } finally {
      setIsCreating(false);
    }
  };

  const activeColorMeta = MOMENT_COLOR_META[activeMeta.color] || MOMENT_COLOR_META.slate;

  return (
    <div ref={dropdownRef} className="relative w-full">
      <button
        type="button"
        onClick={() => setIsOpen(v => !v)}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={ariaLabel}
        className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md border text-xs font-medium text-left transition-colors cursor-pointer ${
          isOpen
            ? 'bg-[#EDF1F5] dark:bg-[#1C1C1E] border-blue-500 text-slate-900 dark:text-white'
            : 'bg-[#EDF1F5] dark:bg-[#1C1C1E] border-slate-300 dark:border-[#333] hover:border-slate-400 dark:hover:border-[#444] text-slate-900 dark:text-white'
        }`}
      >
        <span className="flex items-center gap-2 min-w-0">
          <span className={`w-2 h-2 rounded-full shrink-0 ${activeColorMeta.dotClass}`} />
          <span className="truncate">{activeMeta.label}</span>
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
          <div className="flex items-center justify-between gap-2 mb-2 px-0.5">
            <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white text-xs">
              <Tag className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
              <span>{ariaLabel}</span>
            </div>
            <span className="text-[11px] text-blue-600 dark:text-blue-400 font-semibold truncate max-w-[140px]">
              {activeMeta.label}
            </span>
          </div>

          <div className="space-y-2 mb-2">
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                placeholder={isSuperAdmin ? 'Rechercher ou créer un type...' : 'Rechercher un type...'}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    if (canQuickCreate || exactMatch) {
                      void handleQuickCreate();
                    } else if (filteredOptions.length === 1) {
                      onChange(filteredOptions[0].value);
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
                  disabled={isCreating}
                  onClick={() => void handleQuickCreate()}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer disabled:opacity-50"
                  title="Créer et ajouter ce type par défaut pour tous"
                >
                  <Plus className="w-3 h-3" />
                  <span>Créer</span>
                </button>
              )}
            </div>

            {canQuickCreate && (
              <div className="flex items-center justify-between gap-2 px-1">
                <span className="text-[11px] text-slate-500 dark:text-gray-400">Couleur</span>
                <div className="flex items-center gap-1.5">
                  {PLANNING_MOMENT_TYPE_COLORS.map(colorKey => {
                    const meta = MOMENT_COLOR_META[colorKey];
                    const selected = quickColor === colorKey;
                    return (
                      <button
                        key={colorKey}
                        type="button"
                        onClick={() => setQuickColor(colorKey)}
                        aria-label={`Couleur ${meta.label}`}
                        title={meta.label}
                        className={`w-4 h-4 rounded-full ${meta.dotClass} transition-transform cursor-pointer ${
                          selected
                            ? `ring-2 ring-offset-2 ring-offset-slate-50 dark:ring-offset-[#141416] ${meta.ringClass} scale-110`
                            : 'opacity-70 hover:opacity-100'
                        }`}
                      />
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="max-h-52 overflow-y-auto space-y-1 pr-1">
            {filteredOptions.length === 0 ? (
              <div className="py-3 text-center text-gray-500 text-xs">
                {canQuickCreate ? (
                  <div>
                    <span>Aucun type correspondant.</span>
                    <button
                      type="button"
                      disabled={isCreating}
                      onClick={() => void handleQuickCreate()}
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
              filteredOptions.map((opt) => {
                const isSelected = opt.value === value;
                const cMeta = MOMENT_COLOR_META[opt.color] || MOMENT_COLOR_META.slate;
                const isMissingFromConfig = !momentTypes.some(m => m.value === opt.value);
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      onChange(opt.value);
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
                      <span className={`w-2 h-2 rounded-full shrink-0 ${cMeta.dotClass}`} />
                      <span className="truncate">{opt.label}</span>
                      {isMissingFromConfig && (
                        <span className="text-[10px] text-slate-500 dark:text-gray-400 bg-[#F4F6F9] dark:bg-[#0A0A0B] px-1.5 py-0.2 rounded border border-slate-200 dark:border-[#222224]">
                          Ancien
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

          <div className="flex items-center justify-between gap-2 pt-2 mt-2 border-t border-slate-200 dark:border-[#222224]">
            <div className="flex items-center gap-2 min-w-0">
              {isSuperAdmin && onOpenManageTypes && (
                <SuperAdminEditBadgeButton
                  isSuperAdmin={isSuperAdmin}
                  onClick={() => {
                    setIsOpen(false);
                    onOpenManageTypes();
                  }}
                  label="Admin Suprême · Gérer"
                  title="Créer, éditer ou supprimer les types de moments par défaut"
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

interface PlanningMomentTypesModalProps {
  isOpen: boolean;
  onClose: () => void;
  momentTypes: PlanningMomentTypeOption[];
  isSuperAdmin: boolean;
  onSaveMomentTypes: (nextTypes: PlanningMomentTypeOption[]) => Promise<void>;
  onResetMomentTypes: () => Promise<void>;
}

export const PlanningMomentTypesModal: React.FC<PlanningMomentTypesModalProps> = ({
  isOpen,
  onClose,
  momentTypes,
  isSuperAdmin,
  onSaveMomentTypes,
  onResetMomentTypes
}) => {
  const [newLabel, setNewLabel] = useState('');
  const [newColor, setNewColor] = useState<PlanningMomentTypeColor>('sky');
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editingLabel, setEditingLabel] = useState('');
  const [editingColor, setEditingColor] = useState<PlanningMomentTypeColor>('slate');
  const [confirmDeleteIndex, setConfirmDeleteIndex] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setNewLabel('');
      setNewColor('sky');
      setEditingIndex(null);
      setEditingLabel('');
      setEditingColor('slate');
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

  const handleAddMomentType = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin || isSaving) return;
    const trimmed = newLabel.trim().slice(0, 80);
    if (!trimmed) return;
    if (momentTypes.length >= MAX_PLANNING_MOMENT_TYPES) {
      setError(`Maximum ${MAX_PLANNING_MOMENT_TYPES} types de moments.`);
      return;
    }
    if (momentTypes.some(t => t.label.toLowerCase() === trimmed.toLowerCase())) {
      setError(`« ${trimmed} » existe déjà.`);
      return;
    }
    const slug = buildPlanningMomentTypeSlug(trimmed, momentTypes.map(t => t.value));
    setError(null);
    setIsSaving(true);
    try {
      await onSaveMomentTypes([...momentTypes, { value: slug, label: trimmed, color: newColor }]);
      setNewLabel('');
      setNewColor('sky');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveMomentEdit = async (idx: number) => {
    if (!isSuperAdmin || isSaving) return;
    const trimmed = editingLabel.trim().slice(0, 80);
    if (!trimmed) return;
    if (momentTypes.some((t, i) => i !== idx && t.label.toLowerCase() === trimmed.toLowerCase())) {
      setError(`« ${trimmed} » existe déjà.`);
      return;
    }
    setError(null);
    setIsSaving(true);
    try {
      await onSaveMomentTypes(
        momentTypes.map((t, i) => (i === idx ? { ...t, label: trimmed, color: editingColor } : t))
      );
      setEditingIndex(null);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteMomentType = async (idx: number) => {
    if (!isSuperAdmin || isSaving) return;
    if (momentTypes.length <= 1) {
      setError('Au moins un type de moment doit être conservé.');
      return;
    }
    setError(null);
    setIsSaving(true);
    try {
      await onSaveMomentTypes(momentTypes.filter((_, i) => i !== idx));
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
      await onResetMomentTypes();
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
                  <span>Types de moments ({momentTypes.length})</span>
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

              <form onSubmit={handleAddMomentType} className="space-y-2">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newLabel}
                    onChange={(e) => setNewLabel(e.target.value)}
                    placeholder="Nouveau type (ex: Offrandes, Annonces...)"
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
                </div>

                <div className="flex items-center justify-between gap-2 px-0.5">
                  <span className="text-[11px] text-slate-500 dark:text-gray-400">
                    Couleur du badge : <strong className="font-medium text-slate-700 dark:text-gray-200">{MOMENT_COLOR_META[newColor].label}</strong>
                  </span>
                  <div className="flex items-center gap-1.5">
                    {PLANNING_MOMENT_TYPE_COLORS.map(colorKey => {
                      const meta = MOMENT_COLOR_META[colorKey];
                      const selected = newColor === colorKey;
                      return (
                        <button
                          key={colorKey}
                          type="button"
                          onClick={() => setNewColor(colorKey)}
                          aria-label={`Couleur ${meta.label}`}
                          title={meta.label}
                          className={`w-4 h-4 rounded-full ${meta.dotClass} transition-transform cursor-pointer ${
                            selected
                              ? `ring-2 ring-offset-2 ring-offset-white dark:ring-offset-[#111112] ${meta.ringClass} scale-110`
                              : 'opacity-70 hover:opacity-100'
                          }`}
                        />
                      );
                    })}
                  </div>
                </div>
              </form>

              <div className="divide-y divide-slate-200 dark:divide-[#222226] border border-slate-200 dark:border-[#242429] rounded-xl overflow-hidden bg-white dark:bg-[#141417]">
                {momentTypes.map((item, idx) => {
                  const isEditing = editingIndex === idx;
                  const cMeta = MOMENT_COLOR_META[item.color] || MOMENT_COLOR_META.slate;
                  return (
                    <div key={item.value} className="px-3 py-2 flex items-center justify-between gap-2">
                      {isEditing ? (
                        <div className="flex-1 min-w-0 space-y-2">
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              autoFocus
                              maxLength={80}
                              value={editingLabel}
                              onChange={(e) => setEditingLabel(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Escape') {
                                  setEditingIndex(null);
                                  return;
                                }
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  void handleSaveMomentEdit(idx);
                                }
                              }}
                              className={`flex-1 ${MODAL_INPUT_CLS}`}
                            />
                            <button
                              type="button"
                              disabled={isSaving || !editingLabel.trim()}
                              onClick={() => void handleSaveMomentEdit(idx)}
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
                          <div className="flex items-center gap-1.5">
                            {PLANNING_MOMENT_TYPE_COLORS.map(colorKey => {
                              const meta = MOMENT_COLOR_META[colorKey];
                              const selected = editingColor === colorKey;
                              return (
                                <button
                                  key={colorKey}
                                  type="button"
                                  onClick={() => setEditingColor(colorKey)}
                                  aria-label={`Couleur ${meta.label}`}
                                  title={meta.label}
                                  className={`w-4 h-4 rounded-full ${meta.dotClass} transition-transform cursor-pointer ${
                                    selected
                                      ? `ring-2 ring-offset-2 ring-offset-white dark:ring-offset-[#141417] ${meta.ringClass} scale-110`
                                      : 'opacity-70 hover:opacity-100'
                                  }`}
                                />
                              );
                            })}
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`px-2 py-0.5 rounded border text-[11px] font-semibold truncate ${cMeta.badgeClass}`}
                            >
                              {item.label}
                            </span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingIndex(idx);
                                setEditingLabel(item.label);
                                setEditingColor(item.color);
                                setConfirmDeleteIndex(null);
                              }}
                              title="Modifier"
                              className="p-1.5 rounded-md text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1F1F26] cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={momentTypes.length <= 1 || isSaving}
                              onClick={() => {
                                if (confirmDeleteIndex === idx) {
                                  void handleDeleteMomentType(idx);
                                } else {
                                  setConfirmDeleteIndex(idx);
                                }
                              }}
                              title={
                                momentTypes.length <= 1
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

interface PlanningMomentsEditorProps {
  moments: PlanningMoment[];
  momentTypes?: PlanningMomentTypeOption[];
  eventCategory?: string | null;
  canEdit: boolean;
  canEditSetlists?: boolean;
  isSuperAdmin?: boolean;
  onQuickCreateMomentType?: (newType: {
    label: string;
    color: PlanningMomentTypeColor;
  }) => Promise<PlanningMomentTypeOption | null | void> | PlanningMomentTypeOption | null | void;
  onOpenManageMomentTypes?: () => void;
  users: UserProfile[];
  availabilitiesForDate: PlanningAvailability[];
  setlists?: Setlist[];
  songsById?: Map<string, Song>;
  defaultSetlist?: { id?: string | null; name?: string | null } | null;
  onChange: (nextMoments: PlanningMoment[]) => void;
  onOpenSetlist?: (setlist: Setlist) => void;
  onUpdateSetlistDirector?: (
    setlistId: string,
    next: { uid: string | null; name: string | null }
  ) => void | Promise<void>;
  compact?: boolean;
}

export const PlanningMomentsEditor: React.FC<PlanningMomentsEditorProps> = ({
  moments,
  momentTypes = PLANNING_MOMENT_TYPE_OPTIONS,
  eventCategory,
  canEdit,
  canEditSetlists = false,
  isSuperAdmin = false,
  onQuickCreateMomentType,
  onOpenManageMomentTypes,
  users,
  availabilitiesForDate,
  setlists = [],
  songsById,
  defaultSetlist,
  onChange,
  onOpenSetlist,
  onUpdateSetlistDirector,
  compact = false
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isAdding, setIsAdding] = useState(false);

  const [draftLabel, setDraftLabel] = useState('');
  const [draftType, setDraftType] = useState<PlanningMomentType>('autre');
  const [draftStartTime, setDraftStartTime] = useState('');
  const [draftDuration, setDraftDuration] = useState('');
  const [draftSpeakerUid, setDraftSpeakerUid] = useState<string | null>(null);
  const [draftSpeakerName, setDraftSpeakerName] = useState<string | null>(null);
  const [draftCustomSpeaker, setDraftCustomSpeaker] = useState(false);
  const [draftTechNotes, setDraftTechNotes] = useState('');
  const [draftSetlistId, setDraftSetlistId] = useState<string>('');

  const orderedMoments = useMemo(() => sanitizePlanningMoments(moments), [moments]);
  const [localMoments, setLocalMoments] = useState<PlanningMoment[]>(orderedMoments);
  const latestMomentsRef = useRef<PlanningMoment[]>(orderedMoments);
  const isDraggingRef = useRef(false);
  const [draggingId, setDraggingId] = useState<string | null>(null);

  const totalMinutes = useMemo(() => computeTotalMomentsDuration(localMoments), [localMoments]);
  const setlistsById = useMemo(() => new Map(setlists.map(s => [s.id, s])), [setlists]);

  useEffect(() => {
    if (isDraggingRef.current) return;
    latestMomentsRef.current = orderedMoments;
    setLocalMoments(orderedMoments);
  }, [orderedMoments]);

  useEffect(() => {
    setEditingId(null);
    setIsAdding(false);
    setDraggingId(null);
    isDraggingRef.current = false;
  }, [compact]);

  const resetForm = () => {
    setDraftLabel('');
    setDraftType('autre');
    setDraftStartTime('');
    setDraftDuration('');
    setDraftSpeakerUid(null);
    setDraftSpeakerName(null);
    setDraftCustomSpeaker(false);
    setDraftTechNotes('');
    setDraftSetlistId('');
  };

  const openAddForm = () => {
    resetForm();
    setEditingId(null);
    setIsAdding(true);
  };

  const openEditForm = (m: PlanningMoment) => {
    const type = normalizePlanningMomentType(m.momentType, m.label);
    setDraftLabel(m.label);
    setDraftType(type);
    setDraftStartTime(m.startTime || '');
    setDraftDuration(
      typeof m.durationMinutes === 'number' && Number.isFinite(m.durationMinutes)
        ? String(m.durationMinutes)
        : ''
    );
    setDraftSpeakerUid(m.speakerUid ?? null);
    setDraftSpeakerName(m.speakerName ?? null);
    setDraftCustomSpeaker(Boolean(m.speakerName && !m.speakerUid));
    setDraftTechNotes(m.techNotes || '');
    setDraftSetlistId(m.setlistId || '');
    setIsAdding(false);
    setEditingId(m.id);
  };

  const handleMomentTypeChange = (nextType: PlanningMomentType) => {
    const prevDefaultLabel = getPlanningMomentTypeLabel(draftType, momentTypes);
    if (!draftLabel.trim() || draftLabel.trim().toLowerCase() === prevDefaultLabel.toLowerCase()) {
      setDraftLabel(getPlanningMomentTypeLabel(nextType, momentTypes));
    }
    setDraftType(nextType);
    if (nextType === 'louange' && !draftSetlistId && defaultSetlist?.id) {
      setDraftSetlistId(defaultSetlist.id);
    }
  };

  const buildMomentFromDraft = (id: string, order: number): PlanningMoment | null => {
    const cleanLabel = draftLabel.trim().slice(0, 120);
    if (!cleanLabel) return null;
    const parsedDur = draftDuration.trim() === '' ? null : Number(draftDuration);
    const validDur =
      parsedDur !== null && Number.isFinite(parsedDur) && parsedDur >= 0
        ? Math.min(1440, Math.round(parsedDur))
        : null;
    const selectedSetlist = draftSetlistId ? setlistsById.get(draftSetlistId) : undefined;
    const resolvedSetlistId =
      draftSetlistId.trim() ||
      null;
    const resolvedSetlistName =
      selectedSetlist?.name ||
      (resolvedSetlistId && defaultSetlist?.id === resolvedSetlistId ? defaultSetlist.name : null) ||
      null;

    return {
      id,
      order,
      label: cleanLabel,
      momentType: draftType,
      ...(draftStartTime.trim() ? { startTime: draftStartTime.trim().slice(0, 20) } : {}),
      ...(validDur !== null ? { durationMinutes: validDur } : {}),
      ...(draftSpeakerUid ? { speakerUid: draftSpeakerUid } : {}),
      ...(draftSpeakerName?.trim() ? { speakerName: draftSpeakerName.trim().slice(0, 120) } : {}),
      ...(draftTechNotes.trim() ? { techNotes: draftTechNotes.trim().slice(0, 1000) } : {}),
      ...(resolvedSetlistId ? { setlistId: resolvedSetlistId } : {}),
      ...(resolvedSetlistName ? { setlistName: resolvedSetlistName } : {})
    };
  };

  const handleCommitForm = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!canEdit || !draftLabel.trim()) return;

    if (isAdding) {
      if (orderedMoments.length >= MAX_PLANNING_MOMENTS) return;
      const newMoment = buildMomentFromDraft(
        `mom_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        orderedMoments.length
      );
      if (!newMoment) return;
      onChange(sanitizePlanningMoments([...orderedMoments, newMoment]));
      setIsAdding(false);
      resetForm();
      return;
    }

    if (editingId) {
      const idx = orderedMoments.findIndex(m => m.id === editingId);
      if (idx === -1) return;
      const updated = buildMomentFromDraft(editingId, idx);
      if (!updated) return;
      const next = orderedMoments.map(m => (m.id === editingId ? updated : m));
      onChange(sanitizePlanningMoments(next));
      setEditingId(null);
      resetForm();
    }
  };

  const handleApplyPreset = () => {
    if (!canEdit) return;
    onChange(buildPresetMomentsForEvent(eventCategory, defaultSetlist));
    setEditingId(null);
    setIsAdding(false);
  };

  const handleReorder = (nextMoments: PlanningMoment[]) => {
    latestMomentsRef.current = nextMoments;
    setLocalMoments(nextMoments);
  };

  const handleDragStart = (momentId: string) => {
    isDraggingRef.current = true;
    setDraggingId(momentId);
  };

  const handleDragEnd = () => {
    isDraggingRef.current = false;
    setDraggingId(null);
    if (!canEdit) return;
    const finalMoments = latestMomentsRef.current;
    if (!hasPlanningMomentsOrderChanged(orderedMoments, finalMoments)) return;
    onChange(applyPlanningMomentsOrder(finalMoments));
  };

  const handleDelete = (id: string) => {
    if (!canEdit) return;
    onChange(sanitizePlanningMoments(orderedMoments.filter(m => m.id !== id)));
    if (editingId === id) {
      setEditingId(null);
      resetForm();
    }
  };

  const renderInlineForm = () => (
    <div
      className={`rounded-xl border border-blue-300/80 dark:border-blue-700/50 bg-[#F8FAFC] dark:bg-[#16161B] space-y-2.5 ${
        compact ? 'p-2.5' : 'p-3.5'
      }`}
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <div>
          <label className="block text-[11px] font-medium text-slate-600 dark:text-gray-400 mb-1">
            Type de Moment
          </label>
          <PlanningMomentTypeSelector
            value={draftType}
            momentTypes={momentTypes}
            onChange={(nextType) => handleMomentTypeChange(nextType)}
            isSuperAdmin={isSuperAdmin}
            onQuickCreateType={onQuickCreateMomentType}
            onOpenManageTypes={onOpenManageMomentTypes}
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-600 dark:text-gray-400 mb-1">
            Libellé *
          </label>
          <input
            type="text"
            value={draftLabel}
            onChange={(e) => setDraftLabel(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && compact) {
                e.preventDefault();
                handleCommitForm();
              }
            }}
            placeholder="ex: Louange, Prédication, Sainte Cène..."
            maxLength={120}
            className={MODAL_INPUT_CLS}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="block text-[11px] font-medium text-slate-600 dark:text-gray-400 mb-1">
            Horaire <span className="text-slate-400 font-normal">(optionnel)</span>
          </label>
          <PlanningTimeSelect
            value={draftStartTime}
            onChange={setDraftStartTime}
            ariaLabel="Horaire du moment"
            className={MODAL_TIME_SELECT_CLS}
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-600 dark:text-gray-400 mb-1">
            Durée (min)
          </label>
          <input
            type="number"
            min={0}
            max={1440}
            value={draftDuration}
            onChange={(e) => setDraftDuration(e.target.value)}
            placeholder="ex: 25"
            className={`${MODAL_INPUT_CLS} tabular-nums`}
          />
        </div>
      </div>

      {!compact && (
        <>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="block text-[11px] font-medium text-slate-600 dark:text-gray-400">
                Responsable / Intervenant
              </label>
              <button
                type="button"
                onClick={() => {
                  setDraftCustomSpeaker(v => !v);
                  setDraftSpeakerUid(null);
                }}
                className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                {draftCustomSpeaker ? 'Choisir un membre' : 'Saisie libre'}
              </button>
            </div>
            {draftCustomSpeaker ? (
              <input
                type="text"
                value={draftSpeakerName || ''}
                onChange={(e) => {
                  setDraftSpeakerUid(null);
                  setDraftSpeakerName(e.target.value);
                }}
                placeholder="Nom de l'intervenant (optionnel)"
                maxLength={120}
                className={MODAL_INPUT_CLS}
              />
            ) : (
              <PlanningLeadMemberSelect
                valueUid={draftSpeakerUid}
                valueName={draftSpeakerName}
                users={users}
                availabilitiesForDate={availabilitiesForDate}
                emptyLabel="Aucun intervenant assigné"
                ariaLabel="Responsable ou intervenant du moment"
                onChange={(next) => {
                  setDraftSpeakerUid(next.uid);
                  setDraftSpeakerName(next.name);
                }}
              />
            )}
          </div>

          {(draftType === 'louange' || setlists.length > 0 || draftSetlistId) && (
            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-gray-400 mb-1">
                Setlist liée <span className="text-slate-400 font-normal">(optionnel)</span>
              </label>
              <select
                value={draftSetlistId}
                onChange={(e) => setDraftSetlistId(e.target.value)}
                className={MODAL_SELECT_CLS}
              >
                <option value="">Aucune setlist liée</option>
                {defaultSetlist?.id && !setlistsById.has(defaultSetlist.id) && (
                  <option value={defaultSetlist.id}>
                    {defaultSetlist.name || 'Setlist principale'}
                  </option>
                )}
                {setlists.map(st => (
                  <option key={st.id} value={st.id}>
                    {st.name}
                    {st.directorName ? ` · Dir. ${st.directorName}` : ''}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-medium text-slate-600 dark:text-gray-400 mb-1">
              Notes de régie / projection
            </label>
            <textarea
              rows={2}
              value={draftTechNotes}
              onChange={(e) => setDraftTechNotes(e.target.value)}
              placeholder="Micros, slides, vidéos, lumières, transitions..."
              maxLength={1000}
              className={MODAL_INPUT_CLS}
            />
          </div>
        </>
      )}

      <div className="flex items-center justify-end gap-1.5 pt-1">
        <button
          type="button"
          onClick={() => {
            setIsAdding(false);
            setEditingId(null);
            resetForm();
          }}
          className="px-2.5 py-1 rounded text-xs font-medium text-slate-600 dark:text-gray-300 hover:bg-slate-200/70 dark:hover:bg-[#23232A] cursor-pointer"
        >
          Annuler
        </button>
        <button
          type="button"
          disabled={!draftLabel.trim()}
          onClick={() => handleCommitForm()}
          className="px-3 py-1 rounded text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-50 cursor-pointer"
        >
          {isAdding ? 'Ajouter' : 'Enregistrer'}
        </button>
      </div>
    </div>
  );

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="min-w-0">
          <div className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-2 tabular-nums">
            <span>
              Déroulé ({orderedMoments.length})
            </span>
            {totalMinutes > 0 && (
              <span className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-500 dark:text-gray-400">
                <Clock className="w-3 h-3" />
                <span>{totalMinutes} min</span>
              </span>
            )}
          </div>
          {!compact && eventCategory && (
            <p className="text-[11px] text-slate-500 dark:text-gray-400 truncate">
              Événement : <span className="font-medium text-slate-700 dark:text-gray-200">{eventCategory}</span>
            </p>
          )}
        </div>

        {canEdit && (
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleApplyPreset}
              title={`Pré-remplir les moments types pour ${eventCategory || 'cet événement'}`}
              className="px-2 py-1 rounded-md border border-slate-200 dark:border-[#2A2A32] bg-white dark:bg-[#19191F] hover:bg-slate-50 dark:hover:bg-[#22222A] text-[11px] font-medium text-slate-700 dark:text-gray-300 inline-flex items-center gap-1 cursor-pointer"
            >
              <Sparkles className="w-3 h-3 text-blue-600 dark:text-blue-400" />
              <span>Modèle type</span>
            </button>
            {!isAdding && orderedMoments.length < MAX_PLANNING_MOMENTS && (
              <button
                type="button"
                onClick={openAddForm}
                className="px-2.5 py-1 rounded-md bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Moment</span>
              </button>
            )}
          </div>
        )}
      </div>

      {isAdding && renderInlineForm()}

      {localMoments.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 dark:border-[#2A2A32] bg-[#F8FAFC]/60 dark:bg-[#16161B]/60 p-4 text-center space-y-2.5">
          <p className="text-xs text-slate-500 dark:text-gray-400">
            Aucun moment structuré pour cet événement.
          </p>
          {canEdit && (
            <div className="flex items-center justify-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={handleApplyPreset}
                className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Pré-remplir ({eventCategory || 'Culte'})</span>
              </button>
              <button
                type="button"
                onClick={openAddForm}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-[#333] bg-white dark:bg-[#1C1C22] text-slate-700 dark:text-gray-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Ajouter manuellement</span>
              </button>
            </div>
          )}
        </div>
      ) : (
        <Reorder.Group
          axis="y"
          as="div"
          values={localMoments}
          onReorder={handleReorder}
          className={`divide-y divide-slate-200/80 dark:divide-[#24242C] border border-slate-200 dark:border-[#25252E] rounded-xl bg-white dark:bg-[#141418] ${
            draggingId ? 'overflow-visible' : 'overflow-hidden'
          }`}
        >
          {localMoments.map((moment, idx) => {
            const mType = normalizePlanningMomentType(moment.momentType, moment.label);
            const isEditingThis = editingId === moment.id;
            const linkedSetlist = moment.setlistId ? setlistsById.get(moment.setlistId) : undefined;
            const linkedSetlistLabel = linkedSetlist?.name || moment.setlistName || null;
            const songLeadsSummary =
              !compact && linkedSetlist && songsById
                ? linkedSetlist.songIds
                    .map(sid => {
                      const song = songsById.get(sid);
                      if (!song) return null;
                      const lead = resolveSetlistSongLead(linkedSetlist, sid);
                      if (!lead.name || lead.isInherited) return null;
                      return `${song.title} (${lead.name})`;
                    })
                    .filter((x): x is string => Boolean(x))
                : [];

            return (
              <SortableMomentRow
                key={moment.id}
                moment={moment}
                idx={idx}
                mType={mType}
                momentTypes={momentTypes}
                compact={compact}
                canEdit={canEdit}
                showHandle={canEdit && localMoments.length > 1}
                canDrag={canEdit && localMoments.length > 1 && editingId === null}
                isDragging={draggingId === moment.id}
                isEditingThis={isEditingThis}
                isAnyEditing={editingId !== null}
                linkedSetlist={linkedSetlist}
                linkedSetlistLabel={linkedSetlistLabel}
                songLeadsSummary={songLeadsSummary}
                users={users}
                availabilitiesForDate={availabilitiesForDate}
                canEditSetlists={canEditSetlists}
                onOpenSetlist={onOpenSetlist}
                onUpdateSetlistDirector={onUpdateSetlistDirector}
                onEdit={() => openEditForm(moment)}
                onDelete={() => handleDelete(moment.id)}
                onDragStart={() => handleDragStart(moment.id)}
                onDragEnd={handleDragEnd}
                renderInlineForm={renderInlineForm}
              />
            );
          })}
        </Reorder.Group>
      )}
    </div>
  );
};

interface SortableMomentRowProps {
  moment: PlanningMoment;
  idx: number;
  mType: PlanningMomentType;
  momentTypes: PlanningMomentTypeOption[];
  compact: boolean;
  canEdit: boolean;
  showHandle: boolean;
  canDrag: boolean;
  isDragging: boolean;
  isEditingThis: boolean;
  isAnyEditing: boolean;
  linkedSetlist?: Setlist;
  linkedSetlistLabel: string | null;
  songLeadsSummary: string[];
  users: UserProfile[];
  availabilitiesForDate: PlanningAvailability[];
  canEditSetlists: boolean;
  onOpenSetlist?: (setlist: Setlist) => void;
  onUpdateSetlistDirector?: (
    setlistId: string,
    next: { uid: string | null; name: string | null }
  ) => void | Promise<void>;
  onEdit: () => void;
  onDelete: () => void;
  onDragStart: () => void;
  onDragEnd: () => void;
  renderInlineForm: () => React.ReactNode;
}

const SortableMomentRow: React.FC<SortableMomentRowProps> = ({
  moment,
  idx,
  mType,
  momentTypes,
  compact,
  canEdit,
  showHandle,
  canDrag,
  isDragging,
  isEditingThis,
  isAnyEditing,
  linkedSetlist,
  linkedSetlistLabel,
  songLeadsSummary,
  users,
  availabilitiesForDate,
  canEditSetlists,
  onOpenSetlist,
  onUpdateSetlistDirector,
  onEdit,
  onDelete,
  onDragStart,
  onDragEnd,
  renderInlineForm
}) => {
  const dragControls = useDragControls();

  return (
    <Reorder.Item
      as="div"
      value={moment}
      dragListener={false}
      dragControls={dragControls}
      layout="position"
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      className={
        isDragging
          ? 'relative z-20 bg-white dark:bg-[#1C1C23] shadow-lg ring-1 ring-blue-500/40 rounded-lg'
          : 'transition-colors'
      }
    >
      {isEditingThis && canEdit ? (
        <div className="p-2.5 bg-[#F8FAFC] dark:bg-[#16161B]">{renderInlineForm()}</div>
      ) : (
        <div className={`${compact ? 'px-2.5 py-2' : 'px-3.5 py-3'} flex items-start justify-between gap-2.5`}>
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
              aria-label={`Réorganiser « ${moment.label} » par glisser-déposer`}
              title={
                isAnyEditing
                  ? 'Terminez la modification pour réorganiser'
                  : 'Glisser pour réorganiser'
              }
              className={`mt-0.5 p-0.5 -ml-1 rounded shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                canDrag
                  ? 'text-slate-300 dark:text-gray-600 hover:text-slate-600 dark:hover:text-gray-300 hover:bg-slate-100 dark:hover:bg-[#23232C] cursor-grab active:cursor-grabbing touch-none'
                  : 'text-slate-200 dark:text-gray-700 opacity-50 cursor-not-allowed'
              }`}
            >
              <GripVertical className="w-3.5 h-3.5" />
            </button>
          )}

          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="w-5 h-5 rounded-md bg-slate-100 dark:bg-[#22222A] text-[11px] font-mono font-bold text-slate-600 dark:text-gray-300 inline-flex items-center justify-center shrink-0 tabular-nums">
                {idx + 1}
              </span>
              <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                {moment.label}
              </span>
              {(() => {
                const meta = getPlanningMomentTypeMeta(mType, momentTypes);
                const cMeta = MOMENT_COLOR_META[meta.color] || MOMENT_COLOR_META.slate;
                return (
                  <span
                    className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold shrink-0 ${cMeta.badgeClass}`}
                  >
                    {meta.label}
                  </span>
                );
              })()}
              {moment.startTime && (
                <span className="text-[11px] font-mono text-slate-600 dark:text-gray-300 tabular-nums">
                  {moment.startTime}
                </span>
              )}
              {typeof moment.durationMinutes === 'number' && moment.durationMinutes > 0 && (
                <span className="text-[11px] text-slate-500 dark:text-gray-400 tabular-nums">
                  {moment.durationMinutes} min
                </span>
              )}
            </div>

            {!compact && (moment.speakerName || moment.techNotes) && (
              <div className="pl-7 space-y-0.5 text-[11px] text-slate-600 dark:text-gray-300">
                {moment.speakerName && (
                  <div className="flex items-center gap-1.5">
                    <Mic2 className="w-3 h-3 text-slate-400 dark:text-gray-500 shrink-0" />
                    <span className="font-medium">{moment.speakerName}</span>
                  </div>
                )}
                {moment.techNotes && (
                  <p className="text-slate-500 dark:text-gray-400 whitespace-pre-wrap">
                    {moment.techNotes}
                  </p>
                )}
              </div>
            )}

            {!compact && (linkedSetlist || linkedSetlistLabel) && (
              <div className="pl-7 pt-1 space-y-1.5">
                <div className="rounded-lg border border-emerald-500/25 bg-emerald-50/60 dark:bg-emerald-950/20 px-2.5 py-2 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5 min-w-0 text-xs font-semibold text-emerald-900 dark:text-emerald-200">
                      <ListMusic className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span className="truncate">{linkedSetlistLabel}</span>
                      {linkedSetlist && (
                        <span className="text-[11px] font-mono text-emerald-700/80 dark:text-emerald-300/80 shrink-0">
                          ({linkedSetlist.songIds.length})
                        </span>
                      )}
                    </div>
                    {linkedSetlist && onOpenSetlist && (
                      <button
                        type="button"
                        onClick={() => onOpenSetlist(linkedSetlist)}
                        className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 hover:underline inline-flex items-center gap-0.5 cursor-pointer shrink-0"
                      >
                        <span>Voir setlist</span>
                        <ArrowUpRight className="w-3 h-3" />
                      </button>
                    )}
                  </div>

                  {linkedSetlist && (
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-[11px] text-slate-600 dark:text-gray-400 inline-flex items-center gap-1">
                        <UserCheck className="w-3 h-3 shrink-0" />
                        <span>Direction :</span>
                      </span>
                      {canEditSetlists && onUpdateSetlistDirector ? (
                        <div className="flex-1 min-w-[160px] max-w-[230px]">
                          <PlanningLeadMemberSelect
                            valueUid={linkedSetlist.directorUid}
                            valueName={linkedSetlist.directorName}
                            users={users}
                            availabilitiesForDate={availabilitiesForDate}
                            emptyLabel="Aucune direction"
                            ariaLabel={`Direction pour ${linkedSetlist.name}`}
                            onChange={(next) =>
                              void onUpdateSetlistDirector(linkedSetlist.id, next)
                            }
                          />
                        </div>
                      ) : (
                        <span className="text-[11px] font-semibold text-slate-800 dark:text-gray-200">
                          {linkedSetlist.directorName?.trim() || 'Non définie'}
                        </span>
                      )}
                    </div>
                  )}

                  {songLeadsSummary.length > 0 && (
                    <div className="text-[11px] text-slate-600 dark:text-gray-400 truncate">
                      Leads spécifiques : {songLeadsSummary.join(' · ')}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {canEdit && (
            <div className="flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                onClick={onEdit}
                title="Modifier"
                aria-label="Modifier le moment"
                className="p-1 rounded text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onDelete}
                title="Supprimer"
                aria-label="Supprimer le moment"
                className="p-1 rounded text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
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

