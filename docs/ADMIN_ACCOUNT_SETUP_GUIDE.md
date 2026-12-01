# SaySymbol — Account & Store Setup Guide (For Admin)

This guide walks through every manual account and setup step needed to:
1. Accept **web payments** for SaySymbol via **Stripe**
2. Publish **SaySymbol as an Android app** (with in-app purchases) on **Google Play**

You do **not** need any coding experience to complete this. Follow the steps in order, and use the **Checklist at the bottom** to keep track of what to send back to Alex.

> **Important Security Rule:** Never email passwords or secret API keys in plain text. Whenever possible, **invite Alex's email as an Admin/Team Member** inside the dashboard so he can log in directly, or share secrets via a password manager (1Password, Bitwarden, etc.).

---

## Before You Start: What You'll Need Ready
- **Owner's Email:** Confirm with Alex which Google/email address should own the accounts (e.g., `alexander.macintosh@gmail.com` or a dedicated business email).
- **Legal & Banking Info (for payouts & identity checks):**
  - Legal name (or registered business name) and mailing address
  - Government ID (for Google Play & Stripe identity verification)
  - Bank account routing/account details (for Stripe & Google Play payouts)
  - Tax ID (SIN / SSN / EIN / Business Number, depending on country)
- **Public Support Email:** An email address users can contact for help (this will be visible on the Google Play Store listing and Stripe receipts).

---

## Step 1: Check or Set Up Google Play Console (Android App Store)

> **Note:** Alex's **Google AI Ultra** subscription is a consumer AI plan and is **separate** from Google Play Console. It does not give Android publishing access.

### Why we need this
Google Play Console is where Android apps are uploaded, tested, and published to the Google Play Store, and where Google Play in-app purchases are configured.

### Where to go
- **Play Console:** https://play.google.com/console
- **Official Help Guide:** https://support.google.com/googleplay/android-developer/answer/6112435

### What to look for & do
1. **Check for the existing account first:**
   - Sign in at https://play.google.com/console using the Google account(s) Alex may have used years ago.
   - **If an old account appears:** Check if there are any red/yellow banners asking for **Identity Verification** or **Account details** updates (Google introduced mandatory verification for older accounts—if it wasn't completed, the account may be restricted or dormant).
   - **If no account exists (or it was closed):** Click **Create account**. There is a one-time **\$25 USD** registration fee.
2. **Account Type (Personal vs. Organization):**
   - **Personal:** Faster to set up (only requires government ID). *Heads-up:* New personal accounts must run a **14-day closed test with at least 12 opted-in testers** before Google allows public release.
   - **Organization:** No 12-tester wait, but requires a registered business and a **D-U-N-S number** (which can take 1–2 weeks to verify).
   - Confirm with Alex which one to pick if creating a new account.
3. **Set Up the Payments Profile (Merchant Account):**
   - In Play Console, look in the left sidebar under **Setup → Payments profile** (or **Settings → Payments profile**).
   - Link a bank account and complete tax/identity details so Google can pay out in-app purchase revenue.
4. **Add Alex as Admin (if you used a different email):**
   - Go to **Users and permissions → Invite new users** and give Alex **Admin (all permissions)**.

### What to send back to Alex
- [ ] Which Google email owns the Play Console account
- [ ] Whether the old account was recovered or a new one was created (and Personal vs. Organization)
- [ ] Status of **Identity Verification** and **Payments Profile** (Verified / Pending / Needs Alex's ID)
- [ ] Confirmation that Alex has **Admin** access

---

## Step 2: Set Up Stripe (Web Payments)

### Why we need this
Stripe lets users pay for SaySymbol directly on the web app (`https://saysymbol-production.up.railway.app`) using a credit/debit card, Apple Pay, or Google Pay—without paying app store fees.

### Where to go
- **Sign up:** https://dashboard.stripe.com/register
- **Dashboard:** https://dashboard.stripe.com

### What to look for & do
1. **Create the account & verify the business:**
   - Sign up and follow the **"Activate payments"** banner at the top of the dashboard.
   - Fill in business/individual details, bank account for payouts, and tax info.
   - *Tip:* You can explore the dashboard and create products in **Test Mode** (toggle in the top-right corner) even while verification is pending.
2. **Create the Initial Product & Prices:**
   - In the left sidebar, go to **Product catalog → + Add product**.
   - Create one product: **SaySymbol — Custom Voice Plus**
   - Add pricing options (you can adjust exact amounts with Alex):
     - **Monthly:** e.g., `\$5.99 USD / month` (recurring)
     - **Annual:** e.g., `\$49.00 USD / year` (recurring)
     - **Lifetime (optional):** e.g., `\$89.00 USD` (one-time)
3. **Invite Alex to the Stripe Team (Safest way to share keys):**
   - Go to **Settings (gear icon, top right) → Team and security → + Invite member**.
   - Enter Alex's email and select the **Administrator** (or **Developer**) role.

### What to send back to Alex
- [ ] Confirmation that the Stripe team invite was sent to Alex
- [ ] Status of **Account Verification / Payouts** (Active / Pending docs)
- [ ] Confirm the **Product & Price amounts** you created (or want Alex to adjust)

*(Do **not** email Stripe's `sk_live_...` Secret Key—once Alex accepts the team invite, he can copy the API keys and Price IDs directly from **Developers → API keys**.)*

---

## Step 3: Set Up RevenueCat (Recommended for Android + Web Together)

### Why we need this
Because SaySymbol will accept payments in **two places** (Google Play Billing on Android + Stripe on Web), we need a way to keep track of who has paid across both. **RevenueCat** has a free starter tier and handles both Google Play and Stripe receipts in one dashboard, saving weeks of custom billing code.

### Where to go
- **Sign up:** https://app.revenuecat.com/signup

### What to look for & do
1. Create an account and create a new project named **SaySymbol**.
2. Invite Alex to the project: go to **Project Settings → Collaborators** and add Alex's email as **Admin**.

### What to send back to Alex
- [ ] Confirmation that the RevenueCat project **SaySymbol** is created and Alex is invited.

---

## Step 4: Hosting, Domain & Legal Info Check

### Why we need this
Both Google Play and Stripe require public **Privacy Policy**, **Terms of Service**, and **Support Contact** information before they approve live payments or app store listings.

### Where to go / What to check
- **Current Live App:** https://saysymbol-production.up.railway.app
- **Domain (Optional):** If you want a custom domain (like `saysymbol.com` or `saysymbol.app`), check availability at a registrar (e.g., Cloudflare Registrar, Namecheap, or Porkbun). *Note: Not strictly required to start testing, but strongly recommended before public launch.*

### What to send back to Alex
- [ ] **Support Email** to list publicly on Google Play and Stripe (e.g., `support@saysymbol.app` or a dedicated Gmail)
- [ ] **Developer / Company Name** to display on the Google Play Store (e.g., `SaySymbol` or `Alexander MacIntosh`)
- [ ] Decision on **Custom Domain** (buying one now vs. using `saysymbol-production.up.railway.app` for now)

---

## Step 5: Gather Google Play Store Assets & Closed Testers

Once the Play Console account is active, Google Play will ask for a few store-listing items before publishing:

1. **App Icon:** `512 × 512 px` PNG (no transparency)
2. **Feature Graphic:** `1024 × 500 px` PNG or JPG (banner shown at the top of the Play Store listing)
3. **Screenshots:** At least 2–4 phone screenshots (`16:9` or `9:16`) — we already have demo assets in the repo (`deliverables/saysymbol-demo-pack`) that Alex can adapt if needed.
4. **Closed Testing Emails (Only if using a NEW Personal Play Console account):**
   - Collect **12+ Gmail addresses** (friends, family, colleagues) who are willing to tap an opt-in link and keep the app installed for 14 days.

---

## Quick Handoff Checklist (Copy & Reply to Alex)

```text
1. Google Play Console:
   - Status: [Recovered old account / Created new Personal / Created new Organization]
   - Owner email:
   - Verification & Payments Profile status:
   - Alex invited as Admin? [Yes / N/A]

2. Stripe:
   - Account created & verification status:
   - Alex invited as Team Admin? [Yes / No]
   - Prices created:

3. RevenueCat:
   - Project created & Alex invited? [Yes / No]

4. Public Store / Legal Details:
   - Public Support Email:
   - Public Developer / Business Name:
   - Custom domain? [Yes: ____ / Not yet]
   - 12+ Tester Gmail addresses (if needed): [Attached / In progress]
```
