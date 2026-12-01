import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { createAppServer } from "../server.js";
import { createMemoryStore } from "../store.js";

function signStripePayload(payload, secret, timestamp = Math.floor(Date.now() / 1000)) {
  const sig = crypto
    .createHmac("sha256", secret)
    .update(`${timestamp}.${payload}`)
    .digest("hex");
  return `t=${timestamp},v1=${sig}`;
}

async function withTestServer(opts, fn) {
  const store = createMemoryStore();
  const server = createAppServer({ store, ...opts });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  try {
    await fn(baseUrl, store);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test("auth session and entitlement flow", async () => {
  await withTestServer({ sessionSecret: "test-secret" }, async (baseUrl) => {
    const anonRes = await fetch(`${baseUrl}/api/entitlement`);
    assert.equal(anonRes.status, 200);
    assert.deepEqual(await anonRes.json(), { authenticated: false, isPro: false, source: null });

    const badAuth = await fetch(`${baseUrl}/api/auth/session`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "not-an-email" }),
    });
    assert.equal(badAuth.status, 400);

    const authRes = await fetch(`${baseUrl}/api/auth/session`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "Parent@Example.com" }),
    });
    assert.equal(authRes.status, 200);
    const { token, email } = await authRes.json();
    assert.equal(email, "parent@example.com");
    assert.ok(token);

    const entRes = await fetch(`${baseUrl}/api/entitlement`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(entRes.status, 200);
    assert.deepEqual(await entRes.json(), {
      authenticated: true,
      email: "parent@example.com",
      isPro: false,
      source: null,
    });
  });
});

test("Stripe webhook verifies signature and updates entitlement", async () => {
  const webhookSecret = "whsec_test_123";
  await withTestServer(
    { sessionSecret: "test-secret", stripeWebhookSecret: webhookSecret },
    async (baseUrl) => {
      const authRes = await fetch(`${baseUrl}/api/auth/session`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: "buyer@example.com" }),
      });
      const { token } = await authRes.json();

      const completedPayload = JSON.stringify({
        type: "checkout.session.completed",
        data: {
          object: {
            customer: "cus_123",
            subscription: "sub_123",
            customer_details: { email: "buyer@example.com" },
            metadata: { email: "buyer@example.com" },
          },
        },
      });

      const badSigRes = await fetch(`${baseUrl}/api/billing/webhook`, {
        method: "POST",
        headers: { "stripe-signature": "t=1,v1=deadbeef" },
        body: completedPayload,
      });
      assert.equal(badSigRes.status, 400);

      const goodSigRes = await fetch(`${baseUrl}/api/billing/webhook`, {
        method: "POST",
        headers: { "stripe-signature": signStripePayload(completedPayload, webhookSecret) },
        body: completedPayload,
      });
      assert.equal(goodSigRes.status, 200);

      const entAfter = await fetch(`${baseUrl}/api/entitlement`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.deepEqual(await entAfter.json(), {
        authenticated: true,
        email: "buyer@example.com",
        isPro: true,
        source: "stripe",
      });

      const cancelPayload = JSON.stringify({
        type: "customer.subscription.deleted",
        data: { object: { customer: "cus_123", id: "sub_123" } },
      });
      const cancelRes = await fetch(`${baseUrl}/api/billing/webhook`, {
        method: "POST",
        headers: { "stripe-signature": signStripePayload(cancelPayload, webhookSecret) },
        body: cancelPayload,
      });
      assert.equal(cancelRes.status, 200);

      const entCanceled = await fetch(`${baseUrl}/api/entitlement`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal((await entCanceled.json()).isPro, false);
    }
  );
});

test("Play Billing verify endpoint activates entitlement for authenticated user", async () => {
  await withTestServer({ sessionSecret: "test-secret" }, async (baseUrl) => {
    const authRes = await fetch(`${baseUrl}/api/auth/session`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "android@example.com" }),
    });
    const { token } = await authRes.json();

    const playRes = await fetch(`${baseUrl}/api/billing/play-verify`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ productId: "custom_voice_plus_monthly", purchaseToken: "tok_abc" }),
    });
    assert.equal(playRes.status, 200);
    const body = await playRes.json();
    assert.equal(body.isPro, true);
    assert.equal(body.source, "play-billing");
  });
});
