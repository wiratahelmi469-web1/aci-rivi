'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import { AlertCircle, CheckCircle2, Clock, Maximize2, Utensils, X } from 'lucide-react';
import Link from 'next/link';
import { ToppingImage } from '@/components/ToppingImage';
import { OrderDetailModal } from '@/components/OrderDetailModal';
import { ErrorRetryCard, OrderListSkeleton } from '@/components/Skeletons';
import { playNewOrderChime } from '@/lib/sound';
import {
  advanceOrderStatus,
  getStaffOrders,
  subscribeDataChanges,
} from '@/lib/storage';
import {
  konfirmasiPembayaranPegawai,
  tolakPembayaranPegawai,
} from '@/lib/payment';
import { isBelumLunas, normalisasiStatusBayar, PAYMENT_STATUS_META } from '@/lib/payment-status';
import { formatRupiah, formatTanggalJamWib, getPickupSortMinutes } from '@/lib/time';
import type { Order, StatusBayar, StatusPesanan } from '@/lib/types';

type OrderTab = StatusPesanan | 'Kedaluwarsa' | 'Ditolak';

const STATUS_TABS: OrderTab[] = [
  'Baru',
  'Sedang Dibuat',
  'Siap Diambil',
  'Selesai',
  'Kedaluwarsa',
  'Ditolak',
];

const NEXT_STATUS_ACTION: Record<
  Exclude<StatusPesanan, 'Selesai'>,
  { label: string; next: StatusPesanan }
> = {
  Baru: { label: 'Mulai Buat', next: 'Sedang Dibuat' },
  'Sedang Dibuat': { label: 'Tandai Siap Diambil', next: 'Siap Diambil' },
  'Siap Diambil': { label: 'Selesai', next: 'Selesai' },
};

type PaymentFilter =
  | Exclude<StatusBayar, 'kedaluwarsa' | 'ditolak'>
  | 'belum_lunas'
  | 'semua';

const PAYMENT_FILTERS: Array<{ value: PaymentFilter; label: string }> = [
  { value: 'semua', label: 'Semua pembayaran' },
  { value: 'belum_lunas', label: 'Belum lunas' },
  { value: 'belum_dibayar', label: 'Belum dibayar' },
  { value: 'menunggu_verifikasi', label: 'Menunggu verifikasi' },
  { value: 'lunas', label: 'Lunas' },
];

export function PesananMasukView() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [activeTab, setActiveTab] = useState<OrderTab>('Baru');
  const [paymentFilter, setPaymentFilter] = useState<PaymentFilter>('semua');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [proofOrder, setProofOrder] = useState<Order | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [savingId, setSavingId] = useState<string | null>(null);
  const [actionErrors, setActionErrors] = useState<Record<string, string>>({});
  const knownBaruIdsRef = useRef<Set<string> | null>(null);

  const sync = useCallback(() => {
    try {
      const staffOrders = getStaffOrders();
      setOrders(staffOrders);
      setLoadError(false);

      const currentBaruIds = new Set(
        staffOrders
          .filter(
            (o) =>
              o.statusPesanan === 'Baru' &&
              normalisasiStatusBayar(o) !== 'kedaluwarsa' &&
              normalisasiStatusBayar(o) !== 'ditolak' &&
              (normalisasiStatusBayar(o) === 'lunas' || o.sumber === 'Prasmanan')
          )
          .map((o) => o.id)
      );

      if (knownBaruIdsRef.current !== null) {
        let hasNew = false;
        for (const id of currentBaruIds) {
          if (!knownBaruIdsRef.current.has(id)) {
            hasNew = true;
            break;
          }
        }
        if (hasNew) {
          playNewOrderChime();
        }
      }
      knownBaruIdsRef.current = currentBaruIds;
    } catch {
      setLoadError(true);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const initTimer = window.setTimeout(sync, 0);
    const unsubscribe = subscribeDataChanges(sync);
    const interval = window.setInterval(sync, 3000);

    return () => {
      window.clearTimeout(initTimer);
      unsubscribe();
      window.clearInterval(interval);
    };
  }, [sync]);

  const counts = useMemo(() => {
    const map: Record<OrderTab, number> = {
      Baru: 0,
      'Sedang Dibuat': 0,
      'Siap Diambil': 0,
      Selesai: 0,
      Kedaluwarsa: 0,
      Ditolak: 0,
    };
    for (const o of orders) {
      const paymentStatus = normalisasiStatusBayar(o);
      if (paymentStatus === 'kedaluwarsa') {
        map.Kedaluwarsa += 1;
      } else if (paymentStatus === 'ditolak') {
        map.Ditolak += 1;
      } else {
        map[o.statusPesanan] += 1;
      }
    }
    return map;
  }, [orders]);

  const filteredOrders = useMemo(() => {
    return orders
      .filter((o) =>
        activeTab === 'Kedaluwarsa' || activeTab === 'Ditolak'
          ? normalisasiStatusBayar(o) ===
            (activeTab === 'Kedaluwarsa' ? 'kedaluwarsa' : 'ditolak')
          : o.statusPesanan === activeTab &&
            !['kedaluwarsa', 'ditolak'].includes(normalisasiStatusBayar(o))
      )
      .filter((o) => {
        const status = normalisasiStatusBayar(o);
        if (paymentFilter === 'semua') return true;
        if (paymentFilter === 'belum_lunas') return isBelumLunas(status);
        return status === paymentFilter;
      })
      .sort((a, b) => {
        if (
          activeTab === 'Selesai' ||
          activeTab === 'Kedaluwarsa' ||
          activeTab === 'Ditolak'
        ) {
          return Date.parse(b.waktuDibuat) - Date.parse(a.waktuDibuat);
        }
        const diff = getPickupSortMinutes(a) - getPickupSortMinutes(b);
        if (diff !== 0) return diff;
        return Date.parse(a.waktuDibuat) - Date.parse(b.waktuDibuat);
      });
  }, [orders, activeTab, paymentFilter]);

  const applyUpdatedOrder = (updatedOrder: Order) => {
    setOrders((current) =>
      current.map((order) => (order.id === updatedOrder.id ? updatedOrder : order))
    );
    setSelectedOrder((current) =>
      current?.id === updatedOrder.id ? updatedOrder : current
    );
  };

  const handleConfirmPayment = async (order: Order) => {
    if (savingId) return;
    const total = formatRupiah(order.totalHarga);
    if (
      !window.confirm(
        `Tandai pesanan ${order.nomorPesanan} sebesar ${total} sebagai lunas setelah mengecek mutasi?`
      )
    ) {
      return;
    }

    setSavingId(order.id);
    setActionErrors((current) => ({ ...current, [order.id]: '' }));
    try {
      const result = await konfirmasiPembayaranPegawai(order.id);
      if (!result.sukses) {
        setActionErrors((current) => ({ ...current, [order.id]: result.pesan }));
        return;
      }
      applyUpdatedOrder(result.order);
    } catch {
      setActionErrors((current) => ({
        ...current,
        [order.id]: 'Gagal menyimpan verifikasi. Coba lagi.',
      }));
    } finally {
      setSavingId(null);
    }
  };

  const handleRejectPayment = async (orderId: string) => {
    if (savingId) return;
    const reason = rejectReason.trim();
    if (!reason) {
      setActionErrors((current) => ({
        ...current,
        [orderId]: 'Alasan penolakan wajib diisi.',
      }));
      return;
    }

    setSavingId(orderId);
    setActionErrors((current) => ({ ...current, [orderId]: '' }));
    try {
      const result = await tolakPembayaranPegawai(orderId, reason);
      if (!result.sukses) {
        setActionErrors((current) => ({ ...current, [orderId]: result.pesan }));
        return;
      }
      applyUpdatedOrder(result.order);
      setRejectingId(null);
      setRejectReason('');
    } catch {
      setActionErrors((current) => ({
        ...current,
        [orderId]: 'Gagal menyimpan penolakan. Coba lagi.',
      }));
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Tab Filter Status */}
      <div className="grid grid-cols-2 gap-2 rounded-2xl bg-stone-200/70 p-1.5 sm:grid-cols-3 lg:grid-cols-6">
        {STATUS_TABS.map((tab) => {
          const isActive = activeTab === tab;
          return (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold transition-all whitespace-nowrap ${
                isActive
                  ? 'bg-white text-stone-900 shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              <span className="truncate">{tab}</span>
              <span
                className={`font-mono text-xs tabular-nums ${
                  isActive ? 'text-red-600' : 'text-stone-500'
                }`}
              >
                ({counts[tab]})
              </span>
            </button>
          );
        })}
      </div>

      <label className="flex flex-col gap-1.5 text-sm font-semibold text-stone-700 sm:flex-row sm:items-center">
        <span>Filter status pembayaran</span>
        <select
          value={paymentFilter}
          onChange={(event) => setPaymentFilter(event.target.value as PaymentFilter)}
          className="min-h-11 rounded-xl border border-stone-300 bg-white px-3 text-sm"
        >
          {PAYMENT_FILTERS.map((filter) => (
            <option key={filter.value} value={filter.value}>{filter.label}</option>
          ))}
        </select>
        <span className="font-normal text-stone-500">
          {filteredOrders.length} pesanan
        </span>
      </label>

      {/* Daftar Kartu Pesanan */}
      {isLoading ? (
        <OrderListSkeleton count={4} />
      ) : loadError ? (
        <ErrorRetryCard message="Gagal memuat" onRetry={sync} />
      ) : filteredOrders.length === 0 ? (
        <div className="rounded-3xl border border-stone-200 bg-white p-10 text-center">
          <Utensils
            className="mx-auto h-10 w-10 text-stone-300"
            aria-hidden="true"
          />
          <p className="mt-3 text-base font-semibold text-stone-700">
            Tidak ada pesanan dengan status pembayaran ini
          </p>
          <p className="mt-1 text-sm text-stone-500">
            Filter pembayaran dan tab &ldquo;{activeTab}&rdquo; tidak memiliki hasil.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filteredOrders.map((order) => {
            const paymentStatus = normalisasiStatusBayar(order);
            const paid = paymentStatus === 'lunas';
            const blocked = isBelumLunas(paymentStatus);
            const canReject =
              order.sumber !== 'Prasmanan' &&
              (paymentStatus === 'belum_dibayar' ||
                paymentStatus === 'menunggu_verifikasi');
            const excludedFromProcessing =
              paymentStatus === 'kedaluwarsa' || paymentStatus === 'ditolak';
            const action =
              !excludedFromProcessing && order.statusPesanan !== 'Selesai'
                ? NEXT_STATUS_ACTION[order.statusPesanan]
                : null;
            const isRejecting = rejectingId === order.id;
            const errorText = actionErrors[order.id];

            return (
              <div
                key={order.id}
                role="button"
                tabIndex={0}
                onClick={() => setSelectedOrder(order)}
                onKeyDown={(e) => {
                  if (e.target !== e.currentTarget) return;
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedOrder(order);
                  }
                }}
                className={`flex cursor-pointer flex-col justify-between rounded-3xl border bg-white p-5 transition-colors hover:border-orange-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 ${
                  order.statusPesanan === 'Baru' && !excludedFromProcessing
                    ? 'border-red-300'
                    : 'border-stone-200'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-2xl font-bold text-red-600 tabular-nums">
                          {order.nomorPesanan}
                        </span>
                        {order.statusPesanan === 'Baru' &&
                          !excludedFromProcessing && (
                          <span className="rounded-md bg-red-600 px-2 py-0.5 text-[11px] font-bold tracking-wide text-white">
                            BARU
                          </span>
                        )}
                      </div>
                      <h3 className="mt-1 text-lg font-bold text-stone-900">
                        {order.nama}
                      </h3>
                      <span className={`mt-1 inline-flex rounded-full px-2.5 py-1 text-[11px] font-extrabold ${PAYMENT_STATUS_META[paymentStatus].className}`}>
                        Pembayaran: {PAYMENT_STATUS_META[paymentStatus].label}
                      </span>
                    </div>

                    <div className="text-right text-xs text-stone-600">
                      <p className="font-semibold text-stone-900">
                        {order.sumber}
                      </p>
                      <p className="mt-0.5 inline-flex items-center gap-1 font-medium text-orange-700">
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {order.waktuAmbil === 'Langsung'
                            ? 'Langsung'
                            : `${order.waktuAmbil} WIB`}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 border-t border-stone-100 pt-3">
                    <p className="text-xs font-semibold text-stone-500">
                      Topping ({order.daftarTopping.reduce((sum, item) => sum + (item.quantity ?? 1), 0)})
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {order.daftarTopping.map((item) => (
                        <span key={item.id} className="inline-flex items-center gap-1.5 rounded-lg bg-stone-100 py-1 pl-1 pr-2 text-xs font-medium text-stone-800">
                          <ToppingImage
                            src={item.imageUrl}
                            alt={item.nama}
                            sizes="24px"
                            className="h-6 w-6 shrink-0"
                            roundedClassName="rounded-md"
                          />
                          {item.nama} x{item.quantity ?? 1}
                        </span>
                      ))}
                    </div>
                  </div>

                  {order.catatan && (
                    <div className="mt-3 rounded-xl bg-orange-50/70 px-3 py-2 text-sm text-stone-800">
                      <span className="font-semibold text-orange-800">
                        Catatan:{' '}
                      </span>
                      {order.catatan}
                    </div>
                  )}

                  <p className="mt-3 font-mono text-lg font-bold text-stone-900 tabular-nums">
                    Total {formatRupiah(order.totalHarga)}
                  </p>
                  {blocked && (
                    <p className="mt-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-800">
                      Belum bisa diserahkan: pembayaran belum lunas.
                    </p>
                  )}
                  {paymentStatus === 'lunas' && (
                    <p className="mt-2 text-xs font-semibold text-emerald-800">
                      {order.paymentVerifiedAt
                        ? `Lunas, diverifikasi oleh pegawai (sesi ${order.paymentVerifiedBy ?? '-'}) pada ${formatTanggalJamWib(order.paymentVerifiedAt)}.`
                        : 'Lunas; riwayat verifikasi tidak tersedia untuk pesanan lama.'}
                    </p>
                  )}
                  {paymentStatus === 'ditolak' && order.alasanPenolakan && (
                    <p className="mt-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-800">
                      Alasan penolakan: {order.alasanPenolakan}
                    </p>
                  )}
                  {order.buktiBayar && (
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        setProofOrder(order);
                      }}
                      className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-xl border border-stone-300 bg-white px-3 text-sm font-bold text-stone-700 hover:bg-stone-50"
                    >
                      <Maximize2 className="h-4 w-4" aria-hidden="true" />
                      Lihat Bukti · {formatRupiah(order.totalHarga)}
                    </button>
                  )}
                  {errorText && (
                    <p role="alert" className="mt-3 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-700">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                      {errorText}
                    </p>
                  )}
                </div>

                <div className="mt-5 space-y-3 border-t border-stone-100 pt-4">
                  {(paymentStatus === 'belum_dibayar' ||
                    paymentStatus === 'menunggu_verifikasi') && (
                    <div className="space-y-2">
                      {isRejecting ? (
                        <div
                          className="space-y-2"
                          onClick={(event) => event.stopPropagation()}
                        >
                          <label
                            htmlFor={`reject-reason-${order.id}`}
                            className="text-xs font-bold text-stone-800"
                          >
                            Alasan penolakan
                          </label>
                          <input
                            id={`reject-reason-${order.id}`}
                            type="text"
                            maxLength={200}
                            value={rejectReason}
                            onChange={(event) => setRejectReason(event.target.value)}
                            onClick={(event) => event.stopPropagation()}
                            placeholder="Contoh: Nominal tidak sesuai"
                            className="min-h-11 w-full rounded-xl border border-stone-300 px-3 text-sm"
                          />
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              disabled={savingId === order.id}
                              onClick={(event) => {
                                event.stopPropagation();
                                void handleRejectPayment(order.id);
                              }}
                              className="min-h-11 flex-1 rounded-xl bg-red-700 px-3 text-sm font-bold text-white disabled:opacity-60"
                            >
                              {savingId === order.id ? 'Menyimpan...' : 'Kirim Penolakan'}
                            </button>
                            <button
                              type="button"
                              onClick={(event) => {
                                event.stopPropagation();
                                setRejectingId(null);
                                setRejectReason('');
                              }}
                              className="min-h-11 rounded-xl border border-stone-300 px-3 text-sm font-bold text-stone-700"
                            >
                              Batal
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-col gap-2 min-[420px]:flex-row">
                          <button
                            type="button"
                            disabled={savingId === order.id}
                            onClick={(event) => {
                              event.stopPropagation();
                              void handleConfirmPayment(order);
                            }}
                            className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-sm font-bold text-white hover:bg-emerald-700 disabled:cursor-wait disabled:opacity-60"
                          >
                            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                            {savingId === order.id ? 'Menyimpan...' : 'Tandai Lunas'}
                          </button>
                          {canReject && (
                            <button
                              type="button"
                              disabled={savingId === order.id}
                              onClick={(event) => {
                                event.stopPropagation();
                                setRejectingId(order.id);
                                setRejectReason('');
                                setActionErrors((current) => ({ ...current, [order.id]: '' }));
                              }}
                              className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl border border-red-200 bg-red-50 px-3 text-sm font-bold text-red-700 hover:bg-red-100 disabled:opacity-60"
                            >
                              Tolak
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex flex-col gap-2 min-[420px]:flex-row min-[420px]:items-center min-[420px]:justify-between">
                    <span className="text-xs font-medium text-stone-500">
                      Ketuk kartu untuk detail
                    </span>
                    <div className="flex flex-wrap gap-2">
                      <Link
                        href={`/pegawai/struk/${encodeURIComponent(order.id)}`}
                        target="_blank"
                        onClick={(event) => event.stopPropagation()}
                        className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-xl border border-stone-300 bg-white px-3 text-sm font-bold text-stone-700 hover:bg-stone-50"
                      >
                        Cetak Struk
                      </Link>
                      {action && (
                        <button
                          type="button"
                          disabled={!paid || savingId === order.id}
                          onClick={(event) => {
                            event.stopPropagation();
                            advanceOrderStatus(order.id, action.next);
                          }}
                          className="min-h-[44px] flex-1 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:bg-stone-300 disabled:text-stone-600 whitespace-nowrap"
                        >
                          {action.label}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <OrderDetailModal
        order={selectedOrder}
        onClose={() => setSelectedOrder(null)}
      />

      {proofOrder?.buktiBayar && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Bukti pembayaran ${proofOrder.nomorPesanan}`}
          onClick={() => setProofOrder(null)}
        >
          <div
            className="relative w-full max-w-2xl rounded-3xl bg-white p-4"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setProofOrder(null)}
              aria-label="Tutup bukti pembayaran"
              className="absolute right-3 top-3 flex h-10 w-10 items-center justify-center rounded-xl bg-stone-100 text-stone-700"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
            <h2 className="pr-12 text-lg font-bold text-stone-900">
              Bukti pembayaran · {proofOrder.nomorPesanan}
            </h2>
            <p className="mt-1 font-mono text-lg font-bold text-red-700">
              Total pesanan: {formatRupiah(proofOrder.totalHarga)}
            </p>
            <Image
              src={proofOrder.buktiBayar}
              alt={`Bukti pembayaran ${proofOrder.nomorPesanan}`}
              width={1400}
              height={1100}
              sizes="(max-width: 768px) 90vw, 700px"
              unoptimized
              className="mt-4 max-h-[75vh] w-full rounded-2xl object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}
