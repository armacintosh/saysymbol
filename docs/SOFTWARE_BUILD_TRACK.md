# SaySymbol — Software Build Track (Payments + Android First)

This is the engineering work track for turning **SaySymbol** (`server.js` + `public/`) into a downloadable Android app with **Google Play Billing** and **Stripe** web payments, followed by post-launch feature upgrades and tiers.

It is intentionally structured so **Phases 1 and 2 can be built immediately** while the admin sets up Google Play Console, Stripe, and RevenueCat in parallel.

---

## Current Baseline (Observed in Repo)
- **Backend:** `server.js` — zero-dependency Node 20 HTTP server proxying Iconify / The Noun Project (`/api/config`, `/api/search`, `/api/resolve`), hosted on Railway (`https://saysymbol-production.up.railway.app`).
- **Frontend:** `public/index.html`, `public/app.js`, `public/styles.css`, `public/vocabulary.js` — vanilla JS AAC symbol board using browser `speechSynthesis` and `localStorage` (`saysymbol:v1`).
- **Missing for Goal:** PWA manifest/service worker, Android wrapper, legal pages (`/privacy`, `/terms`), custom-tile gating, Stripe checkout/webhooks, Google Play Billing, and persistent user entitlements.

---

## Phase 1: PWA Foundation, Legal Pages & Android Shell
*No external accounts or API keys required — can start immediately.*

1. **Add Legal & Support Pages (`public/`):**
   - Add `public/privacy.html` and `public/terms.html` (required by both Google Play Store and Stripe).
   - Link them from the app's settings/footer.
2. **Add PWA Support (`public/`):**
   - Create `public/manifest.json` (name, short_name, icons, `display: "standalone"`, theme/background colors).
   - Add app icons (`192x192`, `512x512`).
   - Create `public/sw.js` to cache the app shell (`index.html`, `styles.css`, `app.js`, `vocabulary.js`) for reliable offline core communication.
3. **Wrap as an Android App with Capacitor:**
   - Install `@capacitor/core`, `@capacitor/cli`, and `@capacitor/android`.
   - Configure `capacitor.config.json` (`webDir: "public"`), and point API calls (`/api/search`, `/api/resolve`) to the live Railway URL when running inside the native shell.
   - Verify **Text-to-Speech (TTS)** inside Android WebView (`window.speechSynthesis` can be inconsistent across Android WebView versions; add `@capacitor-community/text-to-speech` as a fallback if needed).
   - Build and test a **debug `.apk`** on a physical Android device or emulator.

---

## Phase 2: Minimal Entitlement & Gating Logic
*Can be built and tested locally before live keys arrive.*

1. **Keep v1 Gating Simple (Free vs. Custom Voice Plus):**
   - **Free Tier:** Core starter boards + speech playback + up to **15 custom tiles**.
   - **Paid Tier (*Custom Voice Plus*):** Unlimited custom tiles (plus future cloud sync, caregiver lock, and translation).
2. **Add Entitlement State & Upgrade UI (`public/app.js`):**
   - Track custom tile count against the free cap (15) without ever blocking tap-to-speak on existing tiles.
   - Build a clean **Upgrade Modal** that shows Monthly / Annual / Lifetime options and routes to:
     - **Google Play Billing** when running inside the Android Capacitor shell.
     - **Stripe Checkout** when running on the Web / PWA.
3. **Add Lightweight Backend Persistence (`server.js` + DB):**
   - Add a small database (e.g., **PostgreSQL on Railway** or **Supabase**) to store user accounts/emails and `is_pro` entitlement status.
   - Add minimal auth (e.g., email magic-link or simple account login) so web/Stripe purchases persist across devices and browsers.

---

## Phase 3: Wire Live Payments & Store Submission
*Blocked on Admin completing `ADMIN_ACCOUNT_SETUP_GUIDE.md`.*

1. **Stripe Integration (Web):**
   - Install `stripe` SDK (or use direct Stripe REST calls) in `server.js`.
   - Implement:
     - `POST /api/billing/checkout` → creates a Stripe Checkout Session and returns the URL.
     - `POST /api/billing/webhook` → verifies `STRIPE_WEBHOOK_SECRET` and updates the user's entitlement in the DB.
     - `POST /api/billing/portal` → opens Stripe Customer Portal for managing/canceling subscriptions.
   - Test end-to-end in **Stripe Test Mode**, then switch env vars (`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_*`) to Live Mode on Railway.
2. **Google Play Billing Integration (Android):**
   - Wire **RevenueCat Capacitor SDK** (`@revenuecat/purchases-capacitor`) or a Play Billing Capacitor plugin using the product IDs created in Play Console.
   - Test purchase & restore-purchases flows using Play Console **License Testers**.
3. **Google Play Store Release:**
   - Generate a signed **`.aab` (Android App Bundle)** with release keystore (back up the keystore safely!).
   - Upload to **Internal Testing** → **Closed Testing** (12+ testers for 14 days if on a new personal account) → **Production**.
   - Fill out the **Data Safety** form and paste Tony's drafted store listing.

---

## Phase 4: Feature Upgrades & Full Tiers (Post-Launch)
*Build after Android + Payments are live and validated.*

1. **Caregiver / Setup Lock:** PIN or hold-to-unlock protection around Edit Mode and Settings so active AAC users aren't interrupted by accidental taps.
2. **Cloud Backup & Multi-Device Sync:** Sync `saysymbol:v1` boards, custom tiles, and settings to the backend DB for paid users.
3. **JSON Export / Import:** Portable board backup & sharing for families and SLPs.
4. **Foreign Language Translation (3-Layer Rollout):**
   - Pre-translated core/folder vocabulary (3–5 starter languages: e.g., Spanish, French).
   - Localized `/api/search` query translation.
   - Per-language TTS voice matching + **Sentence Strip "Translate & Speak"**.
5. **Therapist / Educator Tier (*Pro & Multi-Client*):** Multi-client profiles, shareable board templates, and clinic seat management, paired with Tony's SLP outreach campaign.
