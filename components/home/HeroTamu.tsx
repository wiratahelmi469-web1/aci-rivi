'use client';

import Link from 'next/link';
import Image from 'next/image';
import { ArrowRight, Eye } from 'lucide-react';
import { JAM_BUKA, JAM_TUTUP } from '@/lib/constants';
import { StatusToko, useStatusToko } from './StatusToko';

interface HeroTamuProps {
  initialOpen: boolean;
  statusText: string;
}

export function HeroTamu({ initialOpen, statusText }: HeroTamuProps) {
  const status = useStatusToko({ open: initialOpen, text: statusText });
  return (
    <section className="relative isolate min-h-[480px] overflow-hidden rounded-[28px] bg-red-600 px-5 py-8 text-white shadow-sm sm:min-h-[460px] sm:px-8 sm:py-10 lg:flex lg:min-h-[420px] lg:items-center lg:rounded-[36px] lg:px-14">
      <Image
        src="/images/placeholder-seblak.png"
        alt="Deretan topping seblak prasmanan Aci Rivi"
        fill
        priority
        sizes="(max-width: 640px) calc(100vw - 2rem), (max-width: 1024px) calc(100vw - 3rem), 76rem"
        className="z-0 object-cover object-[32%_50%] lg:object-[52%_40%]"
      />
      <div
        className="absolute inset-0 z-[1] bg-red-800/[0.85] lg:bg-gradient-to-r lg:from-red-700/[0.96] lg:via-red-700/[0.96] lg:via-65% lg:to-red-600/[0.25]"
        aria-hidden="true"
      />
      <div className="relative z-10 max-w-2xl">
        <StatusToko status={status} inverted />
        <p className="mt-4 text-xs font-bold uppercase tracking-[0.18em] text-red-100">
          Seblak prasmanan Aci Rivi
        </p>
        <h1 className="mt-3 text-3xl leading-tight font-extrabold tracking-tight [text-wrap:balance] min-[380px]:text-4xl sm:text-5xl lg:text-[3.4rem]">
          Pilih Topping Seblak Sendiri, Ambil Tanpa Antre
        </h1>
        <p className="mt-4 max-w-xl text-sm leading-relaxed text-red-50 sm:text-base">
          Racik seblak sesuai selera, pilih waktu pengambilan, lalu bayar praktis lewat QRIS.
        </p>
        <div className="mt-6 flex flex-col gap-3 min-[400px]:flex-row">
          <Link
            href="/masuk?next=%2Fpesan"
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-white px-5 text-sm font-bold text-red-700 shadow-sm transition hover:bg-orange-50 sm:min-h-14 sm:px-6 sm:text-base"
          >
            Pesan Sekarang
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
          <a
            href="#pilihan-topping"
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-white/40 bg-white/10 px-5 text-sm font-bold text-white transition hover:bg-white/20 sm:min-h-14 sm:px-6 sm:text-base"
          >
            <Eye className="h-4 w-4" aria-hidden="true" />
            Lihat Topping
          </a>
        </div>
        <p className="mt-5 text-xs font-medium text-white">
          Operasional setiap hari pukul {JAM_BUKA}:00–{JAM_TUTUP}:00 WIB
        </p>
      </div>
    </section>
  );
}
