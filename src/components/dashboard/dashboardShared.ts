import { DEFAULT_DASHBOARD_LAYOUT, DashboardBlockConfig, DashboardBlockHeight, DashboardBlockId, DashboardBlockWidth, sanitizeDashboardLayout } from '../../utils/dashboardUtils';
import { isValidIsoDate } from '../../utils/planningUtils';
import { safeStorageGet } from '../../utils/safeStorage';

export function getDaysUntilLabel(targetIso: string, todayIso: string): string {
  if (!isValidIsoDate(targetIso) || !isValidIsoDate(todayIso)) return '';
  if (targetIso === todayIso) return "Aujourd'hui";
  const t1 = Date.parse(`${todayIso}T00:00:00Z`);
  const t2 = Date.parse(`${targetIso}T00:00:00Z`);
  const diff = Math.round((t2 - t1) / 86_400_000);
  if (diff === 1) return 'Demain';
  if (diff > 1) return `Dans ${diff} j`;
  return `Il y a ${Math.abs(diff)} j`;
}

export const BLOCK_LABELS: Record<DashboardBlockId, string> = {
  services: 'Prochains services',
  availabilities: 'Disponibilités',
  songs: 'Chants à répéter',
  notifications: 'Notifications',
  team: 'Mon équipe',
  profile: 'Mon profil'
};

export const WIDTH_CLASS_MAP: Record<DashboardBlockWidth, string> = {
  sm: 'lg:col-span-4',
  md: 'lg:col-span-6',
  lg: 'lg:col-span-8',
  full: 'lg:col-span-12'
};

export const WIDTH_LABELS: Record<DashboardBlockWidth, string> = {
  sm: '1/3',
  md: '1/2',
  lg: '2/3',
  full: '100%'
};

export const HEIGHT_CLASS_MAP: Record<DashboardBlockHeight, string> = {
  compact: 'lg:h-[280px] lg:overflow-y-auto',
  normal: 'lg:h-[420px] lg:overflow-y-auto',
  tall: 'lg:h-[600px] lg:overflow-y-auto'
};

export const HEIGHT_LABELS: Record<DashboardBlockHeight, string> = {
  compact: 'Compact',
  normal: 'Normal',
  tall: 'Grand'
};

export type ResizeCorner = 'nw' | 'ne' | 'sw' | 'se';

export interface ActiveResizeState {
  blockId: DashboardBlockId;
  corner: ResizeCorner;
  startX: number;
  startY: number;
  startWidthPx: number;
  startHeightPx: number;
  containerWidthPx: number;
  previewWidth: DashboardBlockWidth;
  previewHeight: DashboardBlockHeight;
}

export function readSavedDashboardLayout(storageKey: string): DashboardBlockConfig[] {
  try {
    const raw = safeStorageGet(storageKey);
    if (!raw) return DEFAULT_DASHBOARD_LAYOUT.map((b) => ({ ...b }));
    return sanitizeDashboardLayout(JSON.parse(raw));
  } catch {
    return DEFAULT_DASHBOARD_LAYOUT.map((b) => ({ ...b }));
  }
}
