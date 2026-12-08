import { test } from "node:test";
import assert from "node:assert/strict";

const store = new Map<string, string>();
(globalThis as unknown as { window: unknown }).window = {
  localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) },
  addEventListener() {},
  removeEventListener() {},
};
const { rememberProduct, getRecentlyViewed, clearRecentlyViewed } = await import("./recentlyViewed.ts");
const p = (id: string) => ({ id }) as Parameters<typeof rememberProduct>[0];

test("recently viewed: newest first, no duplicates, capped at 12, clearable", () => {
  for (let i = 1; i <= 14; i++) rememberProduct(p(`p${i}`));
  rememberProduct(p("p5"));
  const ids = getRecentlyViewed().map((x) => x.id);
  assert.equal(ids.length, 12);
  assert.equal(ids[0], "p5");
  assert.equal(ids.filter((id) => id === "p5").length, 1);
  assert.ok(!ids.includes("p1") && !ids.includes("p2"));
  clearRecentlyViewed();
  assert.deepEqual(getRecentlyViewed(), []);
});
