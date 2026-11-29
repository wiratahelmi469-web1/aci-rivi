'use client';

const counts = { chat: 0, orders: 0 };
let baseTitle = '';
let renderedTitle = '';

export function updateNotificationTitle(
  source: keyof typeof counts,
  count: number
) {
  if (typeof document === 'undefined') return;

  if (!baseTitle || document.title !== renderedTitle) {
    baseTitle = document.title.replace(/^\(\d+\)\s*/, '');
  }
  counts[source] = count;
  const total = counts.chat + counts.orders;
  renderedTitle = total > 0 ? `(${total}) ${baseTitle}` : baseTitle;
  document.title = renderedTitle;
}
