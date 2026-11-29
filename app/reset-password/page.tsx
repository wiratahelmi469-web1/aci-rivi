'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { AuthBrandPanel } from '@/components/AuthBrandPanel';
import { CustomerHeader } from '@/components/CustomerHeader';

const invalidMessage =
  'Tautan reset tidak valid, sudah digunakan, atau kedaluwarsa. Minta tautan baru.';

function ResetPasswordContent() {
  const searchParams = useSearchParams();
  const [token] = useState(() => searchParams.get('token') ?? '');
  const [checking, setChecking] = useState(Boolean(token));
  const [tokenValid, setTokenValid] = useState(false);
  const [tokenError, setTokenError] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!token) return;

    window.history.replaceState(null, '', '/reset-password');
    let active = true;
    const validate = async () => {
      try {
        const response = await fetch('/api/password-reset/validate', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
          },
          body: JSON.stringify({ token }),
          cache: 'no-store',
        });
        const data = (await response.json().catch(() => ({}))) as {
          valid?: boolean;
          error?: string;
        };
        if (active) {
          setTokenValid(response.ok && data.valid === true);
          if (!response.ok || !data.valid) {
            setTokenError(data.error || invalidMessage);
          }
        }
      } catch {
        if (active) {
          setTokenError('Tautan belum dapat diperiksa. Coba muat ulang halaman.');
        }
      } finally {
        if (active) setChecking(false);
      }
    };

    void validate();
    return () => {
      active = false;
    };
  }, [token]);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError('');
    if (password.length < 6) {
      setFormError('Kata sandi minimal 6 karakter.');
      return;
    }
    if (password !== confirmPassword) {
      setFormError('Konfirmasi kata sandi tidak sama.');
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch('/api/password-reset', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({ token, password, confirmPassword }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };
      if (!response.ok || !data.ok) {
        const message = data.error || 'Kata sandi belum dapat diperbarui.';
        if (message.toLowerCase().includes('tautan reset')) {
          setTokenValid(false);
          setTokenError(message);
        } else {
          setFormError(message);
        }
        return;
      }

      window.location.assign('/masuk?reset=success');
    } catch {
      setFormError('Tidak dapat terhubung ke server. Coba lagi.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const canSetPassword = tokenValid && !checking;

  return (
    <div className="flex min-h-screen flex-col bg-[#F7F6F5]">
      <CustomerHeader />
      <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col justify-center gap-8 px-4 py-6 sm:px-6 sm:py-8 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,480px)] lg:items-center lg:gap-12 lg:px-8 lg:py-12">
        <AuthBrandPanel />
        <section className="mx-auto w-full max-w-[480px] rounded-3xl border border-stone-200 bg-white p-6 shadow-xs sm:p-8 lg:max-w-none">
          <Link
            href="/masuk"
            className="inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-stone-600 hover:text-red-600"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Kembali ke Masuk
          </Link>

          <h1 className="mt-3 text-2xl font-bold text-stone-900">
            Atur Ulang Kata Sandi
          </h1>
          <p className="mt-1 text-sm text-stone-600">
            Buat kata sandi baru untuk akun Aci Rivi. Minimal 6 karakter.
          </p>

          {checking ? (
            <p role="status" className="mt-6 text-sm text-stone-600">
              Memeriksa tautan reset...
            </p>
          ) : !canSetPassword ? (
            <div className="mt-6 space-y-4">
              <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
                {tokenError || invalidMessage}
              </p>
              <Link
                href="/masuk?mode=reset"
                className="flex min-h-12 items-center justify-center rounded-xl bg-red-600 px-4 text-center text-sm font-bold text-white hover:bg-red-700"
              >
                Minta Tautan Reset Baru
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="reset-new-password"
                  className="block text-sm font-semibold text-stone-800"
                >
                  Kata Sandi Baru
                </label>
                <input
                  id="reset-new-password"
                  type="password"
                  autoComplete="new-password"
                  minLength={6}
                  maxLength={72}
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="mt-1.5 h-12 w-full rounded-xl border border-stone-300 bg-white px-4 text-base text-stone-900 focus:border-red-500 focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="reset-confirm-password"
                  className="block text-sm font-semibold text-stone-800"
                >
                  Konfirmasi Kata Sandi Baru
                </label>
                <input
                  id="reset-confirm-password"
                  type="password"
                  autoComplete="new-password"
                  minLength={6}
                  maxLength={72}
                  required
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  className="mt-1.5 h-12 w-full rounded-xl border border-stone-300 bg-white px-4 text-base text-stone-900 focus:border-red-500 focus:outline-none"
                />
              </div>

              {formError && (
                <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
                  {formError}
                </p>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-red-600 px-6 text-base font-bold text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isSubmitting && (
                  <Loader2
                    className="h-4 w-4 animate-spin motion-reduce:animate-none"
                    aria-hidden="true"
                  />
                )}
                {isSubmitting ? 'Menyimpan...' : 'Simpan Kata Sandi Baru'}
              </button>
            </form>
          )}
        </section>
      </main>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F7F6F5]" />}>
      <ResetPasswordContent />
    </Suspense>
  );
}
