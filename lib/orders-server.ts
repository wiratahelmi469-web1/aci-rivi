import { randomUUID } from 'node:crypto';
import { and, eq, getTableColumns, inArray, lt, sql } from 'drizzle-orm';
import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/auth';
import { db } from '@/lib/db';
import { orders, toppings } from '@/lib/db/schema';
import { normalisasiStatusBayar } from '@/lib/payment-status';
import { STAFF_COOKIE_NAME, verifyToken } from '@/lib/staff-session';
import { getToppingImageUrl } from '@/lib/topping-image';
import type { Order } from '@/lib/types';

// Kolom daftar pesanan: tanpa isi foto bukti bayar (berat)
const { buktiBayar: _omit, ...orderCols } = getTableColumns(orders);
export { orderCols };
export type OrderRow = Omit<typeof orders.$inferSelect, 'buktiBayar'>;

export async function getActor(req: NextRequest) {
  const staff = verifyToken(req.cookies.get(STAFF_COOKIE_NAME)?.value);
  const session = await auth();
  return { staff, uid: session?.user?.id ?? null };
}

export function badCsrf(req: NextRequest): NextResponse | null {
  if (req.headers.get('x-requested-with') !== 'XMLHttpRequest') {
    return fail(403, 'Permintaan tidak valid.', 'input_tidak_valid');
  }
  return null;
}

export function fail(
  status: number,
  error: string,
  code: string,
  extra: Record<string, unknown> = {}
) {
  return NextResponse.json({ error, code, ...extra }, { status });
}

export function toOrder(r: OrderRow, includeVerification = false): Order {
  return {
    id: r.id,
    uid: r.uid ?? undefined,
    nomorPesanan: `ACI-${String(r.nomor).padStart(4, '0')}`,
    nama: r.nama,
    nomorWhatsApp: r.nomorWhatsApp,
    sumber: r.sumber as Order['sumber'],
    daftarTopping: r.daftarTopping.map((item) => ({
      ...item,
      quantity: item.quantity ?? 1,
    })),
    totalHarga: r.totalHarga,
    catatan: r.catatan,
    waktuAmbil: r.waktuAmbil,
    statusBayar: normalisasiStatusBayar({
      statusBayar: r.statusBayar,
      batasBayar: r.batasBayar,
    }),
    statusPesanan: r.statusPesanan as Order['statusPesanan'],
    waktuDibuat: r.waktuDibuat.toISOString(),
    batasBayar: r.batasBayar?.toISOString(),
    buktiBayar:
      r.buktiVersion > 0
        ? `/api/orders/${encodeURIComponent(r.id)}/bukti?v=${r.buktiVersion}`
        : undefined,
    waktuUnggahBukti: r.waktuUnggahBukti?.toISOString(),
    alasanPenolakan: r.alasanPenolakan ?? undefined,
    ...(includeVerification
      ? {
          paymentVerifiedBy: r.paymentVerifiedBy ?? undefined,
          paymentVerifiedAt: r.paymentVerifiedAt?.toISOString(),
          paymentVerificationResult: r.paymentVerificationResult ?? undefined,
        }
      : {}),
  };
}

export async function attachCurrentToppingImages(
  mappedOrders: Order[]
): Promise<Order[]> {
  const toppingIds = [
    ...new Set(
      mappedOrders.flatMap((order) =>
        order.daftarTopping.map((item) => item.id)
      )
    ),
  ];
  if (toppingIds.length === 0) return mappedOrders;

  const currentToppings = await db
    .select({
      id: toppings.id,
      imageUrl: toppings.imageUrl,
      hasFoto: sql<boolean>`${toppings.foto} IS NOT NULL`,
      fotoVersion: toppings.fotoVersion,
    })
    .from(toppings)
    .where(inArray(toppings.id, toppingIds));

  const imageUrls = new Map(
    currentToppings.map((topping) => [
      topping.id,
      topping.imageUrl ??
        (topping.hasFoto
          ? getToppingImageUrl(topping.id, topping.fotoVersion)
          : undefined),
    ])
  );

  return mappedOrders.map((order) => ({
    ...order,
    daftarTopping: order.daftarTopping.map((item) => ({
      ...item,
      imageUrl: imageUrls.get(item.id),
    })),
  }));
}

export async function loadOrder(id: string) {
  const [row] = await db.select(orderCols).from(orders).where(eq(orders.id, id));
  return row;
}

/** Pesanan yang belum dibayar dan melewati batas waktu otomatis kedaluwarsa. */
export async function expireOverdue() {
  await db
    .update(orders)
    .set({ statusBayar: 'kedaluwarsa' })
    .where(
      and(
        eq(orders.statusBayar, 'belum_dibayar'),
        lt(orders.batasBayar, new Date())
      )
    );
}

export function newOrderId() {
  return `ord-${randomUUID().slice(0, 13)}`;
}

export function isUniqueViolation(err: unknown): boolean {
  const e = err as { code?: string; cause?: { code?: string } };
  return e?.code === '23505' || e?.cause?.code === '23505';
}

export function imageResponse(dataUrl: string | null | undefined, cache: string) {
  const m = dataUrl ? /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(dataUrl) : null;
  if (!m) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(Buffer.from(m[2], 'base64')), {
    headers: { 'Content-Type': m[1], 'Cache-Control': cache },
  });
}