import { test } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { proxy } from "../proxy";

test("legacy order email links stay private and use only the configured Shopware host", async () => {
  const prior = process.env.SHOPWARE_STORE_API_URL;
  process.env.SHOPWARE_STORE_API_URL =
    "https://shopware.viero-deutschland.de/store-api";
  try {
    const path = "/account/order/" + "ab_C-123".repeat(4);
    const origin = "https://viero-deutschland.de";
    for (const suffix of ["", "/?lang=de"]) {
      for (const method of ["GET", "HEAD"]) {
        const response = await proxy(
          new NextRequest(origin + path + suffix, { method }),
        );
        assert.equal(response.status, 307);
        assert.equal(
          response.headers.get("location"),
          "https://shopware.viero-deutschland.de" + path + suffix,
        );
        assert.match(response.headers.get("cache-control")!, /no-store/);
        assert.equal(response.headers.get("referrer-policy"), "no-referrer");
        assert.equal(response.headers.get("x-robots-tag"), "noindex");
      }
    }
    for (const [url, method] of [
      [path, "POST"],
      [path + "/edit", "GET"],
      ["/account/order/invalid", "GET"],
    ]) {
      const response = await proxy(new NextRequest(origin + url, { method }));
      assert.equal(response.headers.get("location"), null);
    }
  } finally {
    if (prior === undefined) delete process.env.SHOPWARE_STORE_API_URL;
    else process.env.SHOPWARE_STORE_API_URL = prior;
  }
});
