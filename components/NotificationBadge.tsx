'use client';

import { useEffect, useRef, useState } from 'react';

export function NotificationBadge({
  count,
  ariaLabel,
}: {
  count: number;
  ariaLabel?: string;
}) {
  const previousCount = useRef(count);
  const [animate, setAnimate] = useState(false);

  useEffect(() => {
    if (previousCount.current === count) return;
    previousCount.current = count;
    setAnimate(true);
    const timer = window.setTimeout(() => setAnimate(false), 450);
    return () => window.clearTimeout(timer);
  }, [count]);

  if (count < 1) return null;

  const label = ariaLabel ?? `${count} pesan belum dibaca`;
  return (
    <span
      role="status"
      aria-label={label}
      aria-live="polite"
      aria-atomic="true"
      className={`absolute -right-2 -top-1 inline-flex min-h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] leading-none font-extrabold text-white shadow-sm ${
        animate ? 'notification-badge-pop' : ''
      }`}
    >
      {count > 99 ? '99+' : count}
    </span>
  );
}
