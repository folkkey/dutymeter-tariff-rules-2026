# DutyMeter Quick Landed Cost Checker (Browser Extension)

Zero-dependency, Manifest V3 browser extension for **Mozilla Firefox Add-ons (AMO)** and **Microsoft Edge Add-ons** that calculates 2026–2027 cross-border landed costs, customs duties, VAT/GST/JCT, and target-margin DDP retail prices right from your browser toolbar.

## Features

- **2026–2027 Shock Rule Presets**: Instant one-click comparison across `May 2026`, `Jul 2026 EU €3`, `Nov 2026 EU €3+€2 UHF`, and `Jul 2027 US Repeal`.
- **US Section 321 Suspension & Statutory Repeal**: FOB valuation (excludes international freight), MFN duty + China/HK Section 301 / additional tariff modeling, and MPF (`$2.62` informal express, `$7.20` postal, or formal entry `0.3464%` min `$32.71` / max `$634.62`).
- **EU 2026 Customs Reform**: `€3.00` flat duty per distinct HS line (`<= €150` intrinsic value from Jul 2026), `€2.00` direct Union Handling Fee vs `€0.50` EU 3PL warehouse rate (from Nov 2026), plus destination import VAT (`DE 19%`, `FR 20%`, `NL 21%`, `ES 21%`, `IT 22%`) on `CIF + Duty + UHF`.
- **Japan ¥10,000 Rule**: `60%` personal import retail valuation vs `100%` B2C commercial CIF, `10%` JCT with Japan Customs `¥1,000` / `¥100` truncation, and mandatory exclusion enforcement & alerts for knitwear and leather goods.
- **UK, Canada & Australia**: UK `£135` threshold + `20%` VAT, Canada `CAD 40` / `150` CUSMA courier (`CAD 20` general) + `5%` federal GST, Australia `AUD 1,000` threshold + `10%` GST.
- **Target Gross Margin DDP Pricing**: Computes the minimum DDP retail price required to hit your target gross margin (with optional unit COGS).
- **Live ECB FX with Offline Fallback**: Fetches reference FX rates from `https://dutymeter.com/data/fx-latest.json`, caches locally for 12 hours via `storage.local`, and degrades seamlessly to built-in offline rates.

## Minimal Permissions & Privacy

- **Permissions**: `storage` (only used to cache the latest FX JSON snapshot locally).
- **Host Permissions**: `https://dutymeter.com/*` (only used to fetch `GET https://dutymeter.com/data/fx-latest.json`).
- **Zero Tracking**: No `<all_urls>`, no content scripts, no tabs/history/cookies permissions, no analytics beacons, no third-party libraries.

## Development & Testing

Requirements: Node.js 20+ (no `npm install` needed — zero dependencies).

```bash
# 1. Regenerate 48x48 and 128x128 PNG icons (pure Node zlib)
node scripts/generate-icons.mjs

# 2. Run unit tests (Node built-in test runner)
node --test test/calculator.test.mjs

# 3. Build store-ready ZIP archive
chmod +x package-ext.sh
./package-ext.sh
```

## Loading Locally

- **Firefox**: Open `about:debugging#/runtime/this-firefox` → **Load Temporary Add-on…** → select `manifest.json`.
- **Microsoft Edge**: Open `edge://extensions` → enable **Developer mode** → **Load unpacked** → select this directory.

## Mozilla AMO Reviewer Notes

- **No build step / no minification**: All JavaScript files (`popup.js`, `src/calculator.js`, `src/fx.js`) are plain, readable, unminified ES modules with zero external dependencies. No separate source code archive is required.
- **Safe DOM handling**: `popup.js` uses `document.createElement` and `textContent` exclusively (`innerHTML` is never used).
- **Single network call**: The extension makes at most one `GET` request to `https://dutymeter.com/data/fx-latest.json` (JSON FX reference rates only, strictly schema-validated before use) and caches it in `storage.local`.
- **Gecko ID**: `dutymeter-quick@dutymeter.com` (`strict_min_version: "109.0"`).

## Submission Steps

### Firefox Add-ons (AMO — $0)
1. Run `./package-ext.sh` to generate `dutymeter-quick-checker-0.1.0.zip`.
2. Sign in at [addons.mozilla.org/developers](https://addons.mozilla.org/developers/).
3. Click **Submit a New Add-on** → **On this site** → upload `dutymeter-quick-checker-0.1.0.zip`.
4. Select **No** when asked if source code requires compilation/bundling.
5. Paste the **Mozilla AMO Reviewer Notes** above into the reviewer notes field and declare **No user data collected**.

### Microsoft Edge Add-ons ($0)
1. Sign in to [Partner Center — Microsoft Edge](https://partner.microsoft.com/dashboard/microsoftedge/overview).
2. Click **Create new extension** → upload `dutymeter-quick-checker-0.1.0.zip`.
3. Fill in listing metadata, screenshots (380px popup in light & dark mode), and privacy policy URL (`https://dutymeter.com/disclaimer/`).
4. Submit for certification (same MV3 package works unmodified on Edge; Edge safely ignores `browser_specific_settings`).

## License

MIT — see [LICENSE](./LICENSE).
