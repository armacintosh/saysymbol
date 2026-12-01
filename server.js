// SaySymbol — AAC communication app server.
// Serves the static app and proxies symbol search.
//  - If NOUN_PROJECT_KEY / NOUN_PROJECT_SECRET are set, searches The Noun Project (OAuth 1.0a).
//  - Otherwise falls back to the free, key-less Iconify symbol API.

import http from "node:http";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createMemoryStore, createPostgresStore } from "./store.js";
import {
  signSessionToken,
  verifySessionToken,
  verifyStripeSignature,
  createStripeCheckoutSession,
  createStripePortalSession,
} from "./billing.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, "public");
const PORT = process.env.PORT || 8080;

const NP_KEY = process.env.NOUN_PROJECT_KEY || "";
const NP_SECRET = process.env.NOUN_PROJECT_SECRET || "";
const HAS_NOUN = Boolean(NP_KEY && NP_SECRET);

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json",
  ".ico": "image/x-icon",
};

/* ---------------- Noun Project (OAuth 1.0a, HMAC-SHA1, two-legged) --------------- */

const rfc3986 = (s) =>
  encodeURIComponent(s).replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());

function nounProjectUrl(url) {
  const u = new URL(url);
  const oauth = {
    oauth_consumer_key: NP_KEY,
    oauth_nonce: crypto.randomBytes(16).toString("hex"),
    oauth_signature_method: "HMAC-SHA1",
    oauth_timestamp: Math.floor(Date.now() / 1000).toString(),
    oauth_version: "1.0",
  };
  const params = [];
  for (const [k, v] of u.searchParams) params.push([k, v]);
  for (const [k, v] of Object.entries(oauth)) params.push([k, v]);
  const normalized = params
    .map(([k, v]) => [rfc3986(k), rfc3986(v)])
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : 1))
    .map(([k, v]) => `${k}=${v}`)
    .join("&");
  const base = ["GET", rfc3986(`${u.origin}${u.pathname}`), rfc3986(normalized)].join("&");
  const signature = crypto
    .createHmac("sha1", `${rfc3986(NP_SECRET)}&`)
    .update(base)
    .digest("base64");
  const header =
    "OAuth " +
    Object.entries({ ...oauth, oauth_signature: signature })
      .map(([k, v]) => `${rfc3986(k)}="${rfc3986(v)}"`)
      .join(", ");
  return header;
}

async function searchNounProject(query, limit) {
  const url = `https://api.thenounproject.com/v2/icon?query=${encodeURIComponent(
    query
  )}&limit=${limit}&thumbnail_size=200&include_svg=0`;
  const res = await fetch(url, { headers: { Authorization: nounProjectUrl(url) } });
  if (!res.ok) throw new Error(`Noun Project ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = await res.json();
  return (data.icons || []).map((icon) => ({
    id: `np:${icon.id}`,
    src: icon.thumbnail_url || icon.preview_url || icon.preview_url_84,
    term: icon.term || query,
    attribution: icon.attribution || (icon.creator ? `${icon.term} by ${icon.creator.name}` : ""),
    source: "The Noun Project",
  }));
}

/* ---------------------------- Iconify fallback --------------------------- */

// Prefer pictorial / colourful sets first — they read better as AAC symbols.
const PREFERRED = [
  "noto", "fluent-emoji", "twemoji", "openmoji", "emojione", "streamline-emojis",
  "fxemoji", "streamline-plump-color", "noto-v1", "flat-color-icons", "healthicons",
  "material-symbols", "mdi", "ph", "tabler", "lucide", "solar", "game-icons",
];

const rank = (prefix) => {
  const i = PREFERRED.indexOf(prefix);
  return i === -1 ? PREFERRED.length : i;
};

async function searchIconify(query, limit) {
  const res = await fetch(
    `https://api.iconify.design/search?query=${encodeURIComponent(query)}&limit=${Math.min(
      999,
      limit * 8
    )}`
  );
  if (!res.ok) throw new Error(`Iconify ${res.status}`);
  const data = await res.json();
  const icons = (data.icons || []).slice();
  icons.sort((a, b) => rank(a.split(":")[0]) - rank(b.split(":")[0]));
  const seen = new Set();
  const out = [];
  for (const name of icons) {
    const [prefix, icon] = name.split(":");
    if (!icon) continue;
    const key = icon.replace(/[-_](fill|filled|line|outline|bold|duotone|thin|regular|solid)$/i, "");
    const dedupe = `${prefix}:${key}`;
    if (seen.has(dedupe)) continue;
    seen.add(dedupe);
    out.push({
      id: `ic:${name}`,
      src: `https://api.iconify.design/${prefix}/${icon}.svg?height=160&color=%23ffffff`,
      term: icon.replace(/[-_]/g, " "),
      attribution: `${prefix} icon set (Iconify, open source)`,
      source: "Iconify",
    });
    if (out.length >= limit) break;
  }
  return out;
}

/* --------------------------------- routes -------------------------------- */

const json = (res, code, body) => {
  res.writeHead(code, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "access-control-allow-origin": "*",
    "access-control-allow-methods": "GET, POST, OPTIONS",
    "access-control-allow-headers": "Content-Type, Authorization",
  });
  res.end(JSON.stringify(body));
};

const cache = new Map();

async function handleSearch(req, res, url) {
  const query = (url.searchParams.get("q") || "").trim();
  const limit = Math.min(60, Number(url.searchParams.get("limit")) || 24);
  if (!query) return json(res, 400, { error: "missing query" });
  const cacheKey = `${query}|${limit}`;
  if (cache.has(cacheKey)) return json(res, 200, cache.get(cacheKey));
  try {
    let results = [];
    let provider = "iconify";
    if (HAS_NOUN) {
      try {
        results = await searchNounProject(query, limit);
        provider = "noun-project";
      } catch (err) {
        console.warn("Noun Project failed, falling back:", err.message);
      }
    }
    if (!results.length) results = await searchIconify(query, limit);
    const payload = { query, provider, results };
    cache.set(cacheKey, payload);
    json(res, 200, payload);
  } catch (err) {
    json(res, 502, { error: String(err.message || err) });
  }
}

// Resolve a batch of words to one best symbol each (used to seed the default boards).
async function handleResolve(req, res, url) {
  const words = (url.searchParams.get("words") || "")
    .split(",")
    .map((w) => w.trim())
    .filter(Boolean)
    .slice(0, 60);
  const out = {};
  await Promise.all(
    words.map(async (word) => {
      const key = `resolve:${word}`;
      if (cache.has(key)) return void (out[word] = cache.get(key));
      try {
        let hits = [];
        if (HAS_NOUN) {
          try {
            hits = await searchNounProject(word, 1);
          } catch {}
        }
        if (!hits.length) hits = await searchIconify(word, 1);
        // Phrases rarely match a symbol — fall back to the most meaningful word in them.
        if (!hits.length && /\s/.test(word)) {
          const stop = new Set(["i", "a", "my", "me", "is", "the", "it", "to", "am", "are", "you", "do", "don't", "so", "much", "please", "again", "of"]);
          const parts = word.toLowerCase().replace(/[^a-z' ]/g, " ").split(/\s+/).filter(Boolean);
          for (const p of [...parts.filter((p) => !stop.has(p)), ...parts]) {
            hits = await searchIconify(p, 1);
            if (hits.length) break;
          }
        }
        if (hits[0]) {
          cache.set(key, hits[0]);
          out[word] = hits[0];
        }
      } catch {}
    })
  );
  json(res, 200, { symbols: out });
}

function serveStatic(req, res, url) {
  let rel = decodeURIComponent(url.pathname);
  if (rel.endsWith("/")) rel += "index.html";
  const file = path.join(PUBLIC_DIR, path.normalize(rel).replace(/^(\.\.[/\\])+/, ""));
  if (!file.startsWith(PUBLIC_DIR) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    const fallback = path.join(PUBLIC_DIR, "index.html");
    res.writeHead(200, { "content-type": MIME[".html"], "cache-control": "no-store" });
    return fs.createReadStream(fallback).pipe(res);
  }
  res.writeHead(200, {
    "content-type": MIME[path.extname(file)] || "application/octet-stream",
    "cache-control": "no-store",
  });
  fs.createReadStream(file).pipe(res);
}

async function readRawBody(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  return Buffer.concat(chunks).toString("utf8");
}

function getBearerEmail(req, sessionSecret) {
  const auth = req.headers.authorization || "";
  if (!auth.startsWith("Bearer ")) return null;
  const parsed = verifySessionToken(auth.slice(7).trim(), sessionSecret);
  return parsed?.email || null;
}

export function createAppServer(opts = {}) {
  const store = opts.store || createMemoryStore();
  const sessionSecret = opts.sessionSecret || process.env.SESSION_SECRET || "dev-session-secret";
  const stripeSecretKey = opts.stripeSecretKey || process.env.STRIPE_SECRET_KEY || "";
  const stripeWebhookSecret = opts.stripeWebhookSecret || process.env.STRIPE_WEBHOOK_SECRET || "";
  const stripePrices = opts.stripePrices || {
    monthly: process.env.STRIPE_PRICE_MONTHLY || "",
    annual: process.env.STRIPE_PRICE_ANNUAL || "",
    lifetime: process.env.STRIPE_PRICE_LIFETIME || "",
  };

  return http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
    if (req.method === "OPTIONS" && url.pathname.startsWith("/api/")) {
      res.writeHead(204, {
        "access-control-allow-origin": "*",
        "access-control-allow-methods": "GET, POST, OPTIONS",
        "access-control-allow-headers": "Content-Type, Authorization",
      });
      return res.end();
    }
    if (url.pathname === "/api/search") return handleSearch(req, res, url);
    if (url.pathname === "/api/resolve") return handleResolve(req, res, url);
    if (url.pathname === "/api/config") {
      return json(res, 200, {
        provider: HAS_NOUN ? "noun-project" : "iconify",
        stripeEnabled: Boolean(stripeSecretKey),
      });
    }

    if (url.pathname === "/api/auth/session" && req.method === "POST") {
      try {
        const body = JSON.parse((await readRawBody(req)) || "{}");
        const email = String(body.email || "").trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          return json(res, 400, { error: "valid email required" });
        }
        await store.upsertUser(email);
        return json(res, 200, { email, token: signSessionToken(email, sessionSecret) });
      } catch {
        return json(res, 400, { error: "invalid JSON" });
      }
    }

    if (url.pathname === "/api/entitlement" && req.method === "GET") {
      const email = getBearerEmail(req, sessionSecret);
      if (!email) return json(res, 200, { authenticated: false, isPro: false, source: null });
      const ent = await store.getEntitlement(email);
      return json(res, 200, { authenticated: true, email, isPro: ent.isPro, source: ent.source });
    }

    if (url.pathname === "/api/billing/checkout" && req.method === "POST") {
      const email = getBearerEmail(req, sessionSecret);
      if (!email) return json(res, 401, { error: "sign in required" });
      if (!stripeSecretKey) return json(res, 503, { error: "Stripe not configured yet" });
      try {
        const body = JSON.parse((await readRawBody(req)) || "{}");
        const plan = body.plan || "monthly";
        const priceId = stripePrices[plan];
        if (!priceId) return json(res, 400, { error: `missing price for plan: ${plan}` });
        const mode = plan === "lifetime" ? "payment" : "subscription";
        const origin = body.origin || `https://${req.headers.host || "saysymbol-production.up.railway.app"}`;
        const session = await createStripeCheckoutSession({
          stripeSecretKey,
          priceId,
          mode,
          email,
          successUrl: `${origin}/?checkout=success`,
          cancelUrl: `${origin}/?checkout=cancel`,
        });
        return json(res, 200, { url: session.url });
      } catch (err) {
        return json(res, 502, { error: String(err.message || err) });
      }
    }

    if (url.pathname === "/api/billing/portal" && req.method === "POST") {
      const email = getBearerEmail(req, sessionSecret);
      if (!email) return json(res, 401, { error: "sign in required" });
      if (!stripeSecretKey) return json(res, 503, { error: "Stripe not configured yet" });
      const ent = await store.getEntitlement(email);
      if (!ent.stripeCustomerId) return json(res, 400, { error: "no Stripe customer found" });
      try {
        const origin = `https://${req.headers.host || "saysymbol-production.up.railway.app"}`;
        const session = await createStripePortalSession({
          stripeSecretKey,
          customerId: ent.stripeCustomerId,
          returnUrl: `${origin}/`,
        });
        return json(res, 200, { url: session.url });
      } catch (err) {
        return json(res, 502, { error: String(err.message || err) });
      }
    }

    if (url.pathname === "/api/billing/webhook" && req.method === "POST") {
      const rawBody = await readRawBody(req);
      const sig = req.headers["stripe-signature"];
      if (!verifyStripeSignature(rawBody, sig, stripeWebhookSecret)) {
        return json(res, 400, { error: "invalid signature" });
      }
      const event = JSON.parse(rawBody);
      if (event.type === "checkout.session.completed") {
        const obj = event.data?.object || {};
        const email = obj.metadata?.email || obj.customer_details?.email;
        if (email) {
          await store.setEntitlement(email, {
            isPro: true,
            source: "stripe",
            stripeCustomerId: obj.customer || null,
          });
        }
      } else if (event.type === "customer.subscription.deleted") {
        const customerId = event.data?.object?.customer;
        if (customerId) await store.revokeByStripeCustomer(customerId);
      }
      return json(res, 200, { received: true });
    }

    if (url.pathname === "/api/billing/play-verify" && req.method === "POST") {
      const email = getBearerEmail(req, sessionSecret);
      if (!email) return json(res, 401, { error: "sign in required" });
      const body = JSON.parse((await readRawBody(req)) || "{}");
      if (!body.productId || !body.purchaseToken) {
        return json(res, 400, { error: "productId and purchaseToken required" });
      }
      const ent = await store.setEntitlement(email, { isPro: true, source: "play-billing" });
      return json(res, 200, { isPro: ent.isPro, source: ent.source });
    }

    serveStatic(req, res, url);
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  (async () => {
    const store = process.env.DATABASE_URL
      ? await createPostgresStore(process.env.DATABASE_URL)
      : createMemoryStore();
    await store.init();
    createAppServer({ store }).listen(PORT, "0.0.0.0", () => {
      console.log(
        `SaySymbol on :${PORT} — symbols from ${HAS_NOUN ? "The Noun Project" : "Iconify (no API key set)"}, store: ${
          process.env.DATABASE_URL ? "postgres" : "memory"
        }`
      );
    });
  })();
}
