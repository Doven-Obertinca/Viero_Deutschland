import assert from "node:assert/strict";
import { test } from "node:test";
import { hasRemoteMatch } from "next/dist/shared/lib/match-remote-pattern";
import config from "../next.config";

test("the image optimizer accepts Erametal on both Viero media hosts", () => {
  const src = new URL(
    "https://shopware.viero-deutschland.de/media/6d/0d/65/1720432956/Viero Erametal.jpg?ts=1720432956",
  );
  const allowed = (url: URL) =>
    hasRemoteMatch([], config.images?.remotePatterns ?? [], url);
  assert.ok(allowed(src));
  assert.ok(
    allowed(new URL(src.pathname + src.search, "https://viero-deutschland.de")),
  );
  assert.ok(allowed(new URL("/thumbnail/erametal.jpg", src)));
  assert.equal(allowed(new URL("/store-api/context", src)), false);
  assert.equal(allowed(new URL(src.pathname, "https://other.invalid")), false);
});
