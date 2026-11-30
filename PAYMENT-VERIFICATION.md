# Viero payment delivery report

## Architecture and scope

Viero runs a Next.js App Router storefront. Server actions call Shopware's Store API using a server-side sales-channel key and the customer's HTTP-only context cookie. The existing B2B account requirement applies to all purchases. Shopware owns orders, transactions, payment handling and order emails. Direct read-only queries to both payment-method listings on 27 November 2026 returned only Vorkasse (`payment_prepayment`). The API description contained no IBAN and the method had no custom fields. This read establishes sales-channel availability only. The installed plugin inventory, mail templates, bank settings, provider contracts and any staging environment require separate access.

| Method | Delivered | Outstanding |
| --- | --- | --- |
| Vorkasse | Existing Shopware method. The open-payment confirmation displays the order number and amount in order currency. If configured, it also displays approved recipient, IBAN and optional BIC. | Verify the actual bank details, email and open transaction in staging. |
| Kauf auf Rechnung | Storefront filters by Shopware's native invoice technical name, authenticated customer and qualifying order history. The same policy runs again during selection and order submission. | The channel does not advertise invoice. Install equivalent backend enforcement and verify direct Store API and post-order method changes before activation. |
| Direktüberweisung | Storefront supports a configured Shopware method ID; channel activation remains outstanding. | Identify an approved merchant integration offering instant bank payment for Viero's market, currency and headless checkout. |
| Kreditkarte | Storefront supports a configured Shopware method ID and hosted redirect; channel activation remains outstanding. | Verify the official provider's hosted/tokenized Visa and Mastercard flow, SCA and 3DS in its sandbox. |
| Apple Pay and Google Pay | Unavailable in this channel. | Verify merchant/device eligibility, domain registration, official provider SDK support and real-device sandbox authorization. |

The storefront supports Vorkasse, Rechnung, Direktüberweisung and Kreditkarte. Configure `SHOPWARE_DIRECT_TRANSFER_METHOD_ID` and `SHOPWARE_CREDIT_CARD_METHOD_ID` with the corresponding Shopware payment-method IDs. Only methods returned as available by the sales channel are shown. Provider integrations must support Shopware’s headless `/handle-payment` redirect flow. No card fields or provider credentials are collected by the storefront. Wallets are outside this scope.

## Eligibility and payment integrity

For invoice, the registered customer must have an earlier order in `open`, `in_progress` or `completed`. Payment settlement is not an additional requirement: Rechnung is available from the second non-cancelled order. Unknown or unavailable history fails closed. History is paginated. When retrying payment, the current order is excluded. Enforce the same rule in Shopware to cover direct Store API requests and post-order payment changes.

Before requesting payment, Viero retrieves the order in the authenticated customer's context, checks ownership, compares the transaction amount with the order total, and checks order, transaction and method eligibility. A browser return reads the order from Shopware. The storefront does not mark it paid or trigger fulfillment. Review invalidation includes cart prices, currency, addresses, shipping and payment method. Buttons disable while submitting. Cross-request idempotency, concurrent order placement, provider callback authentication and replay handling must be verified at the installed Shopware/provider backend. There is no local webhook receiver or raw card collection.

## Changed files

- lib/shopware/invoice.ts, checkout.ts, payment.ts and checkout-review.ts implement eligibility, method filtering, payment validation and currency-aware review.
- app/kasse/checkout-fields.tsx, page.tsx, bestellung/page.tsx and payment-submit.tsx present German payment choices, instructions and pending states.
- app/warenkorb/actions.ts invokes the payment validation before Shopware handles payment.
- tests/payment-policy.test.ts and tests/checkout-review.test.ts cover payment policy and invalidated reviews.
- .env.example documents optional server-only transfer details. No package changes.

## Verification and production gates

Automated tests use synthetic responses and no real transactions. They cover guests, first and returning customers, cancelled/unpaid/refunded orders, forced invoice attempts at payment initiation, ownership, amount mismatch, completed/pending transactions, and changed review currency/session. They do not exercise a deployed backend, provider redirects, webhook signing/replays, simultaneous submissions or wallet devices.

1. Obtain a Shopware staging channel, backend version and plugin inventory, plus one approved provider's sandbox. Share credentials through the project's secret manager.
2. Configure native invoice with a Shopware backend rule/validator enforcing the same qualifying history, including cart placement and post-order changes. Test direct requests and cross-customer access before making the method available.
3. Verify the approved bank data source. When supplying display values via deployment configuration, set VIERO_TRANSFER_RECIPIENT and VIERO_TRANSFER_IBAN together, with VIERO_TRANSFER_BIC where applicable. Use matching approved details in the Shopware order confirmation email and verify delivery, amount, currency and order reference. No live email template has been edited.
4. Configure the approved provider's official integration in staging, including test credentials, HTTPS return URLs, signed webhook secrets, domain verification, available methods and customer rules. Bind payment attempts to the order, amount and currency, verify retry and concurrency behaviour, and grant fulfillment only on trusted backend transitions.
5. Test successful, failed, cancelled and pending outcomes, invalid signatures, duplicate events, interrupted sessions and refunds. Check desktop, tablet, iOS Safari/Apple Pay and Android Chrome/Google Pay. Verify Vorkasse stays unpaid until reconciled.
6. Review results and obtain explicit deployment authorization before enabling production methods. No live credentials, bank settings, orders or payment configurations were changed during this work.

## Shopware Administration findings

Shopware 6.6.10.4 lists Vorkasse as the sole assigned method and default on the Viero channel. The globally active Rechnung record uses technical name `payment_invoicepayment`; its availability-rule field is empty. The Viero channel has a custom-field tab named “Rechnung nach XY Bestellungen”, but that label alone does not establish backend enforcement. The custom “Direktüberweisung” description specifies a manual transfer and dispatch after receipt. Its bank details belong to that method and have not been verified for Viero Vorkasse. PayPal and PayPal invoice records are present and inactive in the payment overview. This does not establish merchant onboarding or wallet eligibility.

## Checkout availability recheck — 30 November 2026

Read-only calls to both Store API payment listings now return active Vorkasse, Direktüberweisung (`direktueberweisung`), Rechnung and Lastschrift. The storefront recognizes the verified custom transfer technical name without an environment override. Its manual-transfer open state does not prompt repeated payment initiation. Rechnung remains conditional on the registered customer's earlier non-cancelled order. Lastschrift is outside the requested methods; Kreditkarte is absent from the API listings and still requires a provider method. These results supersede the earlier sales-channel availability findings above. No Shopware configuration or orders were changed.
