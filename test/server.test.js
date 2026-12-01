import test from "node:test";
import assert from "node:assert/strict";
import { createAppServer } from "../server.js";

async function withServer(fn) {
  const server = createAppServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  try {
    await fn(baseUrl);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test("serves privacy.html and terms.html with support contact", async () => {
  await withServer(async (baseUrl) => {
    for (const page of ["/privacy.html", "/terms.html"]) {
      const res = await fetch(`${baseUrl}${page}`);
      assert.equal(res.status, 200, `${page} should return 200`);
      const html = await res.text();
      assert.match(html, /support@groundedscientific\.com/);
    }
  });
});

test("adds CORS headers on /api/config for Capacitor origin", async () => {
  await withServer(async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/config`, {
      headers: { Origin: "capacitor://localhost" },
    });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("access-control-allow-origin"), "*");
  });
});
