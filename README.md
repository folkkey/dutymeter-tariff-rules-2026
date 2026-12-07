# DutyMeter 2026–2027 Cross-Border Tariff Rules, Python CLI & Browser Extension

[![PyPI CLI](https://img.shields.io/pypi/v/dutymeter?logo=pypi&label=pypi%3A%20dutymeter)](https://pypi.org/project/dutymeter/)
[![GitHub Release](https://img.shields.io/github/v/release/folkkey/dutymeter-tariff-rules-2026?logo=github)](https://github.com/folkkey/dutymeter-tariff-rules-2026/releases)
[![Dependencies](https://img.shields.io/badge/dependencies-zero-brightgreen)](#python-cli--library-dutymeter-on-pypi)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)

Open reference dataset of **2026–2027 cross-border e-commerce customs reforms** (US Section 321 repeal, EU €3 flat duty + €2 Union Handling Fee IOSS reform, Japan 60% / 10,000 JPY rule, UK £135, Canada CUSMA, Australia AUD 1,000), zero-dependency Python CLI ([`dutymeter` on PyPI](https://pypi.org/project/dutymeter/)), and Manifest V3 browser extension source, maintained by **[DutyMeter](https://dutymeter.com/)**.

## Free Browser-Local Calculators & Customs Generators (Zero COGS Upload)

All web calculators and customs document tools run **100% client-side in browser RAM** — your supplier FOB pricing and SKU margin sheets never touch a cloud server:

- **[Main Landed-Cost & DDP Calculator](https://dutymeter.com/)** — Interactive multi-market duty, VAT/GST/JCT, MPF, and DDP margin simulator across 33 destinations.
- **[Commercial Invoice Generator (CBP / IOSS / CN22-CN23)](https://dutymeter.com/commercial-invoice-generator/)** — Generate customs-ready DDP/DAP commercial invoices with 6/10-digit HS codes, Country of Origin, Incoterms 2020, IOSS/EORI fields, and instant print/PDF export in browser RAM.
- **[US Section 321 De Minimis Repeal Calculator](https://dutymeter.com/us-section-321-calculator/)** — Compare legacy `$800` Section 321 duty-free margin against 2026–2027 HTS MFN + Section 301 / IEEPA tariffs + `$2.62` automated informal MPF (`$7.20` postal fee).
- **[Client-Side CSV Bulk SKU Simulator](https://dutymeter.com/bulk-csv/)** — Drop Shopify/supplier SKU CSV sheets (up to 10,000 rows) computed locally in under 2 seconds.
- **[EU IOSS €3 + €2 UHF Comparator](https://dutymeter.com/ioss-calculator/)** & **[EU 3PL Warehouse Break-Even Tool](https://dutymeter.com/eu-warehouse-breakeven/)**
- **[Shopify DDP Margin Calculator](https://dutymeter.com/shopify-ddp-margin/)** & **[HS Code Lookup](https://dutymeter.com/hs-code-lookup/)**
- **[2026–2027 Landed-Cost Software Comparison](https://dutymeter.com/landed-cost-software-comparison/)** — Technical & pricing benchmark across enterprise cross-border DDP engines vs deterministic browser-local/CLI calculation.
- **5-Language Corridor Guides & Playbooks (2,887 pages):** [EN](https://dutymeter.com/en/) · [DE](https://dutymeter.com/de/guides/) · [FR](https://dutymeter.com/fr/guides/) · [ES](https://dutymeter.com/es/guides/) · [JA](https://dutymeter.com/ja/guides/)

---

## Python CLI & Library (`dutymeter` on PyPI)

Zero-dependency Python 3.9+ standard-library CLI (`csv`, `json`, `argparse`, `math`, `datetime`) covering **33 destination markets** (`US`, all 27 `EU` states, `GB`, `JP`, `CA`, `AU`) and **14 curated HS categories**.

Package on PyPI: **[https://pypi.org/project/dutymeter/](https://pypi.org/project/dutymeter/)**

```bash
# Run ephemerally with uvx (Astral uv) or pipx — zero permanent install required
uvx dutymeter --origin CN --dest US --category apparel_knit --value 65 --shipping 12

# Or install locally via pip
pip install dutymeter

# 1. Post-Section-321 US DDP landed cost (JSON output for ERP / CI scripts)
dutymeter --origin CN --dest US --category apparel_knit --value 65 --qty 1 --shipping 12 --currency USD --incoterm DDP --json

# 2. EU July 2026 €3/line flat duty + Nov 2026 €2.00 Union Handling Fee (IOSS <= €150)
dutymeter --origin CN --dest DE --category cosmetics_skincare --value 48 --lines 2 --shipping 9 --currency EUR --incoterm IOSS

# 3. Compare 2025–2028 statutory tariff milestones side-by-side
dutymeter --origin CN --dest DE --category sneakers_textile --value 95 --shipping 15 --currency EUR --timeline

# 4. Offline CLI batch CSV audit (up to 25 rows; use dutymeter.com/bulk-csv/ for 10,000 SKUs)
dutymeter --bulk-csv catalog.csv
```

---

## Repository Contents

- [`data/tariff-milestones-2026-2027.json`](./data/tariff-milestones-2026-2027.json) — Structured regulatory timeline for US Section 321 repeal, EU €3 flat duty + €2 UHF IOSS reform, and JP/UK customs updates.
- [`data/fx-latest.json`](./data/fx-latest.json) — Daily ECB EUR-base FX snapshot (live feed at `https://dutymeter.com/data/fx-latest.json`).
- [`browser-extension/`](./browser-extension/) — Zero-dependency Manifest V3 Quick Duty Checker for Firefox & Edge (`node --test browser-extension/test/calculator.test.mjs`).
- **Engineering Architecture Blueprint:** [EU July 2026 €3 Flat Duty, €2 UHF & US Section 321 Repeal Guide](https://folkkey.github.io/eu-2026-ioss-3-euro-duty-section-321-guide/)

## License

MIT
