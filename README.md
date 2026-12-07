# WalCART

**WalCART** is a team prototype for a Walmart Gift Concierge. It guides shoppers from a gift idea to a short list of relevant Walmart products, helping them save time while choosing a thoughtful gift within budget.

## What it aims to do

- Ask for useful gift criteria such as occasion, recipient interests, budget, and (if needed) delivery location or date.
- Recommend a curated set of Walmart products and explain why each may fit.
- Let shoppers refine their preferences and see alternative options.
- Use public trend signals as one input to discovery, alongside product details and ratings.
- Draft an editable gift message in a shopper-selected tone.
- Link shoppers to Walmart to confirm current price, availability, and fulfillment options.

## Demo scope

The prototype is intended to demonstrate the guided customer journey and recommendation logic with a small, curated product catalog. It is not a replacement for Walmart checkout. Product availability and delivery estimates can vary by location and time; the interface should direct shoppers to confirm fulfillment details with Walmart before purchase.

## Product data

The demo catalog may include fields such as item ID, product name, description, category, brand, price, product image/link, customer rating, review count, online availability, seller, and the time the record was retrieved. Gift-interest and occasion tags may be added by the team for recommendation purposes.

Keep API-provided fields distinguishable from team-created tags and demo assumptions. Do not commit API credentials, customer records, or private shopping history. Any saved recipient preferences should be optional and editable or removable by the user.

## Walmart API and external data

The team is evaluating Walmart I/O Affiliate APIs for catalog access. API access, endpoint permissions, and permitted uses must be confirmed before relying on live data. Product feeds or API responses used in the demo should retain source and retrieval-date information.

- [Walmart I/O Affiliate API documentation](https://walmart.io/docs/affiliates/v1/introduction)
- [Walmart I/O terms and conditions](https://walmart.io/termsandcondition)

Trend data should be collected only from sources and methods the team is permitted to use. Record the source, region, and time window, and treat trends as a discovery signal rather than proof that a recipient will like a product.

## Project status

The [Walmart Gift Concierge implementation](walmart-gift-concierge/) includes live catalog adapters, questionnaire and chat refinement, search trends, and a local gift planner. Shoppers can combine multiple products, edit a gift message, and save the plan to Recipient Memory. Plans with a date also appear in Calendar.

From the repository root, run `cd walmart-gift-concierge`, then `node --test` to run the tests or `node scripts/build.mjs` to build the Worker. See the [concierge README](walmart-gift-concierge/README.md) for provider and database configuration.

## License

The original WalCART source code is licensed under the MIT License. This license does not grant rights to Walmart trademarks, product images or descriptions, API data, or other third-party materials; those remain subject to their respective terms and licenses. See [LICENSE](LICENSE).

## Acknowledgments

WalCART is an independent student project prototype and is not an official Walmart product.
