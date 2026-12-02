const SEED = {
  items: [
    { b: "shaan", n: "مرطب شفاه فراولة 5 جم", l: 90, q: 50 },
    { b: "shaan", n: "سيكا كريم 60 مل", l: 200, q: 105 },
    { b: "shaan", n: "بدي ميلك ورد تيوليب 300 مل", l: 200, q: 34 },
    { b: "shaan", n: "كريم مرطب اليدين 60 جم", l: 100, q: 95 },
    { b: "shaan", n: "جل مرطب 200 جم", l: 170, q: 104 },
    { b: "shaan", n: "عناية أظافر 4 مل", l: 160, q: 75 },
    { b: "shaan", n: "بدي ميلك 300 مل", l: 200, q: 62 },
    { b: "shaan", n: "غسول وجه مضاد أكسدة 250 مل", l: 175, q: 101 },
    { b: "shaan", n: "كريم تجديد بشرة 120 جم", l: 150, q: 142 },
    { b: "shaan", n: "ميك اب ريموفر 200 مل", l: 220, q: 63 },
    { b: "sero", n: "بخاخ نمو شعر 200 مل", l: 265, q: 93 },
    { b: "sero", n: "بلسم شعر 300 مل", l: 265, q: 37 },
    { b: "sero", n: "شامبو طبي شعر 300 مل", l: 265, q: 42 },
    { b: "sero", n: "سيروم شعر 120 مل", l: 295, q: 35 },
    { b: "sero", n: "ماسك شعر", l: 310, q: 51 },
    { b: "sero", n: "ليف إن بلسم شعر 200 مل", l: 295, q: 66 },
    { b: "sero", n: "سيروم الرموش والحواجب", l: 295, q: 61 },
    { b: "kids", n: "كريم شعر 200 مل", l: 120, q: 30 },
    { b: "kids", n: "سبراي منعش للكيرلي 250 مل", l: 110, q: 22 },
    { b: "kids", n: "سبراي فك التشابك", l: 120, q: 60 },
    { b: "kids", n: "مناديل مبللة 72 منديل", l: 80, q: 40 },
    { b: "kids", n: "رول أون عطر", l: 85, q: 18 },
    { b: "kids", n: "صن سكرين لوشن 200 مل", l: 275, q: 17 },
    { b: "kids", n: "جومي فيتامينات متعددة", l: 190, q: 15 },
    { b: "kids", n: "جل شعر كيرلي 250 مل", l: 120, q: 14 },
    { b: "kids", n: "شامبو ميلك شيك فراولة", l: 110, q: 19 },
    { b: "kids", n: "شامبو تفاح أخضر 300 مل", l: 125, q: 14 },
    { b: "kids", n: "3 في 1 ميلك شيك فراولة 500 مل", l: 200, q: 70 },
    { b: "kids", n: "شامبو كيرلي 300 مل", l: 140, q: 12 },
  ],
  disc: 40,
  fees: [30, 50, 80],
  freeShippingThreshold: 1000,
  wa: "201159117447",
  shop: "",
  hist: { rev: 0, cost: 0, n: 0 },
};

const J = (value, status = 200) => new Response(JSON.stringify(value), {
  status,
  headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
});
const S = (value, max = 300) => String(value ?? "").trim().slice(0, max);
const live = status => status === "confirmed" || status === "delivered";
const rate = list => list >= 3000 ? 30 : list >= 2000 ? 25 : list >= 1000 ? 20 : 0;
const unitPrice = (list, discount) => Math.round(list * (1 - discount / 100));
const unitCost = (cfg, index) => Math.round(cfg.items[index].l * (1 - cfg.disc / 100));
const normalizePhone = value => S(value, 20).replace(/[٠-٩]/g, digit => String(digit.charCodeAt(0) - 1632)).replace(/\D/g, "").replace(/^(0020|20)/, "0");
const cfgFor = async env => {
  const cfg = (await env.DB.get("cfg", "json")) || structuredClone(SEED);
  cfg.freeShippingThreshold = cfg.freeShippingThreshold == null ? 1000 : Math.max(0, Number(cfg.freeShippingThreshold) || 0);
  return cfg;
};
const orderPut = order => ({ key: order.k, value: JSON.stringify(order), metadata: { t: order.t, s: order.status, n: order.name, tot: order.total, id: order.id, cost: order.cost || 0, expiresAt: order.expiresAt || 0 } });
const expiryKey = (time, token) => `expiry:${String(time).padStart(16, "0")}:${token}`;
const saveOrder = async (env, order) => env.DB.put(order.k, JSON.stringify(order), { metadata: orderPut(order).metadata });
const saveCfgAndOrder = async (env, cfg, order) => env.DB.batch({ puts: [{ key: "cfg", value: JSON.stringify(cfg) }, orderPut(order)] });
const orderTotal = order => {
  const products = order.items.reduce((sum, [, quantity, list]) => sum + quantity * unitPrice(list, order.disc), 0);
  const extras = (order.extra || []).reduce((sum, item) => sum + item.q * unitPrice(item.p, item.nd ? 0 : order.disc), 0);
  return products + extras;
};
const orderListTotal = order => order.items.reduce((sum, [, quantity, list]) => sum + quantity * list, 0) + (order.extra || []).reduce((sum, item) => sum + item.q * item.p, 0);
const summarizeLine = (line, discount) => ({ i: line[0], q: line[1], unit: unitPrice(line[2], discount) });
const phoneOk = value => /^01[0125]\d{8}$/.test(value);

async function readBody(request) {
  const raw = await request.text();
  if (new TextEncoder().encode(raw).byteLength > 65536) throw new Error("request_too_large");
  return JSON.parse(raw);
}

async function rateLimit(env, key, limit) {
  const current = Number(await env.DB.get(key)) || 0;
  if (current >= limit) return false;
  await env.DB.put(key, String(current + 1), { expirationTtl: 900 });
  return true;
}

async function handleApi(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method;

  if (path === "/api/config" && method === "GET") {
    const cfg = await cfgFor(env);
    return J({ stock: cfg.items.map(item => item.q), price: cfg.items.map(item => item.l), fees: cfg.fees, wa: cfg.wa, freeShippingThreshold: cfg.freeShippingThreshold });
  }

  if (path === "/api/track" && method === "POST") {
    const ip = request.headers.get("cf-connecting-ip") || "unknown";
    const bucket = Math.floor(Date.now() / 900000);
    if (!await rateLimit(env, `rl:track:${ip}:${bucket}`, 10)) return J({ e: "rate_limited" }, 429);
    const body = await readBody(request);
    const id = S(body?.id, 32).toUpperCase();
    const phone = normalizePhone(body?.phone);
    if (!/^HS-\d{6}-(?:[A-F0-9]{8}|[A-F0-9]{32})$/.test(id) || !phoneOk(phone)) return J({ e: "not_found" }, 404);
    const key = await env.DB.get(`idx:id:${id}`);
    const order = key?.startsWith("o:") ? await env.DB.get(key, "json") : null;
    if (!order || normalizePhone(order.phone) !== phone) return J({ e: "not_found" }, 404);
    return J({ id: order.id, status: order.status, createdAt: order.t, zone: order.zone });
  }

  if (path === "/api/order" && method === "POST") {
    const ip = request.headers.get("cf-connecting-ip") || "unknown";
    const bucket = Math.floor(Date.now() / 900000);
    if (!await rateLimit(env, `rl:order:${ip}:${bucket}`, 20)) return J({ e: "rate_limited" }, 429);
    const body = await readBody(request);
    if (!body || !Array.isArray(body.items) || body.items.length < 1 || body.items.length > 40) return J({ e: "bad_items" }, 400);
    const token = S(body.id, 80);
    if (!/^[a-z\d-]{16,80}$/i.test(token)) return J({ e: "bad_id" }, 400);
    const existing = await env.DB.get(`o:${token}`, "json");
    if (existing) return J({ ok: 1, id: existing.id, total: existing.total, listTotal: existing.listTotal, fee: existing.fee, disc: existing.disc, items: existing.items.map(line => summarizeLine(line, existing.disc)), duplicate: 1 });

    const cfg = await cfgFor(env);
    const zoneIndex = Number(body.zone);
    if (!Number.isInteger(zoneIndex) || zoneIndex < 0 || zoneIndex >= cfg.fees.length) return J({ e: "bad_zone" }, 400);
    const normalizedPhone = normalizePhone(body.phone);
    const name = S(body.name, 80);
    const address = S(body.addr, 300);
    if (name.length < 2 || !phoneOk(normalizedPhone) || address.length < 3) return J({ e: "bad_customer" }, 400);

    const quantities = new Map();
    for (const row of body.items) {
      if (!Array.isArray(row) || row.length !== 2) return J({ e: "bad_items" }, 400);
      const index = Number(row[0]);
      const quantity = Math.floor(Number(row[1]));
      if (!Number.isInteger(index) || !cfg.items[index] || !Number.isInteger(quantity) || quantity < 1) return J({ e: "bad_items" }, 400);
      quantities.set(index, (quantities.get(index) || 0) + quantity);
    }
    if ([...quantities.values()].some(quantity => quantity > 99)) return J({ e: "bad_quantity" }, 400);
    for (const [index, quantity] of quantities) {
      const available = cfg.items[index].q;
      if (available != null && available < quantity) return J({ e: "stock", n: cfg.items[index].n }, 409);
    }

    const items = [...quantities].map(([index, quantity]) => [index, quantity, cfg.items[index].l]);
    const listTotal = items.reduce((sum, [, quantity, list]) => sum + quantity * list, 0);
    const discount = rate(listTotal);
    const id = `HS-${new Date().toISOString().slice(2, 10).replaceAll("-", "")}-${crypto.randomUUID().replaceAll("-", "").toUpperCase()}`;
    const order = {
      k: `o:${token}`, id, t: Date.now(), items, extra: [], disc: discount,
      total: 0, listTotal, fee: cfg.fees[zoneIndex], zone: ["قريبة", "متوسطة", "بعيدة"][zoneIndex],
      name, phone: normalizedPhone, addr: address, loc: S(body.loc, 100), note: S(body.note, 500),
      ref: /^[abc]$/.test(body.ref) ? body.ref : "a", status: "new", stockReserved: true,
    };
    order.expiresAt = Date.now() + 30 * 60 * 1000;
    order.expiryKey = expiryKey(order.expiresAt, token);
    order.total = orderTotal(order);
    if (cfg.freeShippingThreshold > 0 && order.total >= cfg.freeShippingThreshold) order.fee = 0;
    for (const [index, quantity] of quantities) if (cfg.items[index].q != null) cfg.items[index].q -= quantity;
    await env.DB.batch({ puts: [{ key: "cfg", value: JSON.stringify(cfg) }, orderPut(order), { key: order.expiryKey, value: order.k }, { key: `idx:id:${id}`, value: order.k }], alarmAt: order.expiresAt });
    return J({ ok: 1, id, total: order.total, listTotal, fee: order.fee, disc: discount, items: order.items.map(line => summarizeLine(line, discount)) });
  }

  if (!path.startsWith("/api/admin/")) return J({ e: "not_found" }, 404);
  const ip = request.headers.get("cf-connecting-ip") || "unknown";
  const attemptsKey = `rl:admin:${ip}:${Math.floor(Date.now() / 900000)}`;
  if ((Number(await env.DB.get(attemptsKey)) || 0) >= 10) return J({ e: "rate_limited" }, 429);
  if (!env.ADMIN_PASSWORD || request.headers.get("x-admin") !== env.ADMIN_PASSWORD) {
    await rateLimit(env, attemptsKey, 10);
    return J({ e: "auth" }, 401);
  }
  await env.DB.delete(attemptsKey);

  if (path === "/api/admin/data" && method === "GET") {
    const listing = await env.DB.list({ prefix: "o:", limit: 1000, cursor: url.searchParams.get("cursor") || undefined });
    return J({ cfg: await cfgFor(env), orders: listing.keys.map(key => ({ k: key.name, ...(key.metadata || {}) })), cursor: listing.list_complete ? null : listing.cursor });
  }

  if (path === "/api/admin/order" && method === "GET") {
    const key = S(url.searchParams.get("k"), 120);
    if (!key.startsWith("o:")) return J({ e: "bad_key" }, 400);
    const order = await env.DB.get(key, "json");
    return order ? J(order) : J({ e: "not_found" }, 404);
  }

  if (path === "/api/admin/cfg" && method === "POST") {
    const body = await readBody(request);
    if (!Array.isArray(body.items) || body.items.length !== SEED.items.length) return J({ e: "bad_config" }, 400);
    const old = await cfgFor(env);
    const cfg = {
      items: body.items.map((item, index) => ({
        b: SEED.items[index].b, n: SEED.items[index].n,
        l: Math.max(0, Math.min(1000000, Number(item.l) || 0)),
        q: Math.max(0, Math.min(1000000, Math.floor(Number(item.q) || 0))),
      })),
      disc: Math.min(90, Math.max(0, Number(body.disc) || 0)),
      fees: [0, 1, 2].map(index => Math.max(0, Math.min(100000, Number(body.fees?.[index]) || 0))),
      freeShippingThreshold: Math.max(0, Math.min(1000000, Number(body.freeShippingThreshold) || 0)),
      wa: String(body.wa || "").replace(/\D/g, "").slice(0, 15),
      shop: S(body.shop, 60), hist: old.hist || { rev: 0, cost: 0, n: 0 },
    };
    await env.DB.put("cfg", JSON.stringify(cfg));
    return J({ ok: 1 });
  }

  if (path === "/api/admin/discount" && method === "POST") {
    const body = await readBody(request);
    const key = S(body.k, 120);
    const order = await env.DB.get(key, "json");
    const discount = Number(body.d);
    if (!order || !key.startsWith("o:") || !Number.isFinite(discount) || discount < 0 || discount > 90) return J({ e: "bad_discount" }, 400);
    order.disc = discount;
    order.total = orderTotal(order);
    await saveOrder(env, order);
    return J({ ok: 1, total: order.total });
  }

  if (path === "/api/admin/delete" && method === "POST") {
    const body = await readBody(request);
    const keys = Array.isArray(body.ks) ? [...new Set(body.ks.filter(key => typeof key === "string" && key.startsWith("o:") && key.length <= 120))].slice(0, 20) : [];
    const cfg = await cfgFor(env);
    cfg.hist ||= { rev: 0, cost: 0, n: 0 };
    const deletes = [];
    for (const key of keys) {
      const order = await env.DB.get(key, "json");
      if (!order) continue;
      deletes.push(key);
      if (order.id) deletes.push(`idx:id:${order.id}`);
      if (order.expiryKey) deletes.push(order.expiryKey);
      const reserved = order.stockReserved === true || (order.stockReserved == null && live(order.status));
      order.stockReserved = reserved;
      if (reserved && order.status === "new") {
        for (const [index, quantity] of order.items) if (cfg.items[index].q != null) cfg.items[index].q += quantity;
      }
      if (live(order.status)) {
        cfg.hist.rev += order.total;
        cfg.hist.cost += order.cost || 0;
        cfg.hist.n++;
      }
    }
    await env.DB.batch({ puts: [{ key: "cfg", value: JSON.stringify(cfg) }], deletes });
    return J({ ok: 1 });
  }

  if (path === "/api/admin/add" && method === "POST") {
    const body = await readBody(request);
    const key = S(body.k, 120);
    const order = await env.DB.get(key, "json");
    const quantity = Math.floor(Number(body.q));
    if (!order || !key.startsWith("o:") || !Number.isInteger(quantity) || quantity < 1 || quantity > 999) return J({ e: "bad_item" }, 400);
    const cfg = await cfgFor(env);
    order.extra ||= [];
    if (body.i != null && body.i !== "") {
      const index = Number(body.i);
      if (!Number.isInteger(index) || !cfg.items[index]) return J({ e: "bad_item" }, 400);
      const reserved = order.stockReserved === true || (order.stockReserved == null && live(order.status));
      order.stockReserved = reserved;
      if (reserved && cfg.items[index].q != null && cfg.items[index].q < quantity) return J({ e: "stock", n: cfg.items[index].n }, 409);
      if (reserved && cfg.items[index].q != null) cfg.items[index].q -= quantity;
      const existing = order.items.find(line => line[0] === index);
      if (existing) existing[1] += quantity;
      else order.items.push([index, quantity, cfg.items[index].l]);
      if (live(order.status)) order.cost = (order.cost || 0) + quantity * unitCost(cfg, index);
    } else {
      const name = S(body.n, 80);
      const price = Math.max(0, Math.min(1000000, Number(body.p) || 0));
      const cost = Math.max(0, Math.min(1000000, Number(body.c) || 0));
      if (!name || price <= 0) return J({ e: "bad_item" }, 400);
      order.extra.push({ n: name, b: S(body.b, 40), q: quantity, p: price, c: cost, nd: !!body.nd });
      if (live(order.status)) order.cost = (order.cost || 0) + quantity * cost;
    }
    order.total = orderTotal(order);
    order.listTotal = orderListTotal(order);
    await saveCfgAndOrder(env, cfg, order);
    return J({ ok: 1, total: order.total });
  }

  if (path === "/api/admin/rm" && method === "POST") {
    const body = await readBody(request);
    const key = S(body.k, 120);
    const order = await env.DB.get(key, "json");
    if (!order || !key.startsWith("o:") || order.items.length + (order.extra || []).length < 2) return J({ e: "bad_item" }, 400);
    const cfg = await cfgFor(env);
    const reserved = order.stockReserved === true || (order.stockReserved == null && live(order.status));
    order.stockReserved = reserved;
    if (body.t === "e") {
      const index = Number(body.x);
      const item = order.extra?.[index];
      if (!Number.isInteger(index) || !item) return J({ e: "bad_item" }, 400);
      order.extra.splice(index, 1);
      if (live(order.status)) order.cost = Math.max(0, (order.cost || 0) - item.q * (item.c || 0));
    } else {
      const index = Number(body.x);
      const line = order.items[index];
      if (!Number.isInteger(index) || !line) return J({ e: "bad_item" }, 400);
      order.items.splice(index, 1);
      if (reserved && cfg.items[line[0]].q != null) cfg.items[line[0]].q += line[1];
      if (live(order.status)) order.cost = Math.max(0, (order.cost || 0) - line[1] * unitCost(cfg, line[0]));
    }
    order.total = orderTotal(order);
    order.listTotal = orderListTotal(order);
    await saveCfgAndOrder(env, cfg, order);
    return J({ ok: 1 });
  }

  if (path === "/api/admin/status" && method === "POST") {
    const body = await readBody(request);
    const key = S(body.k, 120);
    const order = await env.DB.get(key, "json");
    const next = body.s;
    if (!order || !key.startsWith("o:") || !["new", "confirmed", "delivered", "cancelled"].includes(next)) return J({ e: "bad_status" }, 400);
    const cfg = await cfgFor(env);
    const wasLive = live(order.status);
    const isLive = live(next);
    const wasReserved = order.stockReserved === true || (order.stockReserved == null && live(order.status));
    const shouldReserve = next !== "cancelled";
    if (!wasReserved && shouldReserve) {
      for (const [index, quantity] of order.items) if (cfg.items[index].q != null && cfg.items[index].q < quantity) return J({ e: "stock", n: cfg.items[index].n }, 409);
      for (const [index, quantity] of order.items) if (cfg.items[index].q != null) cfg.items[index].q -= quantity;
      order.stockReserved = true;
    } else if (wasReserved && !shouldReserve) {
      for (const [index, quantity] of order.items) if (cfg.items[index].q != null) cfg.items[index].q += quantity;
      order.stockReserved = false;
    }
    if (!wasLive && isLive) order.cost = order.items.reduce((sum, [index, quantity]) => sum + quantity * unitCost(cfg, index), 0) + (order.extra || []).reduce((sum, item) => sum + item.q * (item.c || 0), 0);
    if (wasLive && !isLive) delete order.cost;
    let scheduleAt;
    const deletes = [];
    if (next === "new" && order.status === "cancelled") {
      order.expiresAt = Date.now() + 30 * 60 * 1000;
      order.expiryKey = expiryKey(order.expiresAt, key.slice(2));
      scheduleAt = order.expiresAt;
    } else if (next !== "new" && order.expiryKey) {
      deletes.push(order.expiryKey);
      delete order.expiryKey;
      delete order.expiresAt;
    }
    order.status = next;
    await env.DB.batch({ puts: [{ key: "cfg", value: JSON.stringify(cfg) }, orderPut(order), ...(order.expiryKey && next === "new" ? [{ key: order.expiryKey, value: key }] : [])], deletes, alarmAt: scheduleAt });
    return J({ ok: 1 });
  }

  return J({ e: "not_found" }, 404);
}

export class StoreCoordinator {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.tail = Promise.resolve();
    this.db = {
      get: async (key, type) => {
        if (key.startsWith("rl:")) return env.DB.get(key, type);
        const entry = await ctx.storage.get(`app:${key}`);
        if (entry == null) return null;
        const value = typeof entry === "object" && entry !== null && "value" in entry ? entry.value : entry;
        return type === "json" ? (typeof value === "string" ? JSON.parse(value) : value) : value;
      },
      put: async (key, value, options = {}) => {
        if (key.startsWith("rl:")) return env.DB.put(key, value, options);
        return ctx.storage.put(`app:${key}`, { value: String(value), metadata: options.metadata || null });
      },
      delete: async key => key.startsWith("rl:") ? env.DB.delete(key) : ctx.storage.delete(`app:${key}`),
      batch: async ({ puts = [], deletes = [], alarmAt } = {}) => {
        await ctx.storage.transaction(async transaction => {
          for (const entry of puts) await transaction.put(`app:${entry.key}`, { value: String(entry.value), metadata: entry.metadata || null });
          for (const key of deletes) await transaction.delete(`app:${key}`);
        });
        if (alarmAt) {
          const current = await ctx.storage.getAlarm();
          if (!current || alarmAt < current) await ctx.storage.setAlarm(alarmAt);
        }
      },
      list: async ({ prefix = "", limit = 1000, cursor } = {}) => {
        const safeLimit = Math.min(1000, Math.max(1, Number(limit) || 1000));
        const options = { prefix: `app:${prefix}`, limit: safeLimit + 1 };
        if (cursor) options.startAfter = `app:${cursor}`;
        const rows = await ctx.storage.list(options);
        const entries = [...rows.entries()];
        const page = entries.slice(0, safeLimit).map(([key, value]) => ({ name: key.slice(4), metadata: value?.metadata || {} }));
        const complete = entries.length <= safeLimit;
        return { keys: page, list_complete: complete, cursor: complete ? null : page[page.length - 1].name };
      },
    };
  }

  async migrateLegacy() {
    if (await this.ctx.storage.get("system:migrated")) return;
    if (!(await this.ctx.storage.get("system:cfg-copied"))) {
      const oldConfig = await this.env.DB.get("cfg", "json");
      if (oldConfig) await this.ctx.storage.put("app:cfg", { value: JSON.stringify(oldConfig), metadata: null });
      await this.ctx.storage.put("system:cfg-copied", true);
    }
    let cursor = await this.ctx.storage.get("system:orders-cursor") || undefined;
    while (true) {
      const page = await this.env.DB.list({ prefix: "o:", limit: 1000, cursor });
      const rows = await Promise.all(page.keys.map(async key => ({
        key: `app:${key.name}`,
        entry: { value: await this.env.DB.get(key.name), metadata: key.metadata || null },
      })));
      for (let index = 0; index < rows.length; index += 100) {
        const batch = Object.fromEntries(rows.slice(index, index + 100).map(row => [row.key, row.entry]));
        if (Object.keys(batch).length) await this.ctx.storage.put(batch);
      }
      if (page.list_complete) break;
      cursor = page.cursor;
      await this.ctx.storage.put("system:orders-cursor", cursor);
    }
    await this.ctx.storage.delete("system:orders-cursor");
    await this.ctx.storage.put("system:migrated", true);
  }

  async ensureTrackingIndex() {
    if (await this.ctx.storage.get("system:tracking-indexed")) return;
    let cursor = await this.ctx.storage.get("system:tracking-cursor") || undefined;
    while (true) {
      const page = await this.ctx.storage.list({ prefix: "app:o:", limit: 501, ...(cursor ? { startAfter: cursor } : {}) });
      const entries = [...page.entries()];
      const orders = entries.slice(0, 500).flatMap(([key, stored]) => {
        try {
          const value = stored && typeof stored === "object" && "value" in stored ? stored.value : stored;
          const order = typeof value === "string" ? JSON.parse(value) : value;
          return order?.id && order?.k ? [[`app:idx:id:${order.id}`, { value: order.k, metadata: null }]] : [];
        } catch { return []; }
      });
      for (let index = 0; index < orders.length; index += 100) await this.ctx.storage.put(Object.fromEntries(orders.slice(index, index + 100)));
      if (entries.length <= 500) break;
      cursor = entries[499][0];
      await this.ctx.storage.put("system:tracking-cursor", cursor);
    }
    await this.ctx.storage.delete("system:tracking-cursor");
    await this.ctx.storage.put("system:tracking-indexed", true);
  }

  async expireOrders() {
    const env = { ...this.env, DB: this.db };
    let processed = 0;
    while (true) {
      const rows = await this.ctx.storage.list({ prefix: "app:expiry:", limit: 1 });
      const first = rows.entries().next();
      if (first.done) {
        await this.ctx.storage.deleteAlarm();
        return;
      }
      const [storedKey, storedValue] = first.value;
      const expiryAt = Number(storedKey.slice("app:expiry:".length).split(":")[0]);
      if (expiryAt > Date.now()) {
        await this.ctx.storage.setAlarm(expiryAt);
        return;
      }
      const key = storedValue?.value;
      const order = key ? await this.db.get(key, "json") : null;
      if (order && order.status === "new" && order.stockReserved) {
        const cfg = await cfgFor(env);
        for (const [index, quantity] of order.items) if (cfg.items[index].q != null) cfg.items[index].q += quantity;
        order.status = "cancelled";
        order.stockReserved = false;
        order.expired = true;
        delete order.expiryKey;
        delete order.expiresAt;
        await this.db.batch({ puts: [{ key: "cfg", value: JSON.stringify(cfg) }, orderPut(order)], deletes: [storedKey.slice(4)] });
      } else {
        await this.ctx.storage.delete(storedKey);
      }
      processed++;
      if (processed >= 100) {
        await this.ctx.storage.setAlarm(Date.now() + 1000);
        return;
      }
    }
  }

  async fetch(request) {
    const operation = this.tail.then(async () => {
      try {
        await this.migrateLegacy();
        if (new URL(request.url).pathname === "/api/track") await this.ensureTrackingIndex();
        return await handleApi(request, { ...this.env, DB: this.db });
      } catch (error) {
        const message = error?.message === "request_too_large" ? "request_too_large" : "internal_error";
        return J({ e: message }, message === "request_too_large" ? 413 : 500);
      }
    });
    this.tail = operation.catch(() => undefined);
    return operation;
  }

  async alarm() {
    const operation = this.tail.then(() => this.expireOrders());
    this.tail = operation.catch(() => undefined);
    return operation;
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/")) {
      const response = await env.ASSETS.fetch(request);
      return withSecurityHeaders(response);
    }
    const coordinator = env.COORDINATOR.get(env.COORDINATOR.idFromName("store"));
    return withSecurityHeaders(await coordinator.fetch(request));
  },
};

function withSecurityHeaders(response) {
  const headers = new Headers(response.headers);
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("X-Frame-Options", "DENY");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(self)");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}
