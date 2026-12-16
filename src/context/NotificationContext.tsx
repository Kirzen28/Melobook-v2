import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { AppNotification, NotificationType } from '../types';

export type ShowNotificationOptions =
  | string
  | { title?: string; message?: string; type?: NotificationType; duration?: number };

export type ShowNotificationFn = (
  messageOrOptions?: ShowNotificationOptions,
  type?: NotificationType,
  duration?: number
) => void;

export interface NotificationActions {
  showNotification: ShowNotificationFn;
  dismissNotification: (id: string) => void;
}

export const buildNotificationItem = (
  messageOrOptions?: ShowNotificationOptions,
  type: NotificationType = 'success',
  duration: number = 2200
): AppNotification => {
  const isString = typeof messageOrOptions === 'string';
  const resolvedType = isString ? type : (messageOrOptions?.type || type);
  const resolvedTitle = isString
    ? messageOrOptions
    : (messageOrOptions?.title || (resolvedType === 'success' ? 'Enregistré' : 'Info'));
  const resolvedMessage = isString ? '' : (messageOrOptions?.message || '');
  const resolvedDuration = isString ? duration : (messageOrOptions?.duration || duration);

  return {
    id: 'notif_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
    title: resolvedTitle,
    message: resolvedMessage,
    type: resolvedType,
    duration: resolvedDuration
  };
};

export const upsertNotificationList = (
  prev: AppNotification[],
  nextNotif: AppNotification
): AppNotification[] => {
  const existingIdx = prev.findIndex(n => n.title === nextNotif.title);
  if (existingIdx !== -1) {
    const copy = [...prev];
    copy[existingIdx] = nextNotif;
    return copy;
  }
  return [...prev.slice(-1), nextNotif];
};

const NotificationStateContext = createContext<AppNotification[] | null>(null);
const NotificationActionsContext = createContext<NotificationActions | null>(null);

export const NotificationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  const dismissNotification = useCallback((id: string) => {
    setNotifications(prev => {
      if (!prev.some(n => n.id === id)) return prev;
      return prev.filter(n => n.id !== id);
    });
  }, []);

  const showNotification = useCallback<ShowNotificationFn>((
    messageOrOptions?: ShowNotificationOptions,
    type: NotificationType = 'success',
    duration: number = 2200
  ) => {
    const newNotif = buildNotificationItem(messageOrOptions, type, duration);
    setNotifications(prev => upsertNotificationList(prev, newNotif));
  }, []);

  const actions = useMemo<NotificationActions>(
    () => ({ showNotification, dismissNotification }),
    [showNotification, dismissNotification]
  );

  return (
    <NotificationActionsContext.Provider value={actions}>
      <NotificationStateContext.Provider value={notifications}>
        {children}
      </NotificationStateContext.Provider>
    </NotificationActionsContext.Provider>
  );
};

export const useNotificationActions = (): NotificationActions => {
  const ctx = useContext(NotificationActionsContext);
  if (!ctx) {
    throw new Error('useNotificationActions must be used within a NotificationProvider');
  }
  return ctx;
};

export const useNotificationState = (): AppNotification[] => {
  const ctx = useContext(NotificationStateContext);
  if (!ctx) {
    throw new Error('useNotificationState must be used within a NotificationProvider');
  }
  return ctx;
};
