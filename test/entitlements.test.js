import test from "node:test";
import assert from "node:assert/strict";
import {
  FREE_CUSTOM_TILE_LIMIT,
  countCustomTiles,
  canCreateCustomTile,
  chooseBillingChannel,
} from "../public/entitlements.js";

test("countCustomTiles counts only custom-flagged tiles across boards", () => {
  const boards = {
    home: {
      id: "home",
      tiles: [
        { id: "1", label: "I" },
        { id: "2", label: "Dad", custom: true },
      ],
    },
    food: {
      id: "food",
      tiles: [
        { id: "3", label: "pizza", custom: true },
        { id: "4", label: "water" },
      ],
    },
  };
  assert.equal(countCustomTiles(boards), 2);
});

test("canCreateCustomTile enforces 15-tile limit on Free and allows unlimited on Pro", () => {
  const tiles = Array.from({ length: FREE_CUSTOM_TILE_LIMIT }, (_, i) => ({
    id: `c${i}`,
    label: `tile ${i}`,
    custom: true,
  }));
  const boards = { home: { id: "home", tiles } };

  const freeCheck = canCreateCustomTile(boards, false);
  assert.equal(freeCheck.allowed, false);
  assert.equal(freeCheck.used, 15);
  assert.equal(freeCheck.remaining, 0);

  const proCheck = canCreateCustomTile(boards, true);
  assert.equal(proCheck.allowed, true);
  assert.equal(proCheck.remaining, Infinity);
});

test("chooseBillingChannel selects play-billing on Capacitor native and stripe on web", () => {
  assert.equal(chooseBillingChannel(undefined), "stripe");
  assert.equal(chooseBillingChannel({ isNativePlatform: () => false }), "stripe");
  assert.equal(chooseBillingChannel({ isNativePlatform: () => true }), "play-billing");
});
