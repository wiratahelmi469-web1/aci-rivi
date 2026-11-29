import { NextRequest, NextResponse } from 'next/server';
import { and, eq, gt, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import { db } from '@/lib/db';
import { passwordResetTokens } from '@/lib/db/schema';
import { badCsrf } from '@/lib/orders-server';
import { hashResetToken } from '@/lib/password-reset';

export const dynamic = 'force-dynamic';

const TOKEN_PATTERN = /^[a-f0-9]{64}$/;
const invalidTokenMessage =
  'Tautan reset tidak valid, sudah digunakan, atau kedaluwarsa. Minta tautan baru.';

const passwordSchema = z.object({
  token: z.string().regex(TOKEN_PATTERN),
  password: z.string().min(6).max(72),
  confirmPassword: z.string(),
});

export async function POST(req: NextRequest) {
  const csrf = badCsrf(req);
  if (csrf) return csrf;

  const parsed = passwordSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Isi kata sandi minimal 6 karakter dan tautan reset yang valid.' },
      { status: 400 }
    );
  }
  if (parsed.data.password !== parsed.data.confirmPassword) {
    return NextResponse.json(
      { error: 'Konfirmasi kata sandi tidak sama.' },
      { status: 400 }
    );
  }
  if (Buffer.byteLength(parsed.data.password, 'utf8') > 72) {
    return NextResponse.json(
      { error: 'Kata sandi terlalu panjang untuk format keamanan akun.' },
      { status: 400 }
    );
  }

  const tokenHash = hashResetToken(parsed.data.token);
  try {
    const [reset] = await db
      .select({ id: passwordResetTokens.id })
      .from(passwordResetTokens)
      .where(
        and(
          eq(passwordResetTokens.tokenHash, tokenHash),
          isNull(passwordResetTokens.usedAt),
          gt(passwordResetTokens.expiresAt, new Date())
        )
      )
      .limit(1);

    if (!reset) {
      return NextResponse.json(
        { error: invalidTokenMessage },
        { status: 400, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, 12);
    const result = await db.execute(sql`
      WITH claimed_token AS (
        UPDATE password_reset_tokens
        SET used_at = now()
        WHERE token_hash = ${tokenHash}
          AND used_at IS NULL
          AND expires_at > now()
        RETURNING user_id
      ),
      updated_user AS (
        UPDATE users
        SET password_hash = ${passwordHash},
            session_version = session_version + 1
        WHERE id = (SELECT user_id FROM claimed_token)
        RETURNING id
      ),
      invalidated_tokens AS (
        UPDATE password_reset_tokens
        SET used_at = now()
        WHERE user_id = (SELECT id FROM updated_user)
          AND used_at IS NULL
          AND token_hash <> ${tokenHash}
        RETURNING id
      )
      SELECT id FROM updated_user
    `);

    if (result.rows.length === 0) {
      return NextResponse.json(
        { error: invalidTokenMessage },
        { status: 400, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    return NextResponse.json(
      { ok: true },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    console.error(
      'Password reset completion failed:',
      error instanceof Error ? error.name : 'Unknown error'
    );
    return NextResponse.json(
      { error: 'Kata sandi belum dapat diperbarui. Coba lagi.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
