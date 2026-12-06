# WalCART Gift Concierge

From this directory, run the following with Node 22+ and Python 3. The build reads the repository’s questionnaire_config.json and catalog/catalog.sqlite.

```sh
node scripts/build.mjs
node --test
WALCART_TEAM_LIVE=1 node scripts/serve.mjs
```

Open http://127.0.0.1:8770. A new visit starts with a blank questionnaire. With no local provider credentials, the optional team relay uses the published concierge for supported interest categories and budgets up to $200. A failed provider request shows a labeled catalog fallback. A successful empty search stays empty.

Maya, Michael and David prefill the same questionnaire and search the local Walmart snapshot on every edit. The scenario clock and arrival estimates are modeled for Berkeley ZIP 94704. Mark a Mother’s Day gift as purchased with recipient memory enabled to preview the next year. Start fresh clears the form and returns to live search.

## Research inputs

The four CSVs in `research/` come from Mia and Bowen’s December 6 team handoff. The build compiles approved interest mappings and age bands. A specific interest or a concept mentioned in recipient notes can narrow already-eligible items for that interest when a matching listing exists. The guide describes gift concepts rather than verified age ratings for individual listings.

Trend explanations use the exact Walmart item ID, a matching questionnaire interest, a direct product match (strength 1.0), and a valid Model A observation. Both catalog modes display the historical observation interval. The local preview shows it within 28 days of the interval end using the shopping date. Research does not add points to rankings or change basket budgets.

## Direct catalog configuration

Set `SERPAPI_API_KEY` as a private Site runtime secret to enable the primary Walmart Search provider. The concierge searches up to three selected interests on Walmart's U.S. marketplace and sends SerpApi generic product terms and a price cap. Any offer marked as out of stock is excluded. Search times follow the provider response, and the Refresh prices button requests uncached results. Store-level inventory, guaranteed shipping dates, historical prices and purchase data require separate data sources.

[SerpApi Walmart Search documentation](https://serpapi.com/walmart-search-api).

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
