import { cookies } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { orders } from '@/lib/db/schema';
import { orderCols, toOrder } from '@/lib/orders-server';
import { STAFF_COOKIE_NAME, verifyToken } from '@/lib/staff-session';
import { ReceiptPrint } from '@/components/staff/ReceiptPrint';

export const dynamic = 'force-dynamic';

export default async function StaffReceiptPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const cookieStore = await cookies();
  if (!verifyToken(cookieStore.get(STAFF_COOKIE_NAME)?.value)) {
    redirect('/pegawai');
  }

  const { id } = await params;
  const [row] = await db.select(orderCols).from(orders).where(eq(orders.id, id));
  if (!row) notFound();

  return <ReceiptPrint order={toOrder(row)} />;
}
