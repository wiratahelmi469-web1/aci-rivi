import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/lib/db';
import { passwordResetTokens, users } from '@/lib/db/schema';
import {
  createResetSecret,
  getRequesterIp,
  isResetRateLimited,
  PASSWORD_RESET_TTL_MS,
  sendPasswordResetEmail,
} from '@/lib/password-reset';
import { badCsrf } from '@/lib/orders-server';

export const dynamic = 'force-dynamic';

const requestSchema = z.object({
  email: z.string().trim().email().max(254),
});

const GENERIC_RESPONSE = {
  message: 'Jika email terdaftar, tautan reset telah dikirim.',
};

export async function POST(req: NextRequest) {
  const csrf = badCsrf(req);
  if (csrf) return csrf;

  const parsed = requestSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Masukkan alamat email yang valid.' },
      { status: 400 }
    );
  }

  const email = parsed.data.email.toLowerCase();
  try {
    if (await isResetRateLimited(email, getRequesterIp(req.headers))) {
      return NextResponse.json(
        {
          error:
            'Terlalu banyak permintaan reset. Silakan coba lagi setelah 15 menit.',
        },
        { status: 429, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const [user] = await db
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
      })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    if (!user) {
      return NextResponse.json(GENERIC_RESPONSE, {
        headers: { 'Cache-Control': 'no-store' },
      });
    }

    const { token, tokenHash } = createResetSecret();
    const [reset] = await db
      .insert(passwordResetTokens)
      .values({
        userId: user.id,
        tokenHash,
        expiresAt: new Date(Date.now() + PASSWORD_RESET_TTL_MS),
      })
      .returning({ id: passwordResetTokens.id });

    if (!reset) throw new Error('Reset token was not stored');

    try {
      await sendPasswordResetEmail(user.email, user.name, token);
    } catch (error) {
      console.error(
        'Password reset email delivery failed:',
        error instanceof Error ? error.message : 'Unknown email error'
      );
      try {
        await db
          .update(passwordResetTokens)
          .set({ usedAt: new Date() })
          .where(eq(passwordResetTokens.id, reset.id));
      } catch (revokeError) {
        console.error(
          'Failed to revoke undelivered password reset token:',
          revokeError instanceof Error ? revokeError.message : 'Unknown error'
        );
      }
    }

    return NextResponse.json(GENERIC_RESPONSE, {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    console.error(
      'Password reset request failed:',
      error instanceof Error ? error.name : 'Unknown error'
    );
    return NextResponse.json(GENERIC_RESPONSE, {
      headers: { 'Cache-Control': 'no-store' },
    });
  }
}
