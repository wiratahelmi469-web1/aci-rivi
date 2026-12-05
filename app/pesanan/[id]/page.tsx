'use client';

import Image from 'next/image';
import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, XCircle } from 'lucide-react';
import { useCustomerAuth } from '@/components/AuthProvider';
import { CustomerHeader } from '@/components/CustomerHeader';
import { OrderStatusTracker } from '@/components/OrderStatusTracker';
import { PaymentQrisSection } from '@/components/PaymentQrisSection';
import { LokasiAmbil } from '@/components/LokasiAmbil';
import { ErrorRetryCard, OrderDetailSkeleton } from '@/components/Skeletons';
import { formatRupiah } from '@/lib/time';
import { normalisasiStatusBayar } from '@/lib/payment-status';
import type { Order } from '@/lib/types';

function PesananDetailContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { user, authReady } = useCustomerAuth();

  const [order, setOrder] = useState<Order | null | undefined>(undefined);
  const [loadError, setLoadError] = useState(false);
  const [justPaidBanner, setJustPaidBanner] = useState(false);
  const prevStatusRef = useRef<Order['statusBayar'] | null>(null);

  useEffect(() => {
    if (authReady && !user) {
      router.replace(`/masuk?next=${encodeURIComponent(`/pesanan/${params.id}`)}`);
    }
  }, [authReady, user, params.id, router]);

  const syncOrder = useCallback(async () => {
    try {
      const response = await fetch('/api/orders', { cache: 'no-store' });
      if (!response.ok) throw new Error('Gagal memuat pesanan.');
      const customerOrders = (await response.json()) as Order[];
      const latest = customerOrders.find((item) => item.id === params.id) ?? null;
      if (latest) {
        const status = normalisasiStatusBayar(latest);
        if (
          prevStatusRef.current === 'menunggu_verifikasi' &&
          status === 'lunas'
        ) {
          setJustPaidBanner(true);
        }
        prevStatusRef.current = status;
      }
      setOrder(latest);
      setLoadError(false);
    } catch {
      setLoadError(true);
    }
  }, [params.id]);

  useEffect(() => {
    if (!authReady || !user) return;
    const initTimer = window.setTimeout(() => void syncOrder(), 0);
    const poll = () => {
      if (document.visibilityState === 'visible') void syncOrder();
    };
    const interval = window.setInterval(poll, 12_000);
    document.addEventListener('visibilitychange', poll);

    return () => {
      window.clearTimeout(initTimer);
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', poll);
    };
  }, [authReady, user, syncOrder]);

  const isUnauthorizedOrder =
    Boolean(order) && Boolean(user) && order?.uid !== user?.uid;

  const title =
    order && !isUnauthorizedOrder ? `Pesanan ${order.nomorPesanan}` : 'Detail pesanan';

  return (
    <div className="min-h-screen bg-[#F7F6F5] pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
      <CustomerHeader desktopOnly />
      <header className="sticky top-0 z-30 border-b border-stone-200 bg-white/95 pt-[env(safe-area-inset-top)] backdrop-blur-sm lg:hidden">
        <div className="mx-auto flex h-14 max-w-[480px] items-center gap-1 px-2 sm:px-4">
          <Link
            href="/"
            aria-label="Kembali ke beranda"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-stone-700 transition-colors hover:bg-stone-100 active:bg-stone-200"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </Link>
          <h1 className="truncate text-base font-bold text-stone-900">{title}</h1>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl px-4 py-5 sm:px-6 sm:py-6 lg:px-8 lg:py-10">
        <div className="mb-6 hidden items-center justify-between lg:flex">
          <h1 className="text-3xl font-bold text-stone-900">{title}</h1>
          <Link
            href="/"
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-stone-200 bg-white px-4 text-sm font-semibold text-stone-700 transition-colors hover:border-orange-300 hover:text-red-600"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Beranda</span>
          </Link>
        </div>
        {!authReady || !user || order === undefined ? (
          <OrderDetailSkeleton />
        ) : loadError ? (
          <ErrorRetryCard message="Gagal memuat" onRetry={syncOrder} />
        ) : order === null || isUnauthorizedOrder ? (
          <div className="rounded-3xl border border-stone-200 bg-white p-8 text-center lg:mx-auto lg:max-w-2xl lg:p-12">
            <XCircle className="mx-auto h-12 w-12 text-stone-400" aria-hidden="true" />
            <h2 className="mt-3 text-xl font-bold text-stone-900">
              Pesanan tidak ditemukan
            </h2>
            <p className="mt-1 text-sm text-stone-600">
              {isUnauthorizedOrder
                ? 'Kamu hanya bisa melihat pesanan dari akunmu sendiri.'
                : 'Cek daftar pesananmu di Beranda.'}
            </p>
            <Link
              href="/"
              className="mt-6 inline-flex h-12 items-center justify-center rounded-xl bg-red-600 px-6 text-sm font-bold text-white transition-colors hover:bg-red-700 active:bg-red-800"
            >
              Ke beranda
            </Link>
          </div>
        ) : normalisasiStatusBayar(order) === 'belum_dibayar' ||
          normalisasiStatusBayar(order) === 'ditolak' ? (
          <PaymentQrisSection order={order} />
        ) : normalisasiStatusBayar(order) === 'menunggu_verifikasi' ? (
          <div className="space-y-5 lg:mx-auto lg:max-w-3xl">
            <div className="rounded-3xl border border-orange-200 bg-white p-6 text-center sm:p-8 lg:p-12">
              <span className="inline-flex items-center gap-2 rounded-full bg-orange-50 px-3.5 py-1.5 text-sm font-bold text-orange-800">
                <span className="relative flex h-2.5 w-2.5" aria-hidden="true">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-orange-400 opacity-60 motion-reduce:animate-none" />
                  <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-orange-500" />
                </span>
                Menunggu konfirmasi pegawai
              </span>

              <p className="mt-5 font-mono text-4xl font-bold text-red-600 tabular-nums">
                {order.nomorPesanan}
              </p>

              <h2 className="mt-3 text-xl font-bold text-stone-900">
                Pembayaran sedang dicek
              </h2>
              <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-stone-600">
                Pegawai memeriksa mutasi secara manual; status tidak berubah otomatis
                sampai pegawai mengonfirmasi pembayaran{' '}
                <strong className="font-mono text-stone-900">
                  {formatRupiah(order.totalHarga)}
                </strong>{' '}
                dikonfirmasi.
              </p>

              {order.buktiBayar && (
                <div className="mt-5 rounded-2xl border border-stone-200 bg-stone-50 p-3">
                  <p className="mb-2 text-xs font-medium text-stone-500">
                    Bukti bayar yang kamu kirim
                  </p>
                  <Image
                    src={order.buktiBayar}
                    alt="Bukti bayar yang kamu kirim"
                    width={1000}
                    height={800}
                    sizes="(max-width: 640px) 90vw, 700px"
                    unoptimized
                    className="mx-auto max-h-48 rounded-xl object-contain"
                  />
                </div>
              )}

              <Link
                href="/"
                className="mt-6 inline-flex h-12 items-center justify-center rounded-xl border border-stone-300 bg-white px-6 text-sm font-bold text-stone-700 transition-colors hover:bg-stone-50 active:bg-stone-100"
              >
                Ke beranda
              </Link>
            </div>
            <LokasiAmbil />
          </div>
        ) : normalisasiStatusBayar(order) === 'kedaluwarsa' ? (
          <div className="rounded-3xl border border-red-200 bg-white p-6 text-center sm:p-8 lg:mx-auto lg:max-w-3xl lg:p-12">
            <XCircle className="mx-auto h-12 w-12 text-red-500" aria-hidden="true" />
            <p className="mt-3 font-mono text-3xl font-bold text-stone-400 tabular-nums">
              {order.nomorPesanan}
            </p>
            <h2 className="mt-2 text-xl font-bold text-stone-900">Pesanan dibatalkan</h2>
            <p className="mx-auto mt-1 max-w-sm text-sm text-stone-600">
              Pembayaran tidak selesai dalam batas waktu, jadi pesanan ini tidak
              diproses. Kamu bisa membuat pesanan baru kapan saja.
            </p>
            <Link
              href="/pesan"
              className="mt-6 inline-flex h-12 items-center justify-center rounded-xl bg-red-600 px-6 text-sm font-bold text-white transition-colors hover:bg-red-700 active:bg-red-800"
            >
              Pesan lagi
            </Link>
          </div>
        ) : (
          <div className="space-y-5 lg:grid lg:grid-cols-2 lg:items-start lg:gap-6 lg:space-y-0">
            {normalisasiStatusBayar(order) === 'lunas' && (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-bold text-emerald-800 lg:col-span-2">
                Pembayaran lunas · status pesanan: {order.statusPesanan}
              </div>
            )}
            <OrderStatusTracker
              className="lg:col-span-2"
              order={order}
              justPaid={
                justPaidBanner ||
                (order.sumber === 'Online' && order.statusPesanan === 'Baru')
              }
            />
            {order.statusPesanan !== 'Selesai' && (
              <div className="lg:col-span-2">
                <LokasiAmbil />
              </div>
            )}
            <div className="text-center lg:col-span-2">
              <Link
                href="/"
                className="inline-flex h-12 items-center justify-center rounded-xl border border-stone-300 bg-white px-6 text-sm font-bold text-stone-700 transition-colors hover:bg-stone-50 active:bg-stone-100"
              >
                Ke beranda
              </Link>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default function PesananStatusPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F7F6F5]">
          <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
            <OrderDetailSkeleton />
          </div>
        </div>
      }
    >
      <PesananDetailContent />
    </Suspense>
  );
}