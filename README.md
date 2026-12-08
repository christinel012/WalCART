# WalCART

**WalCART** is an independent student prototype for a Walmart Gift Concierge. It helps shoppers find a gift that fits the recipient and budget, then save a plan they can revisit.

[Open the live demo](https://walmart-gift-concierge-2026.taotjd.chatgpt.site/) · [Setup and API configuration](walmart-gift-concierge/README.md)

## Try the gift flow

1. **Tell us who you’re shopping for.** Enter answers in the questionnaire or tell **Concierge chat** the recipient’s interests, occasion, and budget. Supported chat requests update the form, which you can still edit. Use the privacy switches to choose which questionnaire details to remember.
2. **Review and refine.** Compare products or suggested bundles. Continue in the same chat to change your criteria, or expand **Search trends** to explore search interest in related terms.
3. **Build a gift plan.** Select **Review gift** or **Review bundle**, then add or remove products and check the subtotal. Use **Message Studio** to draft, edit, and copy a gift note.
4. **Save and revisit.** **Save gift plan** opens **Recipient Memory**. Select the greeting card to view plans, saved preferences, and gift history. **Needed by** is optional. Plans with a date also appear in **Calendar**.

## Returning shoppers

From an open recipient card, **Find a gift for…** starts a new questionnaire with saved preferences. Use **Edit name** to rename the recipient. Their plans, preferences, gift history, and chosen card design stay linked. The shopper can also change what the questionnaire remembers or clear saved preferences and gift history. Products marked as purchased for the same recipient are filtered out of subsequent recommendations.

## Run from this branch

Run these commands from the repository root.

```sh
cd walmart-gift-concierge
node --test
node scripts/build.mjs
```

The build generates `dist/server/index.js`, the Worker entry point. For a local browser preview with the demo catalog, serve `dist/` over HTTP. The [implementation README](walmart-gift-concierge/README.md) has a preview command, provider settings, and deployment notes.

## Data and demo scope

- **Catalog** uses SerpApi Walmart Search or the Walmart I/O adapter, depending on server configuration. When live search is unavailable, the interface labels the dated demo catalog.
- **Search trends** use an archived Google Trends dataset and contribute a modest ranking boost for qualifying products. They represent relative search interest.
- **Memory** is stored in the current browser. Live catalog search and OpenAI chat use relevant inputs to process the current request. See [Storage and data sent to providers](walmart-gift-concierge/README.md#storage-and-data-sent-to-providers).
- **Gift plans** are planning records. Product prices and availability may change. Confirm fulfillment and actual arrival dates at Walmart checkout.

## License

The original WalCART source code is licensed under the MIT License. This license does not grant rights to Walmart trademarks, product images or descriptions, API data, or other third-party materials; those remain subject to their respective terms and licenses. See [LICENSE](LICENSE).
