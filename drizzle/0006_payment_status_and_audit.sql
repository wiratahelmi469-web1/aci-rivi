ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS payment_verified_by text,
  ADD COLUMN IF NOT EXISTS payment_verified_at timestamptz,
  ADD COLUMN IF NOT EXISTS payment_verification_result text;

CREATE TABLE IF NOT EXISTS order_payment_verifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id text NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  staff_session_id text NOT NULL,
  result text NOT NULL,
  reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS order_payment_verifications_order_created_idx
  ON order_payment_verifications (order_id, created_at);

UPDATE orders
SET status_bayar = CASE status_bayar
  WHEN 'Menunggu Pembayaran' THEN 'belum_dibayar'
  WHEN 'Menunggu Konfirmasi' THEN 'menunggu_verifikasi'
  WHEN 'Lunas' THEN 'lunas'
  WHEN 'Ditolak' THEN 'ditolak'
  WHEN 'Kedaluwarsa' THEN 'kedaluwarsa'
  ELSE status_bayar
END
WHERE status_bayar IN (
  'Menunggu Pembayaran',
  'Menunggu Konfirmasi',
  'Lunas',
  'Ditolak',
  'Kedaluwarsa'
);

UPDATE orders
SET status_bayar = CASE WHEN status_pesanan = 'Selesai' THEN 'lunas' ELSE 'belum_dibayar' END
WHERE status_bayar IS NULL OR status_bayar = '';

UPDATE orders SET status_bayar = 'lunas' WHERE status_pesanan = 'Selesai';
