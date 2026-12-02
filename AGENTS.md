# Project instructions

- Arabic Egyptian Arabic, right-to-left UI. Keep all customer-facing copy in this style.
- `public/index.html` is the storefront; inline CSS/JS and embedded brand images are intentional.
- `public/admin.html` is the same-origin management page. Its API paths are `/api/admin/*`.
- `worker.js` handles `/api/*`; API state is stored in singleton SQLite `StoreCoordinator` Durable Object storage. Its promise queue serializes read/modify/write flows; KV is used for temporary rate limits and one-time migration from legacy config/orders.
- `wrangler.jsonc` binds the existing KV namespace and declares the SQLite Durable Object migration. Preserve migration history; add a new unique tag when changing DO class lifecycle.
- `netlify.toml` publishes `public/` and rewrites `/api/*` to the configured Worker URL. Keep this URL aligned with the Worker deployment.
- Product data, prices, and inventory are in the `SEED` and `cfg` data in `worker.js`; the matching client fallback data lives in `public/index.html`. Keep both aligned when product order changes.
- Discounts (20% / 25% / 30%) are calculated by the client and server using list total thresholds. Keep the per-unit rounding rule consistent across storefront, Worker, WhatsApp message, and invoice.
- Customer orders are recorded by the Worker before opening WhatsApp. Server-side code owns order IDs, totals, fees, validation, and 30-minute inventory reservations; confirm to keep a reservation or cancel/expire to release it.
- Never put `ADMIN_PASSWORD` or other secrets in source files. Set it as a Cloudflare Worker secret.
- `otlobhaasra3-update.zip` is a distributable snapshot; regenerate it from the current project files when updating the app.

