# Walmart Gift Concierge

This directory contains the browser interface, Worker endpoints, build script, and tests. For the shopper walkthrough, see the [WalCART README](../README.md).

## Local preview and build

Run these commands from this directory. The tests and build were verified on Node.js 24.

```sh
node --test
node scripts/build.mjs
```

To preview the interface with the demo catalog, serve `dist/` over HTTP. If you have Python 3 installed, start its static server and open [http://127.0.0.1:8080](http://127.0.0.1:8080).

```sh
python3 -m http.server 8080 --bind 127.0.0.1 --directory dist
```

On Windows, the Python Launcher uses `py -3` in place of `python3`. A static preview uses the demo catalog and the built-in chat rules. To enable provider-backed features, use the generated `dist/server/index.js` in a Worker runtime and configure the bindings and secrets below.

## Live catalog

Set `SERPAPI_API_KEY` as a private runtime secret to enable the primary provider, SerpApi Walmart Search. The Worker creates search terms from up to three selected interests and sends a price cap. **Refresh prices** requests uncached results. A successful search with zero matches shows an empty result. When the live provider is unavailable, the interface identifies the December 3, 2026 demo snapshot.

[SerpApi Walmart Search documentation](https://serpapi.com/walmart-search-api).

## Questionnaire and research

The interest labels and subcategories come from the WalCART `Questionnaire` branch and match the handoff's `questionnaire_config.json`. The worker only translates supported selections into predefined product searches. Optional preference phrases and exclusions match listing titles in the browser. Delivery dates remain a checkout check.

The collapsible **Search trends** chapter displays 51 complete weeks of archived U.S. Google Web Search interest, from December 7, 2025 to November 22, 2026. Each chart group uses its own normalized 0–100 index.

The scoring snapshot joins `trend_scores.csv`, `keyword_interest_mapping.csv`, and exact matches from `product_trend_mapping.csv` in the team handoff by `keyword_id`. It covers November 1–22, 2026 and was captured December 5. A live listing receives a boost only when a selected interest has an approved mapping and an exact catalog ID or specific product title matches a qualifying concept. Only rising, fully valid scores above 50 are used. The default bonus is `min(4, 0.16 × (score − 50))`, rounded to a tenth. Ranking ignores this snapshot after January 3, 2027. The NRF holiday survey supplies category context.

[Google Trends data methodology](https://support.google.com/trends/answer/4365533). [NRF holiday survey](https://cdn.nrf.com/media-center/press-releases/affordability-shapes-winter-holiday-shopping-according-to-nrf-holiday-survey).

## AI chat

Set the `OPENAI_API_KEY` runtime secret and bind a D1 database as `DB`. Apply [the chat quota migration](drizzle/0000_concierge_ai_quota.sql) before enabling OpenAI chat. During the questionnaire, chat can update supported answers before a shopper selects **Find gifts**. The same conversation stays open for refining recommendations. The Worker validates proposed changes against supported questionnaire fields and sends catalog queries through the configured search provider. The interface falls back to built-in rules when the AI service is unavailable.

The quota table records daily request counts and caps the public demo at 200 AI requests per UTC day.

## Settings

The budget slider and manual amount field support $15 to $1,000. In **How it works → Settings**, visitors can adjust the relative ranking weights and trend cap for their own browser.

To enable the owner’s key form on a ChatGPT Site, use the Site secrets manager to configure `CONCIERGE_ADMIN_EMAIL` with the owner’s ChatGPT email and `CONCIERGE_SETTINGS_KEY` with a private 32-byte AES key encoded as base64. Apply [the provider settings migration](drizzle/0001_concierge_provider_settings.sql). The form uses Sites authentication and stores encrypted SerpApi and OpenAI key replacements. A replacement takes precedence over the corresponding runtime secret on subsequent requests.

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

After configuring a provider, run a recommendation search and check the displayed source and capture time.

[Walmart I/O onboarding](https://www.walmart.io/onboarding) and [Pricing and Availability Realtime](https://walmart.io/docs/opd/quick-start-guide/catalog-pricing-and-availability-realtime).

## Storage and data sent to providers

| Feature | Data handling |
| --- | --- |
| Questionnaire memory | Shopping style and recipient details are written to browser storage when the corresponding **Remember** switches are enabled. Enabling both remembers a shopping style for that recipient. |
| Gift plans, messages, history, and Calendar | Saved records and card designs stay in browser storage. Select a recipient card to open its details. **Edit name** updates the linked records in that browser, including the names on automatically titled plans. **Edit plan details** can remove a plan. **Needed by** is an optional planning date. |
| Live product search | The browser sends selected search fields to the Worker, including interests, budget, occasion, and the ZIP if entered. SerpApi receives the generated product query and price cap. Walmart I/O can use the ZIP for eligible local price and stock lookups. |
| OpenAI refinement | OpenAI receives the typed message, recent chat turns, the current stage, relevant shopping criteria, and preference and exclusion text. During results refinement, it also receives up to four product names and prices. The request uses `store: false`. The questionnaire’s name and ZIP fields are excluded from the structured chat payload. |

Keep API keys and customer records out of the repository. The live site’s runtime secrets and database bindings are configured separately.
