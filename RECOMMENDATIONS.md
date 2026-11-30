# Product images and project recommendations

Implemented locally, 27 November 2026. No deployment or Shopware administration writes were performed.

## Image root cause and resolution

The checkout product visual always rendered `<span>VIERO</span>`, regardless of the cart response. The header independently resolved line-item covers. The product detail gallery also appended the originally loaded product's media when a different variant was selected.

`lib/shopware/media.ts` now provides shared image validation and resolution. Cart views prefer line-item cover media, then payload media, then the exact referenced product's cover/gallery. Missing product media is fetched in a single deduplicated Store API product lookup per request. Product IDs, rather than names, identify purchased variants. Images from parents or sibling variants are never substituted by application code; inherited associations returned by Shopware remain authoritative. Non-image media, unsafe protocols and embedded credentials are rejected. Next Image handles optimization, with a branded fallback for missing or failed images. The existing `SHOPWARE_MEDIA_HOSTS` setting must include any additional Shopware media CDN domains.

## Recommendation data and behavior

Sources are evaluated in this order:

1. Native Shopware cross-selling assignments, including parent assignments when the exact variant has none. These remain optional suggestions; a group named "required" does not establish technical compatibility.
2. Explicit, reviewed product compatibility metadata with manufacturer evidence. Verified required components, accessories and enhancements are distinguished in the UI. Required components must state application and substrate conditions.
3. Category/property similarity, explicitly labeled as design discovery.
4. General catalog discovery when related results are insufficient.

The engine filters unavailable/inactive products, closeout items without stock, products without usable prices, invalid purchase limits, purchased products and their variant families, and duplicate recommendation families. Native Store API routes apply sales-channel visibility and customer pricing. For discovery parents, one batched lookup can select a concrete available variant; its size/color options are displayed. Unresolved parents link to variant selection instead of being added blindly.

The exact Erametal variant `019091fa30e970eab7b1dbb8bd5073aa` and parent `019091c88eea72e5b497a64162ab435f` returned no cross-selling assignments. The sampled variant had empty properties and custom fields. Native category discovery returned Allure, Ghibli, Krakkle and Lithos. These are optional design ideas, not verified primers, sealers or application-system components. This inspection does not establish the state of every product in the catalog.

## Shopware administration configuration

Native cross-selling can be configured on products in Shopware. Use real, active sales-channel products, ideally exact purchasable variants when an immediate add action is desired. Ensure categories, product properties, product media and variant options are maintained.

For verified system guidance, the optional JSON custom field `viero_recommendations` accepts an array of objects with these fields:

| Field | Meaning |
| --- | --- |
| `productId` | Exact 32-character Shopware target product ID |
| `kind` | `required`, `accessory`, or `enhancement` |
| `verified` | Must be `true`, set only after a qualified reviewer confirms the relationship |
| `sourceUrl` | HTTPS manufacturer evidence on vierodecoratives.com or docuproxy.cromology.it |
| `reason` | Specific German explanation, 10–240 characters |
| `applications` | Documented application terms; required for `required` rules |
| `conditions` | Application/substrate prerequisites; required for `required` rules |

Register and maintain this JSON custom field through the shop's administration integration/Admin API. Parent rules may be inherited when no variant-specific override exists for the target. A variant can provide its own rule for the same target. The code validates the metadata structure and evidence domain; it does not independently verify or interpret the linked technical document. Do not mark rules verified without reviewing the manufacturer's actual documentation and variant/application scope. No fictional technical relationships or coverage values are shipped.

## UI and checkout integration

Static cards appear on product pages, in the mini-cart, full cart and authenticated checkout. There are no recommendation carousels, navigation arrows or decorative arrow icons. Product-page recommendations are hidden after selecting a different variant until its own page is opened, so variant-specific technical guidance is not shown against the wrong selection.

The optional "Was planen Sie?" assistant captures application, area, desired finish, substrate and notes locally. Application/finish preferences reorder suggestions only when explicit product metadata matches. Missing metadata produces an honest explanation. Area, substrate and notes support consultation; they do not produce invented quantities, wet-area approvals or floor suitability claims.

Recommendation adds use the existing server-side cart action and Shopware client, minimum purchase quantity and shared mutation lock. Server recalculation drives all totals and the cart badge. The drawer stays open. Every cart action clears the checkout review cookie and revalidates the shared layout. The order button is disabled during cart changes, and an active order submission locks recommendation controls. Existing order validation, shipping, payment configuration and access checks are retained.

## Performance and failure handling

Product/media lookups are batched. Source families are bounded to three per recommendation request, with request-scoped React memoization and streamed Suspense sections. Recommendation failures render no section and do not prevent checkout. Prices are fetched with `cache: "no-store"` in the current Shopware session; there is no global customer-price cache and no browser-to-Shopware client. Discovery uses bounded queries rather than loading the complete catalog. Exhaustive ranking across every product is deliberately not attempted.

## Verification

- TypeScript: passed.
- ESLint: passed.
- Unit and mocked Store API integration suite: 50 tests passed, including existing cart, checkout review and payment policy tests.
- Production build: passed.
- Live browser: product-page recommendation add, mini-cart recommendation add, cart badge and total synchronization, multiple products, real product images, full-cart navigation, mobile cards, keyboard focus visibility and project-assistant inputs/feedback verified.
- Live Shopware: exact variant/parent cross-selling endpoints and category discovery verified using the existing API client.
- Authenticated checkout image rendering and final order submission require an approved business-account session and were not exercised. No order was submitted.
- API timeout/failure paths and missing/unsafe media were verified with mocks rather than disrupting the live backend.
- Recommendation cards stayed within mobile content bounds; the existing page shell showed a small horizontal overflow outside the recommendation content.

## Files modified for this task

- `app/(store)/produkt/[...slug]/page.tsx`
- `app/globals.css`
- `app/kasse/page.tsx`
- `app/kasse/payment-submit.tsx`
- `app/warenkorb/actions.ts`
- `app/warenkorb/page.tsx`
- `components/layout/header.tsx`
- `components/layout/mini-cart-quantity.tsx`
- `components/product/media.tsx`
- `components/product/product-experience.tsx`
- `components/product/product-experience.module.css`
- `components/product/products.tsx`
- `lib/catalog/filters.ts`
- `lib/shopware/products.ts`

## New files

- `lib/shopware/media.ts`
- `lib/shopware/cart-images.ts`
- `lib/recommendations/types.ts`
- `lib/recommendations/rules.ts`
- `lib/recommendations/engine.ts`
- `lib/recommendations/shopware.ts`
- `components/product/cart-image.tsx`
- `components/recommendations/recommendation-section.tsx`
- `components/recommendations/recommendation-card.tsx`
- `components/recommendations/recommendation-add.tsx`
- `components/recommendations/project-assistant.tsx`
- `components/recommendations/recommendations.module.css`
- `tests/recommendations.test.ts`
- `RECOMMENDATIONS.md`

Some modified files were already untracked or modified at task start. Existing unrelated work was retained.

## Upstream references

- [Shopware cross-selling Store API implementation](https://github.com/shopware/shopware/blob/trunk/src/Core/Content/Product/SalesChannel/CrossSelling/ProductCrossSellingRoute.php)
- Installed Next.js 16.4.3 documentation for Server/Client Components and revalidatePath was consulted locally.
