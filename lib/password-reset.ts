import crypto from 'node:crypto';
import { sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { passwordResetRateLimits } from '@/lib/db/schema';

export const PASSWORD_RESET_TTL_MS = 30 * 60 * 1000;
const RATE_LIMIT_MAX_REQUESTS = 3;

export function hashResetToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function createResetSecret() {
  const token = crypto.randomBytes(32).toString('hex');
  return { token, tokenHash: hashResetToken(token) };
}

export function getAppUrl(): URL {
  const configuredUrl = process.env.APP_URL;
  if (!configuredUrl) throw new Error('APP_URL is not configured');

  const url = new URL(configuredUrl);
  if (process.env.NODE_ENV === 'production' && url.protocol !== 'https:') {
    throw new Error('APP_URL must use HTTPS in production');
  }
  return url;
}

export function getRequesterIp(headers: Headers): string {
  const realIp = headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;
  const forwardedFor = headers.get('x-forwarded-for');
  return forwardedFor?.split(',')[0]?.trim() || 'unknown';
}

async function incrementRateLimit(scope: string, value: string): Promise<number> {
  const keyHash = crypto
    .createHash('sha256')
    .update(`${scope}:${value}`)
    .digest('hex');
  const [row] = await db
    .insert(passwordResetRateLimits)
    .values({ scope, keyHash, attemptCount: 1 })
    .onConflictDoUpdate({
      target: [
        passwordResetRateLimits.scope,
        passwordResetRateLimits.keyHash,
      ],
      set: {
        windowStartedAt: sql`CASE
          WHEN ${passwordResetRateLimits.windowStartedAt} <= now() - interval '15 minutes'
            THEN now()
          ELSE ${passwordResetRateLimits.windowStartedAt}
        END`,
        attemptCount: sql`CASE
          WHEN ${passwordResetRateLimits.windowStartedAt} <= now() - interval '15 minutes'
            THEN 1
          ELSE ${passwordResetRateLimits.attemptCount} + 1
        END`,
      },
    })
    .returning({ attemptCount: passwordResetRateLimits.attemptCount });

  if (!row) throw new Error('Rate limit counter was not updated');
  return row.attemptCount;
}

export async function isResetRateLimited(
  email: string,
  ipAddress: string
): Promise<boolean> {
  const [emailAttempts, ipAttempts] = await Promise.all([
    incrementRateLimit('email', email),
    incrementRateLimit('ip', ipAddress),
  ]);
  return (
    emailAttempts > RATE_LIMIT_MAX_REQUESTS ||
    ipAttempts > RATE_LIMIT_MAX_REQUESTS
  );
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    };
    return entities[character];
  });
}

export async function sendPasswordResetEmail(
  email: string,
  name: string,
  token: string
): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!apiKey || !from) {
    throw new Error('RESEND_API_KEY or EMAIL_FROM is not configured');
  }

  const resetUrl = new URL('/reset-password', getAppUrl());
  resetUrl.searchParams.set('token', token);
  const safeName = escapeHtml(name);
  const link = escapeHtml(resetUrl.toString());

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [email],
      subject: 'Atur ulang kata sandi Aci Rivi',
      html: `<div style="font-family:Arial,sans-serif;color:#292524;line-height:1.6;max-width:560px;margin:0 auto;padding:24px">
        <h1 style="color:#dc2626;font-size:22px">Atur ulang kata sandi</h1>
        <p>Halo ${safeName},</p>
        <p>Kami menerima permintaan untuk mengatur ulang kata sandi akun Aci Rivi kamu.</p>
        <p style="margin:28px 0"><a href="${link}" style="background:#dc2626;color:#fff;text-decoration:none;padding:13px 20px;border-radius:10px;font-weight:bold">Atur Ulang Kata Sandi</a></p>
        <p>Tautan ini berlaku selama 30 menit dan hanya dapat digunakan satu kali.</p>
        <p>Abaikan email ini jika bukan kamu yang meminta.</p>
        <p style="color:#78716c;font-size:12px">Jika tombol tidak berfungsi, salin tautan ini ke browser:<br><a href="${link}" style="color:#b91c1c">${link}</a></p>
      </div>`,
      text: `Halo ${name},\n\nKami menerima permintaan untuk mengatur ulang kata sandi akun Aci Rivi.\n\nAtur Ulang Kata Sandi: ${resetUrl.toString()}\n\nTautan ini berlaku selama 30 menit dan hanya dapat digunakan satu kali.\nAbaikan email ini jika bukan kamu yang meminta.`,
    }),
  });

  if (!response.ok) {
    throw new Error(`Resend request failed with status ${response.status}`);
  }
}
