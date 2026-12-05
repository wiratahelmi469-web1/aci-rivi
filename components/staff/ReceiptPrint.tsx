'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { normalisasiStatusBayar } from '@/lib/payment-status';
import { formatRupiah, getWibParts } from '@/lib/time';
import type { Order } from '@/lib/types';

const RECEIPT_WIDTH_MM = 58;

function formatReceiptDate(input: Date | string | number): string {
  const { day, month, year, hour, minute } = getWibParts(input);
  return `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year} ${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

function ReceiptRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="receipt-row">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

export function ReceiptPrint({ order }: { order: Order }) {
  useEffect(() => {
    const timer = window.setTimeout(() => window.print(), 250);
    return () => window.clearTimeout(timer);
  }, []);

  const total = order.daftarTopping.reduce(
    (sum, item) => sum + item.harga * (item.quantity ?? 1),
    0
  );
  const lunas = normalisasiStatusBayar(order) === 'lunas';
  const paymentMethod = order.sumber === 'Online' ? 'QRIS' : 'Tidak tercatat';
  const printedAt = formatReceiptDate(new Date());

  return (
    <div className="receipt-screen">
      <style>{`
        .receipt-screen {
          box-sizing: border-box;
          min-height: 100vh;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 12px;
          padding: 24px 12px;
          background: #e7e5e4;
          color: #000;
          font-family: "Courier New", Courier, monospace;
        }
        .receipt-actions {
          display: flex;
          width: ${RECEIPT_WIDTH_MM}mm;
          gap: 8px;
        }
        .receipt-action {
          display: inline-flex;
          min-height: 44px;
          flex: 1;
          align-items: center;
          justify-content: center;
          border: 1px solid #a8a29e;
          border-radius: 10px;
          background: #fff;
          color: #1c1917;
          font-family: inherit;
          font-size: 14px;
          font-weight: 700;
          text-decoration: none;
        }
        .receipt-action-primary {
          border-color: #b91c1c;
          background: #b91c1c;
          color: #fff;
          cursor: pointer;
        }
        .receipt-paper {
          box-sizing: border-box;
          width: ${RECEIPT_WIDTH_MM}mm;
          padding: 3mm;
          border: 1px solid #d6d3d1;
          background: #fff;
          color: #000;
          box-shadow: 0 4px 16px rgb(0 0 0 / 12%);
          font: 12px/1.35 "Courier New", Courier, monospace;
          overflow-wrap: anywhere;
        }
        .receipt-paper * {
          box-sizing: border-box;
        }
        .receipt-header,
        .receipt-footer,
        .receipt-payment-status {
          text-align: center;
        }
        .receipt-section {
          break-inside: avoid;
          page-break-inside: avoid;
        }
        .receipt-store-name {
          margin: 0;
          font-size: 18px;
          font-weight: 700;
          line-height: 1.2;
        }
        .receipt-store-subtitle,
        .receipt-heading,
        .receipt-footer p {
          margin: 2px 0 0;
        }
        .receipt-heading {
          margin-top: 8px;
          font-weight: 700;
        }
        .receipt-rule {
          margin: 8px 0;
          border: 0;
          border-top: 1px dashed #000;
        }
        .receipt-info {
          display: grid;
          gap: 3px;
          margin: 0;
        }
        .receipt-row {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 8px;
          break-inside: avoid;
          page-break-inside: avoid;
        }
        .receipt-row dt {
          flex: 0 0 34%;
        }
        .receipt-row dd {
          flex: 1;
          margin: 0;
          text-align: right;
          overflow-wrap: anywhere;
        }
        .receipt-item {
          margin: 0 0 7px;
          break-inside: avoid;
          page-break-inside: avoid;
        }
        .receipt-item-name {
          margin: 0;
          overflow-wrap: anywhere;
        }
        .receipt-item-detail {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 8px;
        }
        .receipt-item-subtotal {
          flex: 0 0 auto;
          text-align: right;
          white-space: nowrap;
        }
        .receipt-total {
          display: flex;
          justify-content: space-between;
          gap: 8px;
          font-size: 14px;
          font-weight: 700;
        }
        .receipt-payment-status {
          margin: 8px 0;
          border: 1px solid #000;
          padding: 5px;
          font-weight: 700;
          break-inside: avoid;
          page-break-inside: avoid;
        }
        .receipt-note {
          overflow-wrap: anywhere;
          break-inside: avoid;
          page-break-inside: avoid;
        }
        .receipt-footer {
          font-size: 10px;
          break-inside: avoid;
          page-break-inside: avoid;
        }
        @media print {
          @page {
            size: ${RECEIPT_WIDTH_MM}mm auto;
            margin: 0;
          }
          html,
          body {
            width: ${RECEIPT_WIDTH_MM}mm !important;
            height: auto !important;
            min-height: 0 !important;
            margin: 0 !important;
            padding: 0 !important;
            overflow: visible !important;
            background: #fff !important;
          }
          body *:not(:has(#receipt-print-root)):not(#receipt-print-root):not(#receipt-print-root *) {
            display: none !important;
          }
          body *:has(#receipt-print-root):not(#receipt-print-root) {
            display: contents !important;
          }
          .receipt-screen {
            display: contents !important;
          }
          .receipt-actions {
            display: none !important;
          }
          #receipt-print-root {
            width: ${RECEIPT_WIDTH_MM}mm !important;
            max-width: ${RECEIPT_WIDTH_MM}mm !important;
            margin: 0 auto !important;
            padding: 3mm !important;
            border: 0 !important;
            box-shadow: none !important;
            color: #000 !important;
            background: #fff !important;
            font: 12px/1.35 "Courier New", Courier, monospace !important;
          }
          #receipt-print-root * {
            color: #000 !important;
            background: transparent !important;
          }
          .receipt-rule {
            border-top: 1px dashed #000 !important;
          }
        }
      `}</style>

      <div className="receipt-actions">
        <button
          type="button"
          onClick={() => window.print()}
          className="receipt-action receipt-action-primary"
        >
          Cetak
        </button>
        <Link href="/pegawai/pesanan" className="receipt-action">
          Tutup
        </Link>
      </div>

      <main id="receipt-print-root" className="receipt-paper">
        <header className="receipt-header receipt-section">
          <h1 className="receipt-store-name">Aci Rivi</h1>
          <p className="receipt-store-subtitle">Seblak Prasmanan</p>
        </header>

        <hr className="receipt-rule" />
        <dl className="receipt-info receipt-section">
          <ReceiptRow label="No. Pesanan" value={order.nomorPesanan} />
          <ReceiptRow label="Tanggal" value={formatReceiptDate(order.waktuDibuat)} />
          <ReceiptRow label="Pelanggan" value={order.nama} />
          <ReceiptRow
            label="Ambil"
            value={order.waktuAmbil === 'Langsung' ? 'Langsung' : `${order.waktuAmbil} WIB`}
          />
        </dl>

        <hr className="receipt-rule" />
        <section aria-label="Daftar item">
          {order.daftarTopping.map((item, index) => {
            const quantity = item.quantity ?? 1;
            return (
              <div key={`${item.id}-${index}`} className="receipt-item">
                <p className="receipt-item-name">{item.nama}</p>
                <div className="receipt-item-detail">
                  <span>
                    {quantity} x {formatRupiah(item.harga)}
                  </span>
                  <span className="receipt-item-subtotal">
                    {formatRupiah(item.harga * quantity)}
                  </span>
                </div>
              </div>
            );
          })}
        </section>

        <hr className="receipt-rule" />
        <section aria-label="Ringkasan pembayaran" className="receipt-section">
          <div className="receipt-total">
            <span>Total</span>
            <span>{formatRupiah(total)}</span>
          </div>
          <dl className="receipt-info">
            <ReceiptRow label="Metode" value={paymentMethod} />
          </dl>
          <p className="receipt-payment-status">
            {lunas ? 'LUNAS' : 'BELUM LUNAS'}
          </p>
        </section>

        {order.catatan && (
          <>
            <hr className="receipt-rule" />
            <section className="receipt-note receipt-section">
              <strong>Catatan:</strong> {order.catatan}
            </section>
          </>
        )}

        <hr className="receipt-rule" />
        <footer className="receipt-footer receipt-section">
          <p>Terima kasih, selamat menikmati!</p>
          <p>{order.nomorPesanan} · Dicetak {printedAt} WIB</p>
        </footer>
      </main>
    </div>
  );
}
