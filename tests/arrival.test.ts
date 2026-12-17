import { test } from "node:test";
import assert from "node:assert/strict";
import { firstHomeArrival } from "../components/layout/arrival-session";

function visit() {
  const values = new Map<string, string>();
  return (path: string, reduced = false) =>
    firstHomeArrival(path, reduced, {
      getItem: (k) => values.get(k) ?? null,
      setItem: (k, v) => values.set(k, v),
    });
}
for (const path of [
  "/produkt/123",
  "/warenkorb",
  "/kasse",
  "/konto/registrieren",
  "/konto",
]) {
  test(
    "intro stays off on navigation, refresh, back and forward: " + path,
    () => {
      const arrive = visit();
      assert.deepEqual(
        ["/", path, path, "/", path, "/"].map((p) => arrive(p)),
        [true, false, false, false, false, false],
      );
      const direct = visit();
      assert.deepEqual(
        [path, path, "/"].map((p) => direct(p)),
        [false, false, false],
      );
    },
  );
}
test("a homepage refresh skips the intro and reduced motion never starts it", () => {
  const tab = visit();
  assert.ok(tab("/"));
  assert.equal(tab("/"), false);
  assert.equal(visit()("/", true), false);
});
