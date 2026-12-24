import React, { useEffect, useState } from 'react';
import { Navigation } from 'lucide-react';
import { PlanningLocation } from '../../../types';
import { buildGoogleMapsDirectionsUrl, buildTimeSelectOptions, resolvePlanningLocationAddress } from '../../../utils/planningUtils';
import { AppSelect, AppSelectOption } from '../../AppSelect';

export const MODAL_TIME_SELECT_CLS =
  'w-full bg-white dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white tabular-nums focus:outline-none focus:border-blue-500 cursor-pointer';
export const MODAL_SELECT_CLS =
  'w-full bg-white dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 cursor-pointer';
export const MODAL_INPUT_CLS =
  'w-full bg-white dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500';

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
            className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/30 text-blue-700 dark:text-blue-300 transition-colors cursor-pointer"
          >
            {locations.length === 0 ? '+ Ajouter un lieu par défaut' : 'Gérer les lieux'}
          </button>
        </div>
      )}
    </div>
  );
};
