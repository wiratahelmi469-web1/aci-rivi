import { NextRequest, NextResponse } from 'next/server';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/lib/db';
import { orders, toppings } from '@/lib/db/schema';
import { normalisasiStatusBayar } from '@/lib/payment-status';
import {
  attachCurrentToppingImages,
  badCsrf,
  expireOverdue,
  fail,
  getActor,
  loadOrder,
  toOrder,
} from '@/lib/orders-server';
import { getStaffSessionId, STAFF_COOKIE_NAME } from '@/lib/staff-session';

export const dynamic = 'force-dynamic';

const bodySchema = z.discriminatedUnion('aksi', [
  z.object({
    aksi: z.literal('bukti'),
    bukti: z
      .string()
      .max(2_800_100)
      .regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/),
  }),
  z.object({ aksi: z.literal('batal') }),
  z.object({ aksi: z.literal('konfirmasi') }),
  z.object({ aksi: z.literal('tolak'), alasan: z.string().trim().min(1).max(200) }),
  z.object({
    aksi: z.literal('status'),
    status: z.enum(['Baru', 'Sedang Dibuat', 'Siap Diambil', 'Selesai']),
  }),
]);

const STAFF_DITOLAK = () =>
  fail(401, 'Akses pegawai diperlukan. Masuk ulang.', 'input_tidak_valid');

function isMissingPaymentAuditSchema(error: unknown): boolean {
  const messages: string[] = [];
  const codes: unknown[] = [];
  let current: unknown = error;

  for (let depth = 0; depth < 3 && current; depth += 1) {
    if (typeof current !== 'object') break;
    const item = current as {
      code?: unknown;
      message?: unknown;
      cause?: unknown;
    };
    if (typeof item.code === 'string') codes.push(item.code);
    if (typeof item.message === 'string') messages.push(item.message);
    current = item.cause;
  }

  return (
    codes.some((code) => code === '42P01' || code === '42703') ||
    /relation .* does not exist|column .* does not exist/i.test(messages.join(' '))
  );
}

function validPaymentProof(dataUrl: string): boolean {
  const match = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(dataUrl);
  if (!match) return false;
  const bytes = Buffer.from(match[2], 'base64');
  if (bytes.length === 0 || bytes.length > 2 * 1024 * 1024) return false;

  if (match[1] === 'image/jpeg') {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (match[1] === 'image/png') {
    return bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  }
  return (
    bytes.toString('ascii', 0, 4) === 'RIFF' &&
    bytes.toString('ascii', 8, 12) === 'WEBP'
  );
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const csrf = badCsrf(req);
  if (csrf) return csrf;
  const contentLength = Number(req.headers.get('content-length'));
  if (Number.isFinite(contentLength) && contentLength > 3_000_000) {
    return fail(413, 'Ukuran permintaan terlalu besar.', 'input_tidak_valid');
  }

  const { id } = await params;
  const { staff, uid } = await getActor(req);
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail(400, 'Permintaan tidak valid.', 'input_tidak_valid');
  const b = parsed.data;

  try {
    await expireOverdue();
    const row = await loadOrder(id);
    if (!row) return fail(404, 'Pesanan tidak ditemukan.', 'tidak_ditemukan');

    const isOwner = Boolean(uid) && row.uid === uid;
    const paymentStatus = normalisasiStatusBayar({
      statusBayar: row.statusBayar,
      batasBayar: row.batasBayar,
    });
    const done = async () => {
      const updatedOrder = toOrder((await loadOrder(id))!, staff);
      const [order] = await attachCurrentToppingImages([updatedOrder]);
      return NextResponse.json({ order });
    };

    switch (b.aksi) {
      case 'bukti': {
        if (!isOwner) return fail(403, 'Pesanan ini bukan milik akunmu.', 'tidak_ditemukan');
        if (!validPaymentProof(b.bukti)) {
          return fail(400, 'Bukti harus berupa JPG, PNG, atau WebP maksimal 2 MB.', 'input_tidak_valid');
        }
        if (paymentStatus === 'lunas') return done();
        if (paymentStatus === 'kedaluwarsa') {
          return fail(409, 'Waktu pembayaran sudah habis. Silakan buat pesanan baru.', 'kedaluwarsa');
        }
        if (paymentStatus === 'menunggu_verifikasi') {
          return fail(409, 'Bukti pembayaran sedang menunggu verifikasi pegawai.', 'input_tidak_valid');
        }
        if (paymentStatus !== 'belum_dibayar' && paymentStatus !== 'ditolak') {
          return fail(409, 'Status pembayaran tidak dapat menerima bukti baru.', 'input_tidak_valid');
        }
        await db
          .update(orders)
          .set({
            statusBayar: 'menunggu_verifikasi',
            buktiBayar: b.bukti,
            buktiVersion: Date.now(),
            waktuUnggahBukti: new Date(),
            alasanPenolakan: null,
          })
          .where(and(eq(orders.id, id), eq(orders.statusBayar, row.statusBayar)));
        return done();
      }

      case 'batal': {
        if (!isOwner && !staff) return fail(403, 'Pesanan ini bukan milik akunmu.', 'tidak_ditemukan');
        if (paymentStatus === 'belum_dibayar' || paymentStatus === 'ditolak') {
          await db
            .update(orders)
            .set({ statusBayar: 'kedaluwarsa' })
            .where(and(eq(orders.id, id), eq(orders.statusBayar, row.statusBayar)));
        }
        return done();
      }

      case 'konfirmasi': {
        if (!staff) return STAFF_DITOLAK();
        if (paymentStatus === 'lunas') return done();
        if (paymentStatus === 'kedaluwarsa') {
          return fail(409, 'Pesanan ini sudah kedaluwarsa.', 'kedaluwarsa');
        }
        if (
          paymentStatus !== 'belum_dibayar' &&
          paymentStatus !== 'menunggu_verifikasi'
        ) {
          return fail(409, 'Status pembayaran tidak dapat ditandai lunas.', 'input_tidak_valid');
        }
        if (paymentStatus === 'menunggu_verifikasi') {
          const [proofState] = await db
            .select({ exists: sql<boolean>`${orders.buktiBayar} IS NOT NULL` })
            .from(orders)
            .where(eq(orders.id, id));
          if (!proofState?.exists) {
            return fail(409, 'Bukti pembayaran belum tersedia.', 'input_tidak_valid');
          }
        }
        const totalDariItem = row.daftarTopping.reduce(
          (sum, item) => sum + item.harga * (item.quantity ?? 1),
          0
        );
        if (totalDariItem !== row.totalHarga) {
          return fail(409, 'Total pesanan tidak konsisten. Periksa pesanan sebelum memverifikasi.', 'input_tidak_valid');
        }

        const ids = row.daftarTopping.map((t) => t.id);
        if (row.sumber !== 'Prasmanan') {
          const stokRows = await db
            .select({ id: toppings.id, stok: toppings.stok, tersedia: toppings.tersedia })
            .from(toppings)
            .where(inArray(toppings.id, ids));
          const byId = new Map(stokRows.map((r) => [r.id, r]));
          const habis = row.daftarTopping
            .filter((t) => {
              const s = byId.get(t.id);
              return !s || !s.tersedia || s.stok < (t.quantity ?? 1);
            })
            .map((t) => t.nama);
          if (habis.length > 0) {
            return fail(
              409,
              `Stok topping ${habis.join(', ')} sudah tidak mencukupi. Tolak pembayaran agar pelanggan dapat menyesuaikan pesanan.`,
              'stok_habis',
              { toppingHabis: habis }
            );
          }
        }

        const staffSessionId =
          getStaffSessionId(req.cookies.get(STAFF_COOKIE_NAME)?.value) ?? 'pegawai';
        const verifiedAt = new Date();
        const { rows: claimed } = await db.execute<{ order_id: string }>(sql`
          WITH claimed AS (
            UPDATE orders
            SET status_bayar = 'lunas',
                status_pesanan = 'Baru',
                alasan_penolakan = NULL,
                payment_verified_by = ${staffSessionId},
                payment_verified_at = ${verifiedAt},
                payment_verification_result = 'lunas'
            WHERE id = ${id} AND status_bayar = ${row.statusBayar}
            RETURNING id
          ),
          audit AS (
            INSERT INTO order_payment_verifications (order_id, staff_session_id, result)
            SELECT id, ${staffSessionId}, 'lunas' FROM claimed
            RETURNING order_id
          )
          SELECT order_id FROM audit
        `);
        if (claimed.length === 0) return done();

        if (row.sumber !== 'Prasmanan') {
          const now = new Date();
          const decs = ids.map((tid) => {
            const quantity =
              row.daftarTopping.find((t) => t.id === tid)?.quantity ?? 1;
            return db
              .update(toppings)
              .set({
                stok: sql`greatest(${toppings.stok} - ${quantity}, 0)`,
                updatedAt: now,
              })
              .where(eq(toppings.id, tid));
          });
          await db.batch(decs as unknown as [(typeof decs)[0]]);
        }
        return done();
      }

      case 'tolak': {
        if (!staff) return STAFF_DITOLAK();
        if (paymentStatus === 'lunas') {
          return fail(409, 'Pembayaran ini sudah dikonfirmasi.', 'input_tidak_valid');
        }
        if (!['belum_dibayar', 'menunggu_verifikasi', 'ditolak'].includes(paymentStatus)) {
          return fail(409, 'Pelanggan belum mengirim bukti bayar.', 'input_tidak_valid');
        }
        const staffSessionId =
          getStaffSessionId(req.cookies.get(STAFF_COOKIE_NAME)?.value) ?? 'pegawai';
        await db.execute(sql`
          WITH rejected AS (
            UPDATE orders
            SET status_bayar = 'ditolak',
                alasan_penolakan = ${b.alasan},
                payment_verified_by = ${staffSessionId},
                payment_verified_at = ${new Date()},
                payment_verification_result = 'ditolak'
            WHERE id = ${id} AND status_bayar = ${row.statusBayar}
            RETURNING id
          )
          INSERT INTO order_payment_verifications (order_id, staff_session_id, result, reason)
          SELECT id, ${staffSessionId}, 'ditolak', ${b.alasan} FROM rejected
        `);
        return done();
      }

      case 'status': {
        if (!staff) return STAFF_DITOLAK();
        if (paymentStatus !== 'lunas') {
          return fail(409, 'Pesanan belum dibayar.', 'input_tidak_valid');
        }
        await db.update(orders).set({ statusPesanan: b.status }).where(eq(orders.id, id));
        return done();
      }
    }
  } catch (err) {
    console.error('orders PATCH error:', err);
    if (isMissingPaymentAuditSchema(err)) {
      return fail(
        503,
        'Skema audit pembayaran belum tersedia. Jalankan migrasi payment verification di database.',
        'database_migration_required'
      );
    }
    return fail(500, 'Gagal menyimpan perubahan. Coba lagi.', 'input_tidak_valid');
  }
}