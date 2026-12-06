# DutyMeter 2026–2027 Cross-Border Tariff Rules & Browser Extension

Open reference dataset of **2026–2027 cross-border e-commerce customs reforms** (US Section 321 repeal, EU €3 flat duty + €2 Union Handling Fee IOSS reform, Japan 60% / 10,000 JPY rule, UK £135, Canada CUSMA, Australia AUD 1,000) and the zero-dependency Manifest V3 browser extension source, maintained by **[DutyMeter](https://dutymeter.com/)**.

## Free Browser-Local Calculators (Zero COGS Upload)

- **[Main Landed-Cost & DDP Calculator](https://dutymeter.com/)** — Interactive multi-market duty, VAT/GST/JCT, MPF, and DDP margin simulator.
- **[Client-Side CSV Bulk SKU Simulator](https://dutymeter.com/bulk-csv/)** — Drop Shopify/supplier SKU CSV sheets (up to 10,000 rows) computed 100% inside browser RAM.
- **[EU IOSS €3 + €2 UHF Comparator](https://dutymeter.com/ioss-calculator/)** & **[EU 3PL Warehouse Break-Even Tool](https://dutymeter.com/eu-warehouse-breakeven/)**
- **[Shopify DDP Margin Calculator](https://dutymeter.com/shopify-ddp-margin/)** & **[HS Code Lookup](https://dutymeter.com/hs-code-lookup/)**
- **5-Language Corridor Guides & Playbooks (2,887 pages):** [EN](https://dutymeter.com/en/) · [DE](https://dutymeter.com/de/guides/) · [FR](https://dutymeter.com/fr/guides/) · [ES](https://dutymeter.com/es/guides/) · [JA](https://dutymeter.com/ja/guides/)

## Contents

- [`data/tariff-milestones-2026-2027.json`](./data/tariff-milestones-2026-2027.json) — Structured regulatory timeline for US/EU customs changes.
- [`data/fx-latest.json`](./data/fx-latest.json) — Daily ECB EUR-base FX snapshot (live feed at `https://dutymeter.com/data/fx-latest.json`).
- [`browser-extension/`](./browser-extension/) — Zero-dependency Manifest V3 Quick Duty Checker for Firefox & Edge (`node --test browser-extension/test/calculator.test.mjs`).

## License

MIT
