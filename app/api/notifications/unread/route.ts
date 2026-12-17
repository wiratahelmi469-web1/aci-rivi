import { and, count, eq, gt } from 'drizzle-orm';
import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/auth';
import { db } from '@/lib/db';
import { chatConversations, chatMessages, orders } from '@/lib/db/schema';
import { normalisasiStatusBayar } from '@/lib/payment-status';
import { STAFF_COOKIE_NAME, verifyToken } from '@/lib/staff-session';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const staffRequest =
      req.headers.get('x-requested-with') === 'XMLHttpRequest';
    if (staffRequest) {
      if (!verifyToken(req.cookies.get(STAFF_COOKIE_NAME)?.value)) {
        return NextResponse.json({ error: 'Akses pegawai diperlukan.' }, { status: 401 });
      }

      const [[chatResult], orderRows] = await Promise.all([
        db
          .select({ chat: count() })
          .from(chatMessages)
          .innerJoin(
            chatConversations,
            eq(chatMessages.conversationId, chatConversations.id)
          )
          .where(
            and(
              eq(chatMessages.senderType, 'customer'),
              gt(chatMessages.createdAt, chatConversations.staffLastReadAt)
            )
          ),
        db
          .select({
            statusBayar: orders.statusBayar,
            batasBayar: orders.batasBayar,
            sumber: orders.sumber,
          })
          .from(orders)
          .where(eq(orders.statusPesanan, 'Baru')),
      ]);
      const newOrderCount = orderRows.filter(
        (order) =>
          normalisasiStatusBayar(order) !== 'kedaluwarsa' &&
          normalisasiStatusBayar(order) !== 'ditolak' &&
          (order.sumber === 'Prasmanan' ||
            normalisasiStatusBayar(order) === 'lunas')
      ).length;

      return NextResponse.json(
        {
          chat: chatResult?.chat ?? 0,
          pesanan: newOrderCount,
        },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const session = await auth();
    const customerId =
      session?.user?.role === 'customer' ? session.user.id : null;
    if (!customerId) {
      return NextResponse.json({ error: 'Masuk dulu.' }, { status: 401 });
    }

    const [result] = await db
      .select({ chat: count() })
      .from(chatMessages)
      .innerJoin(
        chatConversations,
        eq(chatMessages.conversationId, chatConversations.id)
      )
      .where(
        and(
          eq(chatConversations.customerId, customerId),
          eq(chatMessages.senderType, 'staff'),
          gt(chatMessages.createdAt, chatConversations.customerLastReadAt)
        )
      );

    return NextResponse.json(
      { chat: result?.chat ?? 0, pesanan: 0 },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('unread notifications GET error:', err);
    return NextResponse.json(
      { error: 'Gagal memuat notifikasi.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
