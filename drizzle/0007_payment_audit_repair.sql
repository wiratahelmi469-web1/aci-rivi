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

INSERT INTO order_payment_verifications (
  order_id,
  staff_session_id,
  result,
  reason,
  created_at
)
SELECT
  o.id,
  COALESCE(o.payment_verified_by, 'pegawai'),
  o.payment_verification_result,
  CASE
    WHEN o.payment_verification_result = 'ditolak' THEN o.alasan_penolakan
    ELSE NULL
  END,
  COALESCE(o.payment_verified_at, o.waktu_dibuat)
FROM orders AS o
WHERE o.payment_verification_result IN ('lunas', 'ditolak')
  AND NOT EXISTS (
    SELECT 1
    FROM order_payment_verifications AS v
    WHERE v.order_id = o.id
      AND v.staff_session_id = COALESCE(o.payment_verified_by, 'pegawai')
      AND v.result = o.payment_verification_result
      AND v.created_at = COALESCE(o.payment_verified_at, o.waktu_dibuat)
  );
