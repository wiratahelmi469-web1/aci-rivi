import { NextRequest, NextResponse } from 'next/server';
import { and, eq, ilike, or } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/lib/db';
import {
  passwordResetAudit,
  passwordResetTokens,
  users,
} from '@/lib/db/schema';
import { getStaffSessionId, STAFF_COOKIE_NAME } from '@/lib/staff-session';
import {
  createResetSecret,
  getAppUrl,
  PASSWORD_RESET_TTL_MS,
} from '@/lib/password-reset';
import { staffGuard } from '@/lib/staff-session';

export const dynamic = 'force-dynamic';

const createSchema = z.object({ userId: z.string().uuid() });

export async function GET(req: NextRequest) {
  const denied = staffGuard(req);
  if (denied) return denied;

  const query = req.nextUrl.searchParams.get('q')?.trim() ?? '';
  if (query.length < 2 || query.length > 100) {
    return NextResponse.json(
      { error: 'Masukkan minimal 2 karakter untuk mencari.' },
      { status: 400 }
    );
  }

  try {
    const pattern = `%${query}%`;
    const customers = await db
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
      })
      .from(users)
      .where(
        and(
          eq(users.role, 'customer'),
          or(ilike(users.name, pattern), ilike(users.email, pattern))
        )
      )
      .limit(10);

    return NextResponse.json(
      { customers },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    console.error(
      'Staff password reset customer search failed:',
      error instanceof Error ? error.name : 'Unknown error'
    );
    return NextResponse.json(
      { error: 'Pencarian pelanggan gagal. Coba lagi.' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const denied = staffGuard(req);
  if (denied) return denied;

  const staffSessionId = getStaffSessionId(
    req.cookies.get(STAFF_COOKIE_NAME)?.value
  );
  if (!staffSessionId) {
    return NextResponse.json(
      { error: 'Sesi PIN lama. Keluar lalu masuk kembali sebelum membuat tautan.' },
      { status: 401 }
    );
  }

  const parsed = createSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Pelanggan tidak valid.' },
      { status: 400 }
    );
  }

  try {
    const resetUrl = new URL('/reset-password', getAppUrl());
    const [customer] = await db
      .select({ id: users.id })
      .from(users)
      .where(
        and(
          eq(users.id, parsed.data.userId),
          eq(users.role, 'customer')
        )
      )
      .limit(1);
    if (!customer) {
      return NextResponse.json(
        { error: 'Pelanggan tidak ditemukan.' },
        { status: 404 }
      );
    }

    const { token, tokenHash } = createResetSecret();
    const [reset] = await db
      .insert(passwordResetTokens)
      .values({
        userId: customer.id,
        tokenHash,
        expiresAt: new Date(Date.now() + PASSWORD_RESET_TTL_MS),
      })
      .returning({ id: passwordResetTokens.id });
    if (!reset) throw new Error('Reset token was not stored');

    try {
      await db.insert(passwordResetAudit).values({
        targetUserId: customer.id,
        staffSessionId,
      });
    } catch (auditError) {
      await db
        .update(passwordResetTokens)
        .set({ usedAt: new Date() })
        .where(eq(passwordResetTokens.id, reset.id));
      throw auditError;
    }

    resetUrl.searchParams.set('token', token);

    return NextResponse.json(
      { resetUrl: resetUrl.toString() },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    console.error(
      'Staff password reset link creation failed:',
      error instanceof Error ? error.name : 'Unknown error'
    );
    return NextResponse.json(
      { error: 'Tautan reset tidak dapat dibuat. Coba lagi.' },
      { status: 500 }
    );
  }
}
