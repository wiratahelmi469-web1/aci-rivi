import { neon } from "@neondatabase/serverless";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error(
    "DATABASE_URL is missing. Add your PostgreSQL connection string to .env.local."
  );
}

let parsedUrl;
try {
  parsedUrl = new URL(databaseUrl);
} catch {
  throw new Error("DATABASE_URL must be a valid PostgreSQL connection URL.");
}

if (
  !["postgres:", "postgresql:"].includes(parsedUrl.protocol) ||
  !parsedUrl.username ||
  !parsedUrl.hostname ||
  parsedUrl.pathname === "/"
) {
  throw new Error(
    "DATABASE_URL must include a PostgreSQL scheme, username, host, and database name."
  );
}

const sql = neon(databaseUrl);
const rows = await sql`
  select
    id,
    nama,
    foto is not null as has_foto,
    foto_version,
    image_url,
    harga
  from toppings
  where tersedia = true and stok > 0
  order by created_at asc, id asc
  limit 3
`;
console.log(`Homepage topping query verified (${rows.length} rows).`);
