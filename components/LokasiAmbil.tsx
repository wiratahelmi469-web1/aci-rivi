import { MapPin, Navigation } from 'lucide-react';
import { LOKASI_GERAI } from '@/lib/lokasi-gerai';

export function LokasiAmbil() {
  const tujuan = encodeURIComponent(
    LOKASI_GERAI.koordinat || LOKASI_GERAI.alamat
  );
  const embedUrl = `https://www.google.com/maps?q=${tujuan}&output=embed`;
  const directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${tujuan}`;

  return (
    <section
      aria-labelledby="lokasi-pengambilan"
      className="rounded-3xl border border-stone-200 bg-white p-5 sm:p-6"
    >
      <h2
        id="lokasi-pengambilan"
        className="text-base font-bold text-stone-900"
      >
        Lokasi Pengambilan Pesanan
      </h2>

      <div className="mt-3 flex items-start gap-2.5">
        <MapPin
          className="mt-0.5 h-5 w-5 shrink-0 text-red-600"
          aria-hidden="true"
        />
        <div className="min-w-0 text-sm">
          <p className="font-semibold text-stone-900">{LOKASI_GERAI.nama}</p>
          <p className="mt-1 break-words leading-relaxed text-stone-600">
            {LOKASI_GERAI.alamat}
          </p>
          <p className="mt-1 text-stone-600">
            Patokan: {LOKASI_GERAI.patokan}
          </p>
          <p className="mt-1 text-stone-600">
            Jam operasional: {LOKASI_GERAI.jamOperasional}
          </p>
        </div>
      </div>

      <div className="mt-4 overflow-hidden rounded-2xl border border-stone-200">
        <iframe
          src={embedUrl}
          title={`Peta lokasi ${LOKASI_GERAI.nama}`}
          loading="lazy"
          className="block h-[240px] w-full border-0"
          referrerPolicy="no-referrer-when-downgrade"
        />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
        <a
          href={LOKASI_GERAI.linkGoogleMaps}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-red-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
        >
          <MapPin className="h-4 w-4" aria-hidden="true" />
          Buka di Google Maps
        </a>
        <a
          href={directionsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-2 text-sm font-bold text-stone-700 transition-colors hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
        >
          <Navigation className="h-4 w-4 text-red-600" aria-hidden="true" />
          Petunjuk Arah
        </a>
      </div>

      <p className="mt-3 rounded-xl bg-orange-50 px-3 py-2 text-sm font-semibold text-orange-900">
        Tunjukkan nomor pesananmu saat mengambil
      </p>
    </section>
  );
}
