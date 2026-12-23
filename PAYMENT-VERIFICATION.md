# VIERO payment verification

## Current channel evidence

On 23 December 2026 both VIERO channel listings returned only Vorkasse and Direktüberweisung after invoice and direct debit were unassigned. The table retains planned methods. See docs/VIERO-20261223-CUTOVER.md. The requested checkout includes only the following options in this order.

| Checkout | Technical name and channel evidence | Conditions |
| --- | --- | --- |
| Karte | Dedicated `viero_stripe_card` missing | Isolated test deployment only. Never reuse Lastschrift or an existing provider handler. |
| Direkte Banküberweisung | `direktueberweisung` • `019c51beefce705f86f79de901ca72ac` | Manual. Exact ID, verified bank instructions and VIERO_DIRECT_TRANSFER_VERIFIED required. Reference is the order number alone. |
| Rechnung | `payment_invoicepayment` • `f5ca16792f564fb4aec86173a704dcdc` | Always valid (Default) in Admin. Keep VIERO_INVOICE_VERIFIED false until backend enforcement passes. |
| Vorkasse | `payment_prepayment` • `4766ba009a9c4eafad92765da7d17c22` | Default. Configured recipient and IBAN. Reference is VIERO followed by a space and the order number. |

Lastschrift remains unassigned. No wallet component is mounted. Novacolor uses separate card fields, optional saving and two manual transfer choices. Shopware's direct method and the VIERO runtime have matching recipient and IBAN. Both transfers await receipt before shipping. The direct method also permits post-order changes in Admin. Validate those separately. No merchant bank values belong in this repository.

## Shopware prerequisites

Use an isolated backend, synthetic customers, independent Redis, captured mail and disabled fulfillment. Keep production and preview on their existing credentials. Provision a separate card payment record on the isolated channel with the technical name above, a passive handler that leaves the transaction open and no provider-side capture. Disable post-order payment switching for this record. Confirm the authenticated Store API projects the channel ID, currency, customer, transaction ID, technical name, amount and state. No other plugin may charge the order.

For invoice eligibility use the same policy for availability, direct Store API order placement and later payment changes. Require an authenticated active private or approved business account and at least one earlier owned order in open, in_progress or completed state. Exclude guests, pending and unapproved business accounts, the order being retried, later purchases and cancelled orders. A prior payment need not be settled under the existing policy. Verify direct requests for ineligible users fail before enabling the storefront flag. A custom field label alone is insufficient evidence.

Both existing German customer confirmation templates guard their bank instructions with payment_prepayment. Export the text and HTML bodies to a private directory outside the repository. Run the following separately on both files with a restricted umask.

```sh
umask 077
node scripts/transfer-template.mjs < original.txt > candidate.txt
node scripts/transfer-template.mjs < original.html > candidate.html
```

The converter rejects unfamiliar or already converted branches. Compare both diffs and render all four outcomes in the staging mail sink. Verify the total, recipient and reference, with no transfer block for invoice or card. Keep payment receipt mail separate from order confirmation. Never mark manual payments paid on submission.

## Stripe test setup

1. Supply only test-mode keys in the isolated server environment using the names in .env.example. The browser receives the publishable key. Use separate least-privilege Shopware integration credentials for order and association reads and the paid transaction transition. Set the card method ID from that sandbox. The staging channel must pass the existing release checks.
2. Configure a Stripe test webhook for payment_intent.succeeded at the staging HTTPS origin plus /api/stripe/webhook. Install its signing secret server-side. Keep the storefront access-controlled and allow Stripe to reach only that signed endpoint. Use the API version pinned by the installed SDK.
3. Only after sandbox isolation and configuration have been verified, permit the sandbox through VIERO_STRIPE_TEST_VERIFIED. Production and live Stripe keys cannot enable this adapter. A live rollout requires a separate reviewed change after acceptance.
4. Use Stripe test cards for success, 3DS challenge, failed authentication and declines. Verify explicit consent, guest exclusion, account isolation, reuse, session expiry, redirects, repeat clicks, cart changes, interrupted confirmation, cancellation and webhook replay. Confirm B2C and B2B amounts match Shopware in EUR. Test the final order and payment actions with altered client inputs.
5. The card selection stores a short-lived Stripe method reference and masked suffix under the session and review. Confirmation follows order placement. Redis preserves one PaymentIntent ID per channel and order. The server verifies webhook signatures, retrieves the intent and captured charge, matches the order and transaction and re-reads the Shopware state after transition. A browser result alone cannot settle an order. A decline leaves an open transaction for retry. A cancelled intent, multiple transactions, changed consent, ambiguous reservation or settlement mismatch requires reconciliation. Never clear a reservation or create a second charge to work around an uncertain result.

## Verification scope

Run npm test, npm run typecheck, npm run lint, npm run build and npm run release:smoke with the restricted workflow settings. Stripe SDK fixtures use synthetic HTTP responses and signed test events. These tests do not establish merchant onboarding, live Stripe capability, email delivery or Shopware rule enforcement. Follow [Namecheap operations](docs/namecheap-operations.md) for restricted deployment.
