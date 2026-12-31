import React from 'react';
import { Mic2, Monitor, Music2 } from 'lucide-react';
import {
  PlanningAssignment,
  PlanningEventType,
  PlanningPole,
  PlanningSlot,
  Setlist
} from '../../types';

export type PlanningSubTab = 'planning' | 'overview' | 'matrix';
export type CalendarScope = 'all' | 'mine';

export interface PlanningTarget {
  id: string;
  title: string;
  date: string;
  hasValidDate: boolean;
  eventType: PlanningEventType;
  parentAssignmentId?: string | null;
  parentTargetId?: string | null;
  parentTitle?: string | null;
  isReadOnlyLinkedRehearsal: boolean;
  setlist?: Setlist;
  assignment?: PlanningAssignment;
  slots: PlanningSlot[];
}

export const MONTH_NAMES_FR = [
  'Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin',
  'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'
];

export const DAY_NAMES_FR = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];

export const POLE_ICONS: Record<PlanningPole, React.FC<{ className?: string }>> = {
  musique: Music2,
  chant: Mic2,
  regie: Monitor
};

export function formatIsoYmd(y: number, mZeroIndexed: number, d: number): string {
  return `${y}-${String(mZeroIndexed + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
