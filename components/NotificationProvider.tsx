'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import { usePathname } from 'next/navigation';
import { useCustomerAuth } from '@/components/AuthProvider';
import { updateNotificationTitle } from '@/lib/notification-title';

interface NotificationValues {
  chat: number;
  pesanan: number;
}

interface NotificationCounts extends NotificationValues {
  refreshNotifications: () => Promise<void>;
}

const NotificationContext = createContext<NotificationCounts>({
  chat: 0,
  pesanan: 0,
  refreshNotifications: async () => {},
});

export function useNotifications() {
  return useContext(NotificationContext);
}

export function NotificationProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, authReady } = useCustomerAuth();
  const pathname = usePathname();
  const [counts, setCounts] = useState<NotificationValues>({
    chat: 0,
    pesanan: 0,
  });
  const shouldPoll = Boolean(user) || pathname.startsWith('/pegawai');
  const active = authReady && shouldPoll;
  const visibleCounts = active ? counts : { chat: 0, pesanan: 0 };

  const refresh = useCallback(async () => {
    try {
      const response = await fetch('/api/notifications/unread', {
        headers: pathname.startsWith('/pegawai')
          ? { 'X-Requested-With': 'XMLHttpRequest' }
          : undefined,
        cache: 'no-store',
      });
      if (response.status === 401) {
        setCounts({ chat: 0, pesanan: 0 });
        return;
      }
      if (!response.ok) return;
      const data = (await response.json()) as Partial<NotificationValues>;
      setCounts({
        chat:
          typeof data.chat === 'number' && Number.isFinite(data.chat)
            ? data.chat
            : 0,
        pesanan:
          typeof data.pesanan === 'number' && Number.isFinite(data.pesanan)
            ? data.pesanan
            : 0,
      });
    } catch {
      // Keep the most recent counts when the network is unavailable.
    }
  }, [pathname]);

  useEffect(() => {
    updateNotificationTitle('chat', visibleCounts.chat);
    updateNotificationTitle('orders', visibleCounts.pesanan);
  }, [pathname, visibleCounts.chat, visibleCounts.pesanan]);

  useEffect(() => {
    if (!active) return;

    let timer: number | undefined;
    const schedule = () => {
      if (timer !== undefined) window.clearInterval(timer);
      if (document.visibilityState === 'visible') {
        void refresh();
        timer = window.setInterval(() => void refresh(), 12_000);
      }
    };

    schedule();
    document.addEventListener('visibilitychange', schedule);
    return () => {
      if (timer !== undefined) window.clearInterval(timer);
      document.removeEventListener('visibilitychange', schedule);
    };
  }, [active, refresh]);

  return (
    <NotificationContext.Provider
      value={{ ...visibleCounts, refreshNotifications: refresh }}
    >
      {children}
    </NotificationContext.Provider>
  );
}
