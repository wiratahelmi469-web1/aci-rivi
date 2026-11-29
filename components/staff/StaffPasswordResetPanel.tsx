'use client';

import { useState } from 'react';
import { Copy, Loader2, Search } from 'lucide-react';

interface CustomerMatch {
  id: string;
  name: string;
  email: string;
}

const STAFF_HEADERS = { 'X-Requested-With': 'XMLHttpRequest' };

export function StaffPasswordResetPanel() {
  const [query, setQuery] = useState('');
  const [customers, setCustomers] = useState<CustomerMatch[]>([]);
  const [error, setError] = useState('');
  const [resetUrl, setResetUrl] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [creatingId, setCreatingId] = useState('');
  const [copied, setCopied] = useState(false);

  const searchCustomers = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (query.trim().length < 2 || isSearching) return;

    setError('');
    setResetUrl('');
    setCustomers([]);
    setCopied(false);
    setIsSearching(true);
    try {
      const response = await fetch(
        `/api/pegawai/password-reset?q=${encodeURIComponent(query.trim())}`,
        { headers: STAFF_HEADERS, cache: 'no-store' }
      );
      const data = (await response.json().catch(() => ({}))) as {
        customers?: CustomerMatch[];
        error?: string;
      };
      if (!response.ok) {
        throw new Error(data.error || 'Pencarian pelanggan gagal.');
      }
      setCustomers(data.customers ?? []);
      if (!data.customers?.length) {
        setError('Pelanggan tidak ditemukan.');
      }
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Pencarian pelanggan gagal.'
      );
    } finally {
      setIsSearching(false);
    }
  };

  const createResetLink = async (customer: CustomerMatch) => {
    if (creatingId) return;
    setError('');
    setResetUrl('');
    setCopied(false);
    setCreatingId(customer.id);
    try {
      const response = await fetch('/api/pegawai/password-reset', {
        method: 'POST',
        headers: {
          ...STAFF_HEADERS,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ userId: customer.id }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        resetUrl?: string;
        error?: string;
      };
      if (!response.ok || !data.resetUrl) {
        throw new Error(data.error || 'Tautan reset tidak dapat dibuat.');
      }
      setResetUrl(data.resetUrl);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Tautan reset tidak dapat dibuat.'
      );
    } finally {
      setCreatingId('');
    }
  };

  const copyResetLink = async () => {
    if (!resetUrl) return;
    try {
      await navigator.clipboard.writeText(resetUrl);
      setCopied(true);
      setError('');
    } catch {
      setError('Salin tautan secara manual dari kolom di atas.');
    }
  };

  return (
    <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-xs sm:p-6">
      <h2 className="text-xl font-bold text-stone-900">
        Bantu Reset Kata Sandi Pelanggan
      </h2>
      <p className="mt-1 text-sm leading-relaxed text-stone-600">
        Cari pelanggan, lalu buat tautan sekali pakai yang berlaku 30 menit.
        Tautan dapat disalin dan dikirim melalui chat atau WhatsApp.
      </p>

      <form
        onSubmit={searchCustomers}
        className="mt-4 flex flex-col gap-2 sm:flex-row"
      >
        <label htmlFor="reset-customer-search" className="sr-only">
          Cari pelanggan berdasarkan email atau nama
        </label>
        <input
          id="reset-customer-search"
          type="search"
          value={query}
          minLength={2}
          maxLength={100}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Email atau nama pelanggan"
          className="h-12 min-w-0 flex-1 rounded-xl border border-stone-300 bg-white px-4 text-base text-stone-900 focus:border-red-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={isSearching || query.trim().length < 2}
          className="flex h-12 items-center justify-center gap-2 rounded-xl bg-red-600 px-5 text-sm font-bold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSearching ? (
            <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />
          ) : (
            <Search className="h-4 w-4" aria-hidden="true" />
          )}
          Cari
        </button>
      </form>

      {error && (
        <p role="alert" className="mt-3 text-sm font-semibold text-red-700">
          {error}
        </p>
      )}

      {customers.length > 0 && (
        <ul className="mt-4 divide-y divide-stone-100 rounded-xl border border-stone-200">
          {customers.map((customer) => (
            <li
              key={customer.id}
              className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-stone-900">
                  {customer.name}
                </p>
                <p className="truncate text-xs text-stone-500">
                  {customer.email}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void createResetLink(customer)}
                disabled={Boolean(creatingId)}
                className="flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-lg border border-red-200 px-3 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60"
              >
                {creatingId === customer.id && (
                  <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />
                )}
                Buat Tautan Reset
              </button>
            </li>
          ))}
        </ul>
      )}

      {resetUrl && (
        <div className="mt-4 rounded-xl border border-green-200 bg-green-50 p-3">
          <p role="status" className="text-sm font-semibold text-green-800">
            Tautan reset siap. Bagikan hanya kepada pelanggan yang dipilih.
          </p>
          <label htmlFor="customer-reset-link" className="sr-only">
            Tautan reset pelanggan
          </label>
          <input
            id="customer-reset-link"
            type="text"
            readOnly
            value={resetUrl}
            className="mt-2 h-11 w-full rounded-lg border border-green-200 bg-white px-3 text-sm text-stone-800"
          />
          <button
            type="button"
            onClick={() => void copyResetLink()}
            className="mt-2 inline-flex min-h-10 items-center gap-2 rounded-lg bg-green-700 px-3 text-sm font-bold text-white hover:bg-green-800"
          >
            <Copy className="h-4 w-4" aria-hidden="true" />
            {copied ? 'Tautan disalin' : 'Salin Tautan'}
          </button>
        </div>
      )}
    </section>
  );
}
