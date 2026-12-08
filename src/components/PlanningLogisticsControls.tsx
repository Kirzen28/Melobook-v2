import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Edit3, MapPin, Navigation, Plus, RotateCcw, ShieldCheck, Trash2, X } from 'lucide-react';
import { PlanningAvailability, PlanningLocation, UserProfile } from '../types';
import {
  MAX_PLANNING_EVENT_TYPES,
  buildGoogleMapsDirectionsUrl,
  buildTimeSelectOptions,
  formatMemberLeadOptionLabel,
  normalizePlanningTimeFromEight,
  resolvePlanningLocationAddress,
  sortMembersByAvailability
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
  isSuperAdmin?: boolean;
  onOpenManageTypes?: () => void;
  selectClassName?: string;
  ariaLabel?: string;
  allowEmpty?: boolean;
}

export const PlanningEventTypeSelector: React.FC<PlanningEventTypeSelectorProps> = ({
  value,
  eventTypes,
  onChange,
  isSuperAdmin = false,
  onOpenManageTypes,
  selectClassName,
  ariaLabel = "Type d'événement",
  allowEmpty = false
}) => {
  const trimmed = value.trim();
  const hasUnknownValue = Boolean(
    trimmed && !eventTypes.some(t => t.toLowerCase() === trimmed.toLowerCase())
  );
  const baseSelectCls =
    selectClassName ||
    'w-full bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 cursor-pointer';

  return (
    <div className="space-y-1">
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={ariaLabel}
        className={baseSelectCls}
      >
        {(allowEmpty || !value) && (
          <option value="">— Choisir un type —</option>
        )}
        {hasUnknownValue && (
          <option value={value}>{value}</option>
        )}
        {eventTypes.map(typeLabel => (
          <option key={typeLabel} value={typeLabel}>
            {typeLabel}
          </option>
        ))}
      </select>

      {isSuperAdmin && onOpenManageTypes && (
        <div className="flex items-center justify-end pt-0.5">
          <SuperAdminEditBadgeButton
            isSuperAdmin={isSuperAdmin}
            onClick={onOpenManageTypes}
            label="Admin Suprême · Gérer les types"
            title="Modifier la liste globale des types d’événements (Admin Suprême)"
          />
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

  const handleAdd = async (e: React.FormEvent) => {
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

  const handleSaveRename = async (idx: number) => {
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

  const handleDelete = async (idx: number) => {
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

              <form onSubmit={handleAdd} className="flex items-center gap-2">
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
                                void handleSaveRename(idx);
                              }
                            }}
                            className={`flex-1 ${MODAL_INPUT_CLS}`}
                          />
                          <button
                            type="button"
                            disabled={isSaving || !editingValue.trim()}
                            onClick={() => void handleSaveRename(idx)}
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
                                  void handleDelete(idx);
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
