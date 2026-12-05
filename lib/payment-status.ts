import type { StatusBayar } from '@/lib/types';

type PaymentStatusInput = {
  statusBayar?: unknown;
  batasBayar?: Date | string | null;
};

export const PAYMENT_STATUS_META: Record<
  StatusBayar,
  { label: string; className: string }
> = {
  belum_dibayar: {
    label: 'Belum dibayar',
    className: 'bg-red-100 text-red-800',
  },
  menunggu_verifikasi: {
    label: 'Menunggu verifikasi',
    className: 'bg-amber-100 text-amber-800',
  },
  lunas: {
    label: 'Lunas',
    className: 'bg-emerald-100 text-emerald-800',
  },
  ditolak: {
    label: 'Ditolak',
    className: 'bg-red-800 text-white',
  },
  kedaluwarsa: {
    label: 'Kedaluwarsa',
    className: 'bg-stone-100 text-stone-700',
  },
};

export function normalisasiStatusBayar(
  order: PaymentStatusInput,
  now: Date = new Date()
): StatusBayar {
  const raw =
    typeof order.statusBayar === 'string'
      ? order.statusBayar.trim().toLowerCase().replace(/[\s-]+/g, '_')
      : '';

  let status: StatusBayar;
  if (
    ['belum_dibayar', 'belum_bayar', 'unpaid', 'menunggu_pembayaran'].includes(raw)
  ) {
    status = 'belum_dibayar';
  } else if (
    [
      'menunggu_verifikasi',
      'menunggu_konfirmasi',
      'pending',
      'pending_verification',
    ].includes(raw)
  ) {
    status = 'menunggu_verifikasi';
  } else if (['lunas', 'paid'].includes(raw)) {
    status = 'lunas';
  } else if (['ditolak', 'rejected'].includes(raw)) {
    status = 'ditolak';
  } else if (['kedaluwarsa', 'kadaluarsa', 'expired'].includes(raw)) {
    status = 'kedaluwarsa';
  } else {
    status = 'belum_dibayar';
  }

  if (status !== 'belum_dibayar' || !order.batasBayar) return status;
  const batasBayar = new Date(order.batasBayar);
  return !Number.isNaN(batasBayar.getTime()) && batasBayar <= now
    ? 'kedaluwarsa'
    : status;
}

export function isBelumLunas(status: StatusBayar): boolean {
  return status !== 'lunas';
}
