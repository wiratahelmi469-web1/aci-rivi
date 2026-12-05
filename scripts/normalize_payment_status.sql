WITH candidates AS (
  SELECT
    id,
    lower(btrim(coalesce(status_bayar, ''))) AS current_status,
    batas_bayar
  FROM orders
),
mapped AS (
  SELECT
    id,
    CASE
      WHEN current_status IN ('menunggu pembayaran', 'menunggu_pembayaran', 'belum dibayar', 'belum-dibayar', 'belum_dibayar', 'belum bayar', 'belum_bayar', 'unpaid') THEN
        CASE
          WHEN batas_bayar IS NOT NULL AND batas_bayar <= CURRENT_TIMESTAMP THEN 'kedaluwarsa'
          ELSE 'belum_dibayar'
        END
      WHEN current_status IN ('menunggu konfirmasi', 'menunggu_konfirmasi', 'menunggu verifikasi', 'menunggu_verifikasi', 'menunggu-verifikasi', 'pending', 'pending verification', 'pending_verification', 'pending-verification') THEN 'menunggu_verifikasi'
      WHEN current_status IN ('lunas', 'paid') THEN 'lunas'
      WHEN current_status IN ('ditolak', 'rejected') THEN 'ditolak'
      WHEN current_status IN ('kedaluwarsa', 'kadaluarsa', 'expired') THEN 'kedaluwarsa'
      ELSE
        CASE
          WHEN batas_bayar IS NOT NULL AND batas_bayar <= CURRENT_TIMESTAMP THEN 'kedaluwarsa'
          ELSE 'belum_dibayar'
        END
    END AS status_bayar_baku
  FROM candidates
)
UPDATE orders AS o
SET status_bayar = mapped.status_bayar_baku
FROM mapped
WHERE o.id = mapped.id
  AND o.status_bayar IS DISTINCT FROM mapped.status_bayar_baku;
