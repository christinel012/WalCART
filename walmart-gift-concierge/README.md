# Walmart Gift Concierge catalog configuration

Set `SERPAPI_API_KEY` as a private Site runtime secret to enable the primary Walmart Search provider. The concierge searches up to three selected interests on Walmart's U.S. marketplace and sends SerpApi generic product terms and a price cap. Any offer marked as out of stock is excluded. Search times follow the provider response, and the Refresh prices button requests uncached results. Store-level inventory, guaranteed shipping dates, historical prices and purchase data require separate data sources.

[SerpApi Walmart Search documentation](https://serpapi.com/walmart-search-api).

## Questionnaire and research

The interest labels and subcategories come from the WalCART `Questionnaire` branch and match the handoff's `questionnaire_config.json`. The worker only translates supported selections into predefined product searches. Optional preference phrases and exclusions match listing titles in the browser. Delivery dates remain a checkout check.

The dated research snapshot joins `trend_scores.csv`, `keyword_interest_mapping.csv`, and exact matches from `product_trend_mapping.csv` in the team handoff by `keyword_id`. The scoring window is November 1–22, 2026, and the data was captured December 5. A live listing only receives a boost when a selected interest matches an approved route and an exact catalog ID or a specific product title matches a qualifying concept. Only rising, fully valid scores above 50 are used. The bonus is `min(4, 0.16 × (score − 50))`, rounded to a tenth. Ranking ignores this snapshot after January 3, 2027. The NRF survey shown on the site supplies category context.

[Google Trends data methodology](https://support.google.com/trends/answer/4365533). [NRF holiday survey](https://cdn.nrf.com/media-center/press-releases/affordability-shapes-winter-holiday-shopping-according-to-nrf-holiday-survey).

## AI chat

Set the `OPENAI_API_KEY` runtime secret to enable typed refinements through the OpenAI Responses API. The server validates any proposed change against the questionnaire fields. Catalog searches still use the configured Walmart provider. The chat sends recent turns and shopping criteria, requests `store: false`, and falls back to the built-in rules when the AI service is unavailable.

The `DB` D1 binding uses `drizzle/0000_concierge_ai_quota.sql` to enforce 200 AI requests per UTC day for the public demo. It records only daily request counts.

## Settings

The budget slider and manual amount field support $15 to $1,000. In **How it works → Settings**, visitors can adjust the relative ranking weights and trend cap for their own browser.

To enable the owner’s key form on a hosted Site, configure `CONCIERGE_ADMIN_EMAIL` with the owner's ChatGPT email and `CONCIERGE_SETTINGS_KEY` with a private 32-byte AES key encoded as base64. Use the Site secrets manager for both settings and apply `drizzle/0001_concierge_provider_settings.sql` through the deployment. The form uses Sites authentication and stores encrypted SerpApi and OpenAI replacements. A replacement takes precedence over the corresponding runtime secret on subsequent requests.

## Optional Walmart I/O catalog

Set these server-side values in the private Site's runtime environment, then deploy its saved version with the updated environment revision. Use credentials approved for this application. Store the private key and any client secret as secrets.

| Variable | Value |
| --- | --- |
| `WALMART_CONSUMER_ID` | Walmart I/O Affiliate application Consumer ID |
| `WALMART_KEY_VERSION` | Version for the application's registered public key |
| `WALMART_PRIVATE_KEY` | Matching unencrypted PKCS#8 PEM private key, including the BEGIN and END lines |
| `WALMART_PUBLISHER_ID` | Impact publisher ID, when applicable |
| `WALMART_OPD_CONSUMER_ID` | Optional, Consumer ID enabled for Pricing and Availability Realtime |
| `WALMART_OPD_CLIENT_SECRET` | Optional, IAM client secret for that Consumer ID |

The private key and client secret belong in server configuration. The site uses Walmart I/O when SerpApi has no configured key. Partner access to OPD can provide ZIP-level price and stock for offers with an offer ID. Customers confirm delivery dates at Walmart checkout.

Verify the adapters with `node --test`. Build with `node scripts/build.mjs`. After configuring a provider, try a recommendation search and check the displayed source and capture time. The project shows a dated demo catalog when live search is unavailable. A successful live search with zero matches shows an empty result.

[Walmart I/O onboarding](https://www.walmart.io/onboarding) and [Pricing and Availability Realtime](https://walmart.io/docs/opd/quick-start-guide/catalog-pricing-and-availability-realtime).
