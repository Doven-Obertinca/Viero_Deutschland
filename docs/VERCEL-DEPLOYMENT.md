# Viero Vercel deployment — 16 December 2026

## Project

- Team: `doven-obertincas-projects`
- Project: `viero-deutschland`
- Dashboard: https://vercel.com/doven-obertincas-projects/viero-deutschland
- Protected test site: https://viero-deutschland.vercel.app
- Verified deployment: https://viero-deutschland-1zlrcuav6-doven-obertincas-projects.vercel.app
- Node.js: 22.x; framework: Next.js; Function region: Frankfurt (`fra1`).
- Source: current local working tree, including uncommitted design/video changes. No Git commit or push was required.
- Automatic Git deployments are disabled in `vercel.json`; no custom domain has been attached.

## Release status

The application stays in preview mode. Both Vercel Preview and Production environment configurations have `VIERO_RELEASE_MODE=preview`, `VIERO_LAUNCH_APPROVED=false` and `VIERO_STAGING_WRITES=false`. The January release date alone cannot activate orders.

Vercel Authentication covers **all** deployment URLs. The initial deployment of a new Vercel project was labelled Production by Vercel despite the CLI's preview target. That infrastructure label does not enable checkout: the application release flags remain off, all URLs require Vercel Authentication, and the ALL-INKL domain is untouched.

The account is still on Hobby. No subscription upgrade was purchased. Confirm a commercial hosting plan before using the deployment as the live business storefront.

## Shopware

The existing Viero Store API URL and server-only access key are configured in Vercel. The key was transmitted via stdin and is stored as a secret; `.env.local` is excluded from uploads. Preview and Production currently use the existing Viero catalogue at `https://viero-deutschland.de/store-api`. No Shopware records or settings were changed.

`SITE_URL` is configured as `https://viero-deutschland.de`. True Vercel Preview deployments use their generated HTTPS `VERCEL_URL` for metadata automatically; a production deployment uses the configured final origin.

## Future updates

```sh
vercel deploy --target preview --scope doven-obertincas-projects
```

Inspect the resulting target and protection after each deployment. Keep release approval false until the acceptance checklist passes. The local `.vercel` project link and all environment files stay ignored by Git.

## Before the domain switch

1. Establish a stable HTTPS Shopware backend address at ALL-INKL, preserving the shared installation used by Oberflaechenwelt. Verify the Viero key still resolves to Viero. Update Vercel's backend URL and media hosts before switching the public domain.
2. Verify native registration/recovery email links, CMS-form routes, media/download URLs and payment callbacks with the final backend/frontend topology.
3. Configure shared Redis submission storage, approved bank instructions and the selected card provider's Shopware integration. None of these missing values is fabricated or replaced with test data.
4. Complete isolated staging checkout, customer-approval/invoice-rule, payment, stock, email, invoice and DHL dispatch tests from `JANUARY-RELEASE.md` and `config/launch-acceptance.json`.
5. After explicit release authorization and commercial-plan confirmation, prepare the final build and attach `viero-deutschland.de` in Vercel. Apply only Vercel's verified DNS requirements at ALL-INKL; preserve email records and Oberflaechenwelt routing. Do not copy generic DNS records blindly.
6. Activate the application release flags only after acceptance, complete an authorized live order and retain the previous Shopware frontend/routing for rollback.

Deployment readiness is separate from checkout acceptance. The API catalogue connection is already configured; a safe live launch still needs the backend routing and operational checks above.

## Verification

- Vercel remote dependency installation, production compilation, TypeScript validation, output tracing and deployment completed successfully.
- Authenticated requests to the homepage and `/produkte` returned HTTP 200, real Viero product content, the preview notice, private/no-store caching and noindex headers.
- Anonymous requests to the stable test address redirect to Vercel sign-in. Project protection is set to `all`; the project has no Git connection.
- `https://viero-deutschland.de/` still returns the existing shop from nginx; no DNS settings were changed.
- All 83 tests passed; the 15 SEO tests also passed after preview-origin support was added. Lint and local type checking passed before the deployment configuration changes; Vercel's build type-checked the deployed source successfully.
- Dependency audit reports one moderate production `semver` advisory. The critical advisory reported during installation is the development-only `cross-spawn` Windows command-injection advisory, not a critical production runtime dependency. Dependency updates are a separate tracked pre-release task; no blanket `npm audit fix` was applied.
