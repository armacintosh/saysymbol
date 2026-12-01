import crypto from "node:crypto";

/**
 * In-memory entitlement store for unit tests and local dev without DATABASE_URL.
 */
export function createMemoryStore() {
  const users = new Map(); // email -> { id, email, isPro, source, stripeCustomerId }

  return {
    async init() {},
    async upsertUser(email) {
      const normalized = email.trim().toLowerCase();
      if (!users.has(normalized)) {
        users.set(normalized, {
          id: crypto.randomUUID(),
          email: normalized,
          isPro: false,
          source: null,
          stripeCustomerId: null,
        });
      }
      return users.get(normalized);
    },
    async getEntitlement(email) {
      const u = users.get(email.trim().toLowerCase());
      if (!u) return { isPro: false, source: null, stripeCustomerId: null };
      return { isPro: u.isPro, source: u.source, stripeCustomerId: u.stripeCustomerId };
    },
    async setEntitlement(email, { isPro, source, stripeCustomerId = null }) {
      const u = await this.upsertUser(email);
      u.isPro = Boolean(isPro);
      u.source = isPro ? source : null;
      if (stripeCustomerId) u.stripeCustomerId = stripeCustomerId;
      return { isPro: u.isPro, source: u.source, stripeCustomerId: u.stripeCustomerId };
    },
    async revokeByStripeCustomer(customerId) {
      for (const u of users.values()) {
        if (u.stripeCustomerId === customerId) {
          u.isPro = false;
          u.source = null;
        }
      }
    },
  };
}

/**
 * PostgreSQL entitlement store for Railway production.
 */
export async function createPostgresStore(databaseUrl) {
  const { Pool } = await import("pg");
  const pool = new Pool({
    connectionString: databaseUrl,
    ssl: databaseUrl.includes("localhost") ? false : { rejectUnauthorized: false },
  });

  return {
    async init() {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS users (
          id UUID PRIMARY KEY,
          email TEXT UNIQUE NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE TABLE IF NOT EXISTS entitlements (
          email TEXT PRIMARY KEY REFERENCES users(email) ON DELETE CASCADE,
          is_pro BOOLEAN NOT NULL DEFAULT FALSE,
          source TEXT,
          stripe_customer_id TEXT,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
    },
    async upsertUser(email) {
      const normalized = email.trim().toLowerCase();
      const id = crypto.randomUUID();
      await pool.query(
        `INSERT INTO users (id, email) VALUES ($1, $2) ON CONFLICT (email) DO NOTHING`,
        [id, normalized]
      );
      await pool.query(
        `INSERT INTO entitlements (email, is_pro) VALUES ($1, FALSE) ON CONFLICT (email) DO NOTHING`,
        [normalized]
      );
      return { email: normalized };
    },
    async getEntitlement(email) {
      const normalized = email.trim().toLowerCase();
      const res = await pool.query(
        `SELECT is_pro, source, stripe_customer_id FROM entitlements WHERE email = $1`,
        [normalized]
      );
      const row = res.rows[0];
      if (!row) return { isPro: false, source: null, stripeCustomerId: null };
      return {
        isPro: Boolean(row.is_pro),
        source: row.source || null,
        stripeCustomerId: row.stripe_customer_id || null,
      };
    },
    async setEntitlement(email, { isPro, source, stripeCustomerId = null }) {
      const normalized = email.trim().toLowerCase();
      await this.upsertUser(normalized);
      await pool.query(
        `UPDATE entitlements
         SET is_pro = $2,
             source = $3,
             stripe_customer_id = COALESCE($4, stripe_customer_id),
             updated_at = NOW()
         WHERE email = $1`,
        [normalized, Boolean(isPro), isPro ? source : null, stripeCustomerId]
      );
      return this.getEntitlement(normalized);
    },
    async revokeByStripeCustomer(customerId) {
      await pool.query(
        `UPDATE entitlements SET is_pro = FALSE, source = NULL, updated_at = NOW() WHERE stripe_customer_id = $1`,
        [customerId]
      );
    },
  };
}
