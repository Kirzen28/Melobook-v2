import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  Edit3,
  MapPin,
  Plus,
  Trash2,
  X
} from 'lucide-react';
import { PlanningLocation } from '../../../types';
import { normalizePlanningTimeFromEight } from '../../../utils/planningUtils';
import { MODAL_BACKDROP_MOTION, MODAL_PANEL_MOTION } from '../../../utils/motionPresets';
import { useEscapeKey } from '../../../utils/useEscapeKey';
import {
  MODAL_INPUT_CLS,
  MODAL_SELECT_CLS,
  MODAL_TIME_SELECT_CLS,
  PlanningDirectionsLink,
  PlanningLocationSelector,
  PlanningTimeSelect
} from './PlanningLocationControls';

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
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setEditingId(null);
      setConfirmDeleteId(null);
      setError(null);
    }
  }, [isOpen]);

  useEscapeKey(isOpen, () => {
    if (editingId !== null) {
      setEditingId(null);
      return;
    }
    onClose();
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageLocations || !newName.trim() || isSubmitting) return;
    setIsSubmitting(true);
    setError(null);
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
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible d'ajouter ce lieu.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent, id: string) => {
    e.preventDefault();
    if (!canManageLocations || !editName.trim()) return;
    setError(null);
    try {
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
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de mettre à jour ce lieu.');
    }
  };

  const handleDeleteLoc = async (id: string) => {
    setError(null);
    try {
      await onDeleteLocation(id);
      setConfirmDeleteId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de supprimer ce lieu.');
    }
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
          role="dialog"
          aria-modal="true"
          aria-label="Bibliothèque des lieux"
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
              {error && (
                <div className="px-3 py-2 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2">
                  <span>{error}</span>
                  <button type="button" onClick={() => setError(null)} aria-label="Fermer l'erreur" className="cursor-pointer">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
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
                                    void handleDeleteLoc(loc.id);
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
