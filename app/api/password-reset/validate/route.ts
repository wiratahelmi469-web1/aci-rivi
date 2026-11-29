import { NextRequest, NextResponse } from 'next/server';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/lib/db';
import { passwordResetTokens } from '@/lib/db/schema';
import { badCsrf } from '@/lib/orders-server';
import { hashResetToken } from '@/lib/password-reset';

export const dynamic = 'force-dynamic';

const schema = z.object({
  token: z.string().regex(/^[a-f0-9]{64}$/),
});

export async function POST(req: NextRequest) {
  const csrf = badCsrf(req);
  if (csrf) return csrf;

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { valid: false, error: 'Tautan reset tidak valid, sudah digunakan, atau kedaluwarsa. Minta tautan baru.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  try {
    const [reset] = await db
      .select({ id: passwordResetTokens.id })
      .from(passwordResetTokens)
      .where(
        and(
          eq(passwordResetTokens.tokenHash, hashResetToken(parsed.data.token)),
          isNull(passwordResetTokens.usedAt),
          gt(passwordResetTokens.expiresAt, new Date())
        )
      )
      .limit(1);

    if (!reset) {
      return NextResponse.json(
        { valid: false, error: 'Tautan reset tidak valid, sudah digunakan, atau kedaluwarsa. Minta tautan baru.' },
        { status: 400, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    return NextResponse.json(
      { valid: true },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    console.error(
      'Password reset token validation failed:',
      error instanceof Error ? error.name : 'Unknown error'
    );
    return NextResponse.json(
      { valid: false, error: 'Tautan belum dapat diperiksa. Coba lagi.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
