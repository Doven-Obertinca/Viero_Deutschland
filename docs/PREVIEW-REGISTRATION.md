# Controlled Viero registration test

**A successful submission creates a real Shopware business customer and may send real emails.** Disabling the flag does not delete records. Use a protected preview and an unused mailbox you control. The address restriction is not authentication. Anyone with access who knows that address could submit it.

Deploy with the feature off. On the Namecheap preview Passenger application only, verify these server-side runtime settings and keep the existing Viero Store API key private.

```dotenv
SITE_URL=https://viero-frontend.pinkaffe.de
SHOPWARE_STORE_API_URL=https://shopware.viero-deutschland.de/store-api
SHOPWARE_EXPECTED_CHANNEL_ID=01907421f12572c39efe08062d1036d5
SHOPWARE_ENVIRONMENT=production
VIERO_RELEASE_MODE=preview
VIERO_LAUNCH_APPROVED=false
VIERO_STAGING_WRITES=false
VIERO_REGISTRATION_SANDBOX=false
VIERO_PREVIEW_REAL_REGISTRATION=false
```

1. Check that /konto/registrieren is disabled and preview access is limited to testers.
2. Only after approval, set VIERO_PREVIEW_REGISTRATION_EMAIL to one unused test address and VIERO_PREVIEW_REAL_REGISTRATION=true. Restart Passenger. Never commit the address or use NEXT_PUBLIC_ variables.
3. In a signed-out test session add one product, open /konto/registrieren, check the real-account warning and use approved test business details. Submit once. If the result is uncertain, check the mailbox and Viero customer list before considering a retry.
4. Immediately return VIERO_PREVIEW_REAL_REGISTRATION to false, remove VIERO_PREVIEW_REGISTRATION_EMAIL and restart. Verify registration is disabled again.
5. Check exactly one Viero customer, correct address and business group request. Follow Shopware's confirmation email if required. Verify login, cart and disabled order submission. Do not place an order. Handle any retained record through the normal approved process.
