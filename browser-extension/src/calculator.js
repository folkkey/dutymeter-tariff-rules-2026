/**
 * Deterministic 2026–2027 cross-border landed cost, customs duty, VAT/GST,
 * and DDP target-margin pricing engine.
 *
 * Pure ES module with zero external dependencies (runs in Firefox, Edge, and Node.js).
 */

import {
  convertCurrency,
  getFxRate,
  OFFLINE_FALLBACK_FX,
  roundMoney,
} from "./fx.js";

export const RULE_DATES = Object.freeze({
  US_EO_14256_CN_HK: "2025-05-02",
  US_EO_14324_GLOBAL: "2025-08-29",
  US_CBP_IFR_EXTENSION: "2026-06-24",
  US_POSTAL_TRANSITION: "2027-01-20",
  US_STATUTORY_REPEAL: "2027-07-01",
  EU_FLAT_DUTY_3EUR: "2026-07-01",
  EU_UHF_2EUR: "2026-11-01",
  EU_IOSS_CAP_REMOVAL: "2028-07-01",
});

export const DATE_PRESETS = Object.freeze([
  {
    id: "may_2026",
    label: "May 2026",
    effectiveDate: "2026-05-15",
    summary: "Pre-EU €3 reform; US Sec 321 globally suspended",
  },
  {
    id: "jul_2026",
    label: "Jul 2026 EU €3",
    effectiveDate: "2026-07-15",
    summary: "EU €3 flat duty per HS line (<= €150)",
  },
  {
    id: "nov_2026",
    label: "Nov 2026 EU €3+€2 UHF",
    effectiveDate: "2026-11-15",
    summary: "EU €3 flat duty + €2 UHF (€0.50 EU 3PL)",
  },
  {
    id: "jul_2027",
    label: "Jul 2027 US Repeal",
    effectiveDate: "2027-07-15",
    summary: "Permanent statutory repeal of US $800 Sec 321",
  },
]);

export const EU_MEMBER_COUNTRIES = new Set([
  "AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR",
  "DE", "GR", "HU", "IE", "IT", "LV", "LT", "LU", "MT", "NL",
  "PL", "PT", "RO", "SK", "SI", "ES", "SE",
]);

export const DESTINATIONS = Object.freeze({
  US: {
    code: "US",
    name: "United States",
    jurisdiction: "US",
    currency: "USD",
    vatRate: 0,
    taxLabel: "Import VAT (N/A)",
  },
  DE: {
    code: "DE",
    name: "Germany (EU)",
    jurisdiction: "EU",
    currency: "EUR",
    vatRate: 0.19,
    taxLabel: "DE Import VAT (19%)",
  },
  FR: {
    code: "FR",
    name: "France (EU)",
    jurisdiction: "EU",
    currency: "EUR",
    vatRate: 0.2,
    taxLabel: "FR Import VAT (20%)",
  },
  NL: {
    code: "NL",
    name: "Netherlands (EU)",
    jurisdiction: "EU",
    currency: "EUR",
    vatRate: 0.21,
    taxLabel: "NL Import VAT (21%)",
  },
  ES: {
    code: "ES",
    name: "Spain (EU)",
    jurisdiction: "EU",
    currency: "EUR",
    vatRate: 0.21,
    taxLabel: "ES Import VAT (21%)",
  },
  IT: {
    code: "IT",
    name: "Italy (EU)",
    jurisdiction: "EU",
    currency: "EUR",
    vatRate: 0.22,
    taxLabel: "IT Import VAT (22%)",
  },
  JP: {
    code: "JP",
    name: "Japan",
    jurisdiction: "JP",
    currency: "JPY",
    vatRate: 0.1,
    taxLabel: "Japan JCT (10%)",
  },
  GB: {
    code: "GB",
    name: "United Kingdom",
    jurisdiction: "GB",
    currency: "GBP",
    vatRate: 0.2,
    taxLabel: "UK Import VAT (20%)",
  },
  CA: {
    code: "CA",
    name: "Canada",
    jurisdiction: "CA",
    currency: "CAD",
    vatRate: 0.05,
    taxLabel: "Canada GST (5%)",
  },
  AU: {
    code: "AU",
    name: "Australia",
    jurisdiction: "AU",
    currency: "AUD",
    vatRate: 0.1,
    taxLabel: "Australia GST (10%)",
  },
});

export const PRODUCT_CATEGORIES = Object.freeze({
  apparel_knit: {
    id: "apparel_knit",
    name: "Knitted Apparel (T-Shirts, Sweaters, Hoodies)",
    hsPrefix: "6109",
    mfnRates: { US: 0.165, EU: 0.12, JP: 0.109, GB: 0.12, CA: 0.18, AU: 0.05 },
    cnSec301Estimate: 0.075,
    jpDutyFreeExcluded: true,
    jpCautionNote:
      "Mandatory exclusion: Japan Customs excludes knitted/crocheted apparel (HS 61) from the ¥10,000 duty & JCT exemption.",
  },
  apparel_woven: {
    id: "apparel_woven",
    name: "Woven Apparel (Shirts, Dresses, Jackets)",
    hsPrefix: "6205",
    mfnRates: { US: 0.165, EU: 0.12, JP: 0.091, GB: 0.12, CA: 0.17, AU: 0.05 },
    cnSec301Estimate: 0.075,
    jpDutyFreeExcluded: false,
    jpCautionNote: null,
  },
  leather_bags: {
    id: "leather_bags",
    name: "Leather Bags, Handbags & Wallets",
    hsPrefix: "4202",
    mfnRates: { US: 0.09, EU: 0.03, JP: 0.14, GB: 0.02, CA: 0.1, AU: 0.05 },
    cnSec301Estimate: 0.25,
    jpDutyFreeExcluded: true,
    jpCautionNote:
      "Mandatory exclusion: Japan Customs excludes leather bags & handbags (HS 4202) from the ¥10,000 duty & JCT exemption.",
  },
  leather_footwear: {
    id: "leather_footwear",
    name: "Leather Footwear & Boots",
    hsPrefix: "6403",
    mfnRates: { US: 0.085, EU: 0.08, JP: 0.3, GB: 0.08, CA: 0.18, AU: 0.05 },
    cnSec301Estimate: 0.075,
    jpDutyFreeExcluded: true,
    jpCautionNote:
      "Mandatory exclusion: Japan Customs excludes leather footwear (HS 6403) from the ¥10,000 exemption (30% MFN or ¥4,300/pair minimum).",
  },
  consumer_electronics: {
    id: "consumer_electronics",
    name: "Consumer Electronics & Accessories",
    hsPrefix: "8517",
    mfnRates: { US: 0.0, EU: 0.0, JP: 0.0, GB: 0.0, CA: 0.0, AU: 0.0 },
    cnSec301Estimate: 0.25,
    jpDutyFreeExcluded: false,
    jpCautionNote: null,
  },
  cosmetics_skincare: {
    id: "cosmetics_skincare",
    name: "Cosmetics, Skincare & Beauty",
    hsPrefix: "3304",
    mfnRates: { US: 0.0, EU: 0.0, JP: 0.0, GB: 0.0, CA: 0.065, AU: 0.05 },
    cnSec301Estimate: 0.25,
    jpDutyFreeExcluded: false,
    jpCautionNote: null,
  },
  home_kitchen: {
    id: "home_kitchen",
    name: "Home, Decor & Kitchen Goods",
    hsPrefix: "7323",
    mfnRates: { US: 0.034, EU: 0.032, JP: 0.039, GB: 0.02, CA: 0.065, AU: 0.05 },
    cnSec301Estimate: 0.25,
    jpDutyFreeExcluded: false,
    jpCautionNote: null,
  },
  toys_games: {
    id: "toys_games",
    name: "Toys, Collectibles & Games",
    hsPrefix: "9503",
    mfnRates: { US: 0.0, EU: 0.047, JP: 0.039, GB: 0.04, CA: 0.0, AU: 0.05 },
    cnSec301Estimate: 0.075,
    jpDutyFreeExcluded: false,
    jpCautionNote: null,
  },
  watches_jewelry: {
    id: "watches_jewelry",
    name: "Watches & Fashion Jewelry",
    hsPrefix: "7117",
    mfnRates: { US: 0.11, EU: 0.04, JP: 0.037, GB: 0.04, CA: 0.085, AU: 0.05 },
    cnSec301Estimate: 0.075,
    jpDutyFreeExcluded: false,
    jpCautionNote: null,
  },
  sporting_goods: {
    id: "sporting_goods",
    name: "Sporting, Fitness & Outdoor Gear",
    hsPrefix: "9506",
    mfnRates: { US: 0.046, EU: 0.027, JP: 0.032, GB: 0.02, CA: 0.07, AU: 0.05 },
    cnSec301Estimate: 0.25,
    jpDutyFreeExcluded: false,
    jpCautionNote: null,
  },
  custom_hs: {
    id: "custom_hs",
    name: "General Goods / Custom Duty Rate",
    hsPrefix: "9999",
    mfnRates: { US: 0.05, EU: 0.05, JP: 0.05, GB: 0.05, CA: 0.05, AU: 0.05 },
    cnSec301Estimate: 0.25,
    jpDutyFreeExcluded: false,
    jpCautionNote: null,
  },
});

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function assertIsoDate(dateStr) {
  if (typeof dateStr !== "string" || !ISO_DATE_RE.test(dateStr)) {
    throw new Error(`Invalid effectiveDate "${dateStr}". Expected YYYY-MM-DD.`);
  }
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== m - 1 ||
    dt.getUTCDate() !== d
  ) {
    throw new Error(`Invalid calendar date: "${dateStr}".`);
  }
}

function assertNonNegative(name, value) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    throw new Error(`Invalid ${name}: expected finite number >= 0.`);
  }
}

function assertRate(name, value) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 5) {
    throw new Error(`Invalid ${name}: expected decimal rate between 0 and 5.`);
  }
}

function truncateTo1000Jpy(amount) {
  return amount > 0 ? Math.floor(amount / 1000) * 1000 : 0;
}

function truncateTo100Jpy(amount) {
  return amount > 0 ? Math.floor(amount / 100) * 100 : 0;
}

function evaluateUs(ctx) {
  const rulesApplied = [];
  const warnings = [];
  const goodsUsd = roundMoney(ctx.goodsValueDestExact, "USD");

  if (ctx.originCountry === "US") {
    rulesApplied.push({
      code: "US_DOMESTIC",
      title: "Domestic US Shipment (No Import Duty)",
      impactAmountDest: 0,
    });
    return {
      customsValuationMethod: "DOMESTIC",
      customsValueDest: goodsUsd,
      deMinimisExempt: true,
      deMinimisReason: "Domestic US shipment — no import customs duty or MPF.",
      adValoremDutyDest: 0,
      flatDutyDest: 0,
      additionalTariffDest: 0,
      unionHandlingFeeDest: 0,
      mpfDest: 0,
      vatOrGstBaseDest: 0,
      vatOrGstRate: 0,
      vatOrGstDest: 0,
      rulesApplied,
      warnings: [
        "State sales tax (0%–10%+) may apply depending on economic nexus.",
      ],
    };
  }

  const isCnOrHk = ctx.originCountry === "CN" || ctx.originCountry === "HK";
  const under800 = ctx.goodsValueDestExact <= 800;

  let deMinimisExempt = false;
  let deMinimisReason = "";

  if (ctx.effectiveDate < RULE_DATES.US_EO_14256_CN_HK) {
    deMinimisExempt = under800;
    deMinimisReason = under800
      ? "Exempt under legacy US Section 321 (<= $800)."
      : `Goods value ($${goodsUsd.toFixed(2)}) exceeds $800 Section 321 threshold.`;
    if (under800) {
      rulesApplied.push({
        code: "US_SEC_321_EXEMPT",
        title: "Legacy US Section 321 Exempt (<= $800)",
        impactAmountDest: 0,
      });
    }
  } else if (ctx.effectiveDate < RULE_DATES.US_EO_14324_GLOBAL) {
    if (isCnOrHk) {
      deMinimisExempt = false;
      deMinimisReason =
        "US Section 321 revoked for CN/HK origin (EO 14256, May 2, 2025).";
      rulesApplied.push({
        code: "US_EO_14256_CN_HK",
        title: "US EO 14256 — Sec 321 Revoked (CN/HK)",
        impactAmountDest: 0,
      });
    } else if (under800) {
      deMinimisExempt = true;
      deMinimisReason =
        "Exempt under US Section 321 (<= $800) for non-CN/HK origin prior to Aug 29, 2025.";
      rulesApplied.push({
        code: "US_SEC_321_EXEMPT",
        title: "US Section 321 Exempt (Non-CN/HK <= $800)",
        impactAmountDest: 0,
      });
    } else {
      deMinimisReason = `Goods value ($${goodsUsd.toFixed(2)}) exceeds $800 threshold.`;
    }
  } else if (ctx.effectiveDate < RULE_DATES.US_CBP_IFR_EXTENSION) {
    deMinimisExempt = false;
    deMinimisReason =
      "US Section 321 ($800) globally suspended under EO 14324 (Aug 29, 2025); FOB duty + MPF apply.";
    rulesApplied.push({
      code: "US_EO_14324_GLOBAL",
      title: "US EO 14324 — Global Sec 321 Suspension",
      impactAmountDest: 0,
    });
  } else if (ctx.effectiveDate < RULE_DATES.US_STATUTORY_REPEAL) {
    deMinimisExempt = false;
    deMinimisReason =
      "US Section 321 ($800) suspension extended indefinitely (CBP IFR Jun 24, 2026); FOB duty + MPF apply.";
    rulesApplied.push({
      code: "US_CBP_IFR_2026",
      title: "US CBP IFR — Indefinite Sec 321 Suspension",
      impactAmountDest: 0,
    });
  } else {
    deMinimisExempt = false;
    deMinimisReason =
      "US Section 321 ($800) permanently repealed by statute effective Jul 1, 2027; all entries dutiable on FOB.";
    rulesApplied.push({
      code: "US_SEC_321_REPEAL_2027",
      title: "US Statutory Repeal of Sec 321 (Jul 2027)",
      impactAmountDest: 0,
    });
  }

  let adValoremDutyDest = 0;
  let additionalTariffDest = 0;
  let mpfDest = 0;

  if (!deMinimisExempt) {
    // US customs assesses duty on FOB transaction value (goods value excluding international shipping)
    adValoremDutyDest = roundMoney(ctx.goodsValueDestExact * ctx.mfnDutyRate, "USD");
    additionalTariffDest = roundMoney(
      ctx.goodsValueDestExact * ctx.additionalTariffRate,
      "USD"
    );

    if (under800 && rulesApplied.length > 0) {
      rulesApplied[0].impactAmountDest = roundMoney(
        adValoremDutyDest + additionalTariffDest,
        "USD"
      );
    }

    if (ctx.goodsValueDestExact > 2500) {
      const rawMpf = roundMoney(ctx.goodsValueDestExact * 0.003464, "USD");
      mpfDest = Math.min(634.62, Math.max(32.71, rawMpf));
      rulesApplied.push({
        code: "US_MPF_FORMAL",
        title: "US Formal MPF (0.3464%, $32.71–$634.62)",
        impactAmountDest: mpfDest,
      });
    } else if (ctx.shippingChannel === "POSTAL") {
      mpfDest = 7.2;
      rulesApplied.push({
        code: "US_POSTAL_MPF",
        title: "US CBP Postal Customs Fee ($7.20)",
        impactAmountDest: mpfDest,
      });
    } else {
      mpfDest = 2.62;
      rulesApplied.push({
        code: "US_INFORMAL_MPF",
        title: "US Informal Entry Automated MPF ($2.62)",
        impactAmountDest: mpfDest,
      });
    }
  }

  if (!deMinimisExempt && isCnOrHk) {
    if (ctx.additionalTariffRate > 0) {
      rulesApplied.push({
        code: "US_CN_SEC301_ADDITIONAL",
        title: `CN/HK Section 301 / Additional Tariff (${(ctx.additionalTariffRate * 100).toFixed(1)}%)`,
        impactAmountDest: additionalTariffDest,
      });
    } else {
      warnings.push(
        `CN/HK origin: MFN duty only shown. US Section 301 / additional tariffs (typically ${(ctx.category.cnSec301Estimate * 100).toFixed(1)}%–25%+) may apply.`
      );
    }
  }

  warnings.push(
    "US uses FOB valuation (excludes international freight) and has no federal VAT; state sales tax depends on nexus."
  );

  return {
    customsValuationMethod: "FOB",
    customsValueDest: goodsUsd,
    deMinimisExempt,
    deMinimisReason,
    adValoremDutyDest,
    flatDutyDest: 0,
    additionalTariffDest,
    unionHandlingFeeDest: 0,
    mpfDest,
    vatOrGstBaseDest: 0,
    vatOrGstRate: 0,
    vatOrGstDest: 0,
    rulesApplied,
    warnings,
  };
}

function evaluateEu(ctx) {
  const rulesApplied = [];
  const warnings = [];

  const goodsEur = roundMoney(ctx.goodsValueDestExact, "EUR");
  const cifEur = roundMoney(ctx.cifValueDestExact, "EUR");
  const vatRate = ctx.destination.vatRate;

  if (EU_MEMBER_COUNTRIES.has(ctx.originCountry)) {
    const vatDest = roundMoney(cifEur * vatRate, "EUR");
    rulesApplied.push({
      code: "EU_INTRA_UNION",
      title: "Intra-EU Customs Union (0% Duty, No UHF)",
      impactAmountDest: 0,
    });
    warnings.push(
      "Intra-EU shipment: no €3 flat duty or €2 Union Handling Fee applies; domestic/EU OSS VAT applies."
    );
    return {
      customsValuationMethod: "INTRA_EU",
      customsValueDest: cifEur,
      deMinimisExempt: true,
      deMinimisReason: "Intra-EU Customs Union shipment — zero customs duty.",
      adValoremDutyDest: 0,
      flatDutyDest: 0,
      additionalTariffDest: 0,
      unionHandlingFeeDest: 0,
      mpfDest: 0,
      vatOrGstBaseDest: cifEur,
      vatOrGstRate: vatRate,
      vatOrGstDest: vatDest,
      rulesApplied,
      warnings,
    };
  }

  // EU €150 threshold is strictly based on intrinsic goods value (excluding separately stated shipping)
  const under150Intrinsic = ctx.goodsValueDestExact <= 150;

  let deMinimisExempt = false;
  let deMinimisReason = "";
  let adValoremDutyDest = 0;
  let flatDutyDest = 0;
  let additionalTariffDest = 0;
  let unionHandlingFeeDest = 0;

  if (ctx.effectiveDate < RULE_DATES.EU_FLAT_DUTY_3EUR) {
    if (under150Intrinsic) {
      deMinimisExempt = true;
      deMinimisReason =
        "Pre-July 2026: intrinsic value <= €150 is exempt from EU customs duty (destination VAT still applies).";
      rulesApplied.push({
        code: "EU_LEGACY_150_EXEMPT",
        title: "Legacy EU €150 Duty Exemption (Pre-Jul 2026)",
        impactAmountDest: 0,
      });
    } else {
      deMinimisExempt = false;
      deMinimisReason = `Intrinsic value (€${goodsEur.toFixed(2)}) exceeds €150 — standard EU TARIC MFN duty applies on CIF.`;
      adValoremDutyDest = roundMoney(ctx.cifValueDestExact * ctx.mfnDutyRate, "EUR");
      additionalTariffDest = roundMoney(
        ctx.cifValueDestExact * ctx.additionalTariffRate,
        "EUR"
      );
      rulesApplied.push({
        code: "EU_AD_VALOREM_TARIC",
        title: "EU Ad Valorem TARIC Duty (> €150)",
        impactAmountDest: roundMoney(adValoremDutyDest + additionalTariffDest, "EUR"),
      });
    }
  } else if (ctx.effectiveDate < RULE_DATES.EU_IOSS_CAP_REMOVAL) {
    if (under150Intrinsic) {
      deMinimisExempt = false;
      flatDutyDest = roundMoney(3.0 * ctx.distinctItemLines, "EUR");
      additionalTariffDest = roundMoney(
        ctx.cifValueDestExact * ctx.additionalTariffRate,
        "EUR"
      );

      rulesApplied.push({
        code: "EU_2026_FLAT_DUTY_3EUR",
        title: `EU Jul 2026 €3 Flat Duty × ${ctx.distinctItemLines} HS line${ctx.distinctItemLines > 1 ? "s" : ""}`,
        impactAmountDest: flatDutyDest,
      });

      if (ctx.effectiveDate >= RULE_DATES.EU_UHF_2EUR) {
        unionHandlingFeeDest = ctx.euWarehouseDispatched ? 0.5 : 2.0;
        deMinimisReason = ctx.euWarehouseDispatched
          ? `EU Nov 2026 reform: €3 flat duty/HS line + reduced €0.50 EU 3PL UHF (saves €1.50/parcel vs direct).`
          : `EU Nov 2026 reform: €3 flat duty/HS line + €2.00 direct-parcel Union Handling Fee on <= €150.`;
        rulesApplied.push({
          code: ctx.euWarehouseDispatched
            ? "EU_2026_UHF_3PL_050EUR"
            : "EU_2026_UHF_DIRECT_2EUR",
          title: ctx.euWarehouseDispatched
            ? "EU Nov 2026 UHF — EU 3PL Warehouse (€0.50)"
            : "EU Nov 2026 Union Handling Fee — Direct (€2.00)",
          impactAmountDest: unionHandlingFeeDest,
        });
        if (!ctx.euWarehouseDispatched) {
          warnings.push(
            "Shipping direct from outside the EU triggers the €2.00 UHF. Fulfilling via an EU 3PL warehouse drops UHF to €0.50 (saves €1.50/order + VAT on fee)."
          );
        }
      } else {
        deMinimisReason =
          "EU Jul 2026 reform: €150 duty exemption abolished; €3.00 flat duty per distinct HS line applies.";
      }
    } else {
      deMinimisExempt = false;
      deMinimisReason = `Intrinsic value (€${goodsEur.toFixed(2)}) exceeds €150 — standard EU ad valorem TARIC duty applies on CIF.`;
      adValoremDutyDest = roundMoney(ctx.cifValueDestExact * ctx.mfnDutyRate, "EUR");
      additionalTariffDest = roundMoney(
        ctx.cifValueDestExact * ctx.additionalTariffRate,
        "EUR"
      );
      rulesApplied.push({
        code: "EU_AD_VALOREM_TARIC",
        title: "EU Ad Valorem TARIC Duty (> €150)",
        impactAmountDest: roundMoney(adValoremDutyDest + additionalTariffDest, "EUR"),
      });
    }
  } else {
    deMinimisExempt = false;
    deMinimisReason =
      "EU Jul 2028 full reform: ad valorem duty applies to all values + Union Handling Fee.";
    adValoremDutyDest = roundMoney(ctx.cifValueDestExact * ctx.mfnDutyRate, "EUR");
    additionalTariffDest = roundMoney(
      ctx.cifValueDestExact * ctx.additionalTariffRate,
      "EUR"
    );
    unionHandlingFeeDest = ctx.euWarehouseDispatched ? 0.5 : 2.0;
    rulesApplied.push({
      code: "EU_2028_AD_VALOREM",
      title: "EU 2028 Full Ad Valorem Duty",
      impactAmountDest: roundMoney(adValoremDutyDest + additionalTariffDest, "EUR"),
    });
    rulesApplied.push({
      code: ctx.euWarehouseDispatched
        ? "EU_2026_UHF_3PL_050EUR"
        : "EU_2026_UHF_DIRECT_2EUR",
      title: ctx.euWarehouseDispatched
        ? "EU UHF — EU 3PL Warehouse (€0.50)"
        : "EU UHF — Direct Non-EU (€2.00)",
      impactAmountDest: unionHandlingFeeDest,
    });
  }

  const totalDuty = roundMoney(
    adValoremDutyDest + flatDutyDest + additionalTariffDest,
    "EUR"
  );
  // EU VAT Directive Art. 85–86: Import VAT base = CIF + Customs Duty + UHF
  const vatBase = roundMoney(
    ctx.cifValueDestExact + totalDuty + unionHandlingFeeDest,
    "EUR"
  );
  const vatDest = roundMoney(vatBase * vatRate, "EUR");

  return {
    customsValuationMethod: "CIF",
    customsValueDest: cifEur,
    deMinimisExempt,
    deMinimisReason,
    adValoremDutyDest,
    flatDutyDest,
    additionalTariffDest,
    unionHandlingFeeDest,
    mpfDest: 0,
    vatOrGstBaseDest: vatBase,
    vatOrGstRate: vatRate,
    vatOrGstDest: vatDest,
    rulesApplied,
    warnings,
  };
}

function evaluateJp(ctx) {
  const rulesApplied = [];
  const warnings = [];
  const goodsJpy = roundMoney(ctx.goodsValueDestExact, "JPY");
  const cifJpy = roundMoney(ctx.cifValueDestExact, "JPY");
  const jctRate = ctx.destination.vatRate; // 10%

  if (ctx.originCountry === "JP") {
    return {
      customsValuationMethod: "DOMESTIC",
      customsValueDest: goodsJpy,
      deMinimisExempt: true,
      deMinimisReason: "Domestic Japan shipment — no import duty.",
      adValoremDutyDest: 0,
      flatDutyDest: 0,
      additionalTariffDest: 0,
      unionHandlingFeeDest: 0,
      mpfDest: 0,
      vatOrGstBaseDest: goodsJpy,
      vatOrGstRate: jctRate,
      vatOrGstDest: roundMoney(goodsJpy * jctRate, "JPY"),
      rulesApplied: [
        {
          code: "JP_DOMESTIC",
          title: "Domestic Japan Shipment",
          impactAmountDest: 0,
        },
      ],
      warnings,
    };
  }

  const isPersonal = ctx.importMode === "PERSONAL";
  // Japan 60% personal-use valuation applies to overseas retail goods price (excluding freight)
  const exactCustomsValue = isPersonal
    ? ctx.goodsValueDestExact * 0.6
    : ctx.cifValueDestExact;
  const customsValueDisplay = isPersonal ? Math.floor(exactCustomsValue) : cifJpy;

  if (isPersonal) {
    rulesApplied.push({
      code: "JP_PERSONAL_60PCT",
      title: "Japan 60% Personal Import Valuation (Retail ≤ ¥16,666)",
      impactAmountDest: 0,
    });
  } else {
    rulesApplied.push({
      code: "JP_B2C_100PCT_CIF",
      title: "Japan B2C Commercial Valuation (100% CIF)",
      impactAmountDest: 0,
    });
  }

  const under10000 = exactCustomsValue <= 10000;
  const isExcluded = Boolean(ctx.category.jpDutyFreeExcluded);

  let deMinimisExempt = false;
  let deMinimisReason = "";
  let adValoremDutyDest = 0;
  let additionalTariffDest = 0;
  let vatBase = 0;
  let jctDest = 0;

  if (under10000 && !isExcluded) {
    deMinimisExempt = true;
    deMinimisReason = isPersonal
      ? `Exempt under Japan ¥10,000 rule (60% personal value ¥${customsValueDisplay.toLocaleString("en-US")} ≤ ¥10,000): ¥0 duty & ¥0 JCT.`
      : `Exempt under Japan ¥10,000 rule (100% CIF ¥${customsValueDisplay.toLocaleString("en-US")} ≤ ¥10,000): ¥0 duty & ¥0 JCT.`;
    rulesApplied.push({
      code: "JP_10000_EXEMPT",
      title: "Japan ¥10,000 Duty & JCT Exemption",
      impactAmountDest: 0,
    });
  } else {
    deMinimisExempt = false;
    const dutyBase = truncateTo1000Jpy(exactCustomsValue);
    adValoremDutyDest = truncateTo100Jpy(dutyBase * ctx.mfnDutyRate);
    additionalTariffDest = truncateTo100Jpy(dutyBase * ctx.additionalTariffRate);
    const totalDuty = adValoremDutyDest + additionalTariffDest;

    vatBase = truncateTo1000Jpy(exactCustomsValue + totalDuty);
    jctDest = truncateTo100Jpy(vatBase * jctRate);

    if (under10000 && isExcluded) {
      deMinimisReason = `EXCLUDED category (${ctx.category.name}): Japan's ¥10,000 exemption does NOT apply — duty and 10% JCT are mandatory.`;
      rulesApplied.push({
        code: "JP_10000_EXCLUDED_CATEGORY",
        title: "Japan ¥10,000 Mandatory Exclusion (Knitwear / Leather)",
        impactAmountDest: totalDuty + jctDest,
      });
    } else {
      deMinimisReason = `Customs value (¥${customsValueDisplay.toLocaleString("en-US")}) exceeds ¥10,000 — duty & 10% JCT apply (¥1,000/¥100 truncation).`;
      rulesApplied.push({
        code: "JP_DUTY_AND_JCT",
        title: "Japan Customs Duty + 10% JCT (¥1,000/¥100 Truncation)",
        impactAmountDest: totalDuty + jctDest,
      });
    }
  }

  if (isExcluded && ctx.category.jpCautionNote) {
    warnings.push(ctx.category.jpCautionNote);
  }

  return {
    customsValuationMethod: isPersonal ? "JP_60PCT_PERSONAL" : "CIF",
    customsValueDest: customsValueDisplay,
    deMinimisExempt,
    deMinimisReason,
    adValoremDutyDest,
    flatDutyDest: 0,
    additionalTariffDest,
    unionHandlingFeeDest: 0,
    mpfDest: 0,
    vatOrGstBaseDest: vatBase,
    vatOrGstRate: jctRate,
    vatOrGstDest: jctDest,
    rulesApplied,
    warnings,
  };
}

function evaluateGb(ctx) {
  const rulesApplied = [];
  const warnings = [];
  const goodsGbp = roundMoney(ctx.goodsValueDestExact, "GBP");
  const cifGbp = roundMoney(ctx.cifValueDestExact, "GBP");
  const vatRate = ctx.destination.vatRate; // 20%

  if (ctx.originCountry === "GB") {
    return {
      customsValuationMethod: "DOMESTIC",
      customsValueDest: goodsGbp,
      deMinimisExempt: true,
      deMinimisReason: "Domestic UK shipment — no import customs duty.",
      adValoremDutyDest: 0,
      flatDutyDest: 0,
      additionalTariffDest: 0,
      unionHandlingFeeDest: 0,
      mpfDest: 0,
      vatOrGstBaseDest: cifGbp,
      vatOrGstRate: vatRate,
      vatOrGstDest: roundMoney(cifGbp * vatRate, "GBP"),
      rulesApplied: [{ code: "UK_DOMESTIC", title: "Domestic UK Shipment", impactAmountDest: 0 }],
      warnings,
    };
  }

  const under135 = ctx.goodsValueDestExact <= 135;
  let adValoremDutyDest = 0;
  let additionalTariffDest = 0;

  if (under135) {
    rulesApplied.push({
      code: "UK_135_EXEMPT",
      title: "UK £135 Duty Threshold (20% VAT at POS)",
      impactAmountDest: 0,
    });
  } else {
    adValoremDutyDest = roundMoney(ctx.cifValueDestExact * ctx.mfnDutyRate, "GBP");
    additionalTariffDest = roundMoney(
      ctx.cifValueDestExact * ctx.additionalTariffRate,
      "GBP"
    );
    rulesApplied.push({
      code: "UK_GLOBAL_TARIFF",
      title: "UK Global Tariff Ad Valorem Duty (> £135)",
      impactAmountDest: roundMoney(adValoremDutyDest + additionalTariffDest, "GBP"),
    });
  }

  const totalDuty = roundMoney(adValoremDutyDest + additionalTariffDest, "GBP");
  const vatBase = roundMoney(ctx.cifValueDestExact + totalDuty, "GBP");
  const vatDest = roundMoney(vatBase * vatRate, "GBP");

  return {
    customsValuationMethod: "CIF",
    customsValueDest: cifGbp,
    deMinimisExempt: under135,
    deMinimisReason: under135
      ? "Exempt from UK customs duty (intrinsic value <= £135); 20% UK VAT still applies."
      : `Intrinsic value (£${goodsGbp.toFixed(2)}) exceeds £135 — UK Global Tariff duty + 20% VAT apply.`,
    adValoremDutyDest,
    flatDutyDest: 0,
    additionalTariffDest,
    unionHandlingFeeDest: 0,
    mpfDest: 0,
    vatOrGstBaseDest: vatBase,
    vatOrGstRate: vatRate,
    vatOrGstDest: vatDest,
    rulesApplied,
    warnings,
  };
}

function evaluateCa(ctx) {
  const rulesApplied = [];
  const warnings = [];
  const goodsCad = roundMoney(ctx.goodsValueDestExact, "CAD");
  const gstRate = ctx.destination.vatRate; // 5%

  if (ctx.originCountry === "CA") {
    return {
      customsValuationMethod: "DOMESTIC",
      customsValueDest: goodsCad,
      deMinimisExempt: true,
      deMinimisReason: "Domestic Canada shipment — no import duty.",
      adValoremDutyDest: 0,
      flatDutyDest: 0,
      additionalTariffDest: 0,
      unionHandlingFeeDest: 0,
      mpfDest: 0,
      vatOrGstBaseDest: goodsCad,
      vatOrGstRate: gstRate,
      vatOrGstDest: roundMoney(goodsCad * gstRate, "CAD"),
      rulesApplied: [{ code: "CA_DOMESTIC", title: "Domestic Canada Shipment", impactAmountDest: 0 }],
      warnings,
    };
  }

  const isUsmcaCourier =
    (ctx.originCountry === "US" || ctx.originCountry === "MX") &&
    ctx.shippingChannel === "EXPRESS_COURIER";

  const dutyThreshold = isUsmcaCourier ? 150 : 20;
  const taxThreshold = isUsmcaCourier ? 40 : 20;

  const dutyExempt = ctx.goodsValueDestExact <= dutyThreshold;
  const taxExempt = ctx.goodsValueDestExact <= taxThreshold;

  let adValoremDutyDest = 0;
  let additionalTariffDest = 0;

  if (!dutyExempt) {
    adValoremDutyDest = roundMoney(ctx.goodsValueDestExact * ctx.mfnDutyRate, "CAD");
    additionalTariffDest = roundMoney(
      ctx.goodsValueDestExact * ctx.additionalTariffRate,
      "CAD"
    );
    rulesApplied.push({
      code: "CA_CBSA_DUTY",
      title: `Canada CBSA Duty (> CAD ${dutyThreshold})`,
      impactAmountDest: roundMoney(adValoremDutyDest + additionalTariffDest, "CAD"),
    });
  } else {
    rulesApplied.push({
      code: isUsmcaCourier ? "CA_USMCA_150_DUTY_EXEMPT" : "CA_CIRO_20_EXEMPT",
      title: isUsmcaCourier
        ? "Canada CUSMA Courier Duty Remission (<= CAD 150)"
        : "Canada General Remission (<= CAD 20)",
      impactAmountDest: 0,
    });
  }

  const totalDuty = roundMoney(adValoremDutyDest + additionalTariffDest, "CAD");
  const vatBase = taxExempt ? 0 : roundMoney(ctx.goodsValueDestExact + totalDuty, "CAD");
  const gstDest = taxExempt ? 0 : roundMoney(vatBase * gstRate, "CAD");

  if (isUsmcaCourier && dutyExempt && !taxExempt) {
    rulesApplied.push({
      code: "CA_USMCA_40_GST_APPLIES",
      title: "Canada CUSMA GST Applies (> CAD 40, <= CAD 150)",
      impactAmountDest: gstDest,
    });
  }

  warnings.push(
    "Includes 5% federal GST only; provincial PST/HST (e.g., 13% ON, 15% NS) varies by province."
  );

  return {
    customsValuationMethod: "FOB",
    customsValueDest: goodsCad,
    deMinimisExempt: dutyExempt,
    deMinimisReason: dutyExempt
      ? isUsmcaCourier
        ? `US/MX courier <= CAD 150 is duty-exempt (5% GST applies > CAD 40).`
        : `Duty & GST exempt under Canada CAD 20 threshold.`
      : `Goods value (CA$${goodsCad.toFixed(2)}) exceeds CAD ${dutyThreshold} duty threshold.`,
    adValoremDutyDest,
    flatDutyDest: 0,
    additionalTariffDest,
    unionHandlingFeeDest: 0,
    mpfDest: 0,
    vatOrGstBaseDest: vatBase,
    vatOrGstRate: gstRate,
    vatOrGstDest: gstDest,
    rulesApplied,
    warnings,
  };
}

function evaluateAu(ctx) {
  const rulesApplied = [];
  const warnings = [];
  const goodsAud = roundMoney(ctx.goodsValueDestExact, "AUD");
  const cifAud = roundMoney(ctx.cifValueDestExact, "AUD");
  const gstRate = ctx.destination.vatRate; // 10%

  if (ctx.originCountry === "AU") {
    return {
      customsValuationMethod: "DOMESTIC",
      customsValueDest: goodsAud,
      deMinimisExempt: true,
      deMinimisReason: "Domestic Australia shipment — no import duty.",
      adValoremDutyDest: 0,
      flatDutyDest: 0,
      additionalTariffDest: 0,
      unionHandlingFeeDest: 0,
      mpfDest: 0,
      vatOrGstBaseDest: cifAud,
      vatOrGstRate: gstRate,
      vatOrGstDest: roundMoney(cifAud * gstRate, "AUD"),
      rulesApplied: [{ code: "AU_DOMESTIC", title: "Domestic Australia Shipment", impactAmountDest: 0 }],
      warnings,
    };
  }

  const under1000 = ctx.goodsValueDestExact <= 1000;
  let adValoremDutyDest = 0;
  let additionalTariffDest = 0;

  if (under1000) {
    rulesApplied.push({
      code: "AU_1000_DUTY_EXEMPT",
      title: "Australia AUD 1,000 Duty Exemption + 10% LVIG GST",
      impactAmountDest: 0,
    });
  } else {
    adValoremDutyDest = roundMoney(ctx.goodsValueDestExact * ctx.mfnDutyRate, "AUD");
    additionalTariffDest = roundMoney(
      ctx.goodsValueDestExact * ctx.additionalTariffRate,
      "AUD"
    );
    rulesApplied.push({
      code: "AU_FORMAL_DUTY",
      title: "Australia Formal Import Duty (> AUD 1,000)",
      impactAmountDest: roundMoney(adValoremDutyDest + additionalTariffDest, "AUD"),
    });
  }

  const totalDuty = roundMoney(adValoremDutyDest + additionalTariffDest, "AUD");
  const vatBase = roundMoney(ctx.cifValueDestExact + totalDuty, "AUD");
  const gstDest = roundMoney(vatBase * gstRate, "AUD");

  return {
    customsValuationMethod: "FOB",
    customsValueDest: goodsAud,
    deMinimisExempt: under1000,
    deMinimisReason: under1000
      ? "Duty-exempt under Australia AUD 1,000 threshold; 10% GST still applies."
      : `Goods value (A$${goodsAud.toFixed(2)}) exceeds AUD 1,000 — duty + 10% GST apply.`,
    adValoremDutyDest,
    flatDutyDest: 0,
    additionalTariffDest,
    unionHandlingFeeDest: 0,
    mpfDest: 0,
    vatOrGstBaseDest: vatBase,
    vatOrGstRate: gstRate,
    vatOrGstDest: gstDest,
    rulesApplied,
    warnings,
  };
}

/**
 * Main deterministic landed cost & DDP pricing calculation.
 *
 * @param {object} input
 * @returns {object} Detailed landed cost result
 */
export function calculateLandedCost(input) {
  if (!input || typeof input !== "object") {
    throw new Error("Input object is required.");
  }

  const originCountry = String(input.originCountry || "CN").trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(originCountry)) {
    throw new Error(`Invalid originCountry: "${input.originCountry}".`);
  }

  const destCode = String(input.destinationCountry || "DE").trim().toUpperCase();
  const destination = DESTINATIONS[destCode];
  if (!destination) {
    throw new Error(`Unsupported destinationCountry: "${destCode}".`);
  }

  const categoryId = input.categoryId || "apparel_knit";
  const category = PRODUCT_CATEGORIES[categoryId];
  if (!category) {
    throw new Error(`Unsupported categoryId: "${categoryId}".`);
  }

  const effectiveDate = input.effectiveDate || "2026-11-15";
  assertIsoDate(effectiveDate);

  const itemPrice = Number(input.itemPrice);
  const shippingCost = Number(input.shippingCost ?? 0);
  const insuranceCost = Number(input.insuranceCost ?? 0);
  assertNonNegative("itemPrice", itemPrice);
  assertNonNegative("shippingCost", shippingCost);
  assertNonNegative("insuranceCost", insuranceCost);

  const quantity = input.quantity ?? 1;
  if (!Number.isInteger(quantity) || quantity < 1) {
    throw new Error("Invalid quantity: must be an integer >= 1.");
  }

  const distinctItemLines = input.distinctItemLines ?? 1;
  if (!Number.isInteger(distinctItemLines) || distinctItemLines < 1) {
    throw new Error("Invalid distinctItemLines: must be an integer >= 1.");
  }

  const mfnDutyRate =
    input.customDutyRate !== undefined && input.customDutyRate !== null
      ? Number(input.customDutyRate)
      : category.mfnRates[destination.jurisdiction];
  assertRate("customDutyRate", mfnDutyRate);

  const isCnOrHk = originCountry === "CN" || originCountry === "HK";
  let additionalTariffRate = 0;
  if (input.additionalTariffRate !== undefined && input.additionalTariffRate !== null) {
    additionalTariffRate = Number(input.additionalTariffRate);
  } else if (
    input.includeCnSection301Estimate &&
    destination.jurisdiction === "US" &&
    isCnOrHk
  ) {
    additionalTariffRate = category.cnSec301Estimate;
  }
  assertRate("additionalTariffRate", additionalTariffRate);

  const unitCogs =
    input.unitCogs !== undefined && input.unitCogs !== null && input.unitCogs !== ""
      ? Number(input.unitCogs)
      : null;
  if (unitCogs !== null) {
    assertNonNegative("unitCogs", unitCogs);
  }

  const targetGrossMarginPct =
    input.targetGrossMarginPct !== undefined &&
    input.targetGrossMarginPct !== null &&
    input.targetGrossMarginPct !== ""
      ? Number(input.targetGrossMarginPct)
      : null;
  if (targetGrossMarginPct !== null) {
    if (
      !Number.isFinite(targetGrossMarginPct) ||
      targetGrossMarginPct < 0 ||
      targetGrossMarginPct >= 0.99
    ) {
      throw new Error("Invalid targetGrossMarginPct: must be >= 0 and < 0.99.");
    }
  }

  const inputCurrency = String(input.currency || "USD").toUpperCase();
  const fxSnapshot = input.fxSnapshot || OFFLINE_FALLBACK_FX;
  const destCurrency = destination.currency;
  const fxRateToDestination = getFxRate(inputCurrency, destCurrency, fxSnapshot);

  const goodsValueDestExact = convertCurrency(
    itemPrice * quantity,
    inputCurrency,
    destCurrency,
    fxSnapshot
  );
  const shippingDestExact = convertCurrency(
    shippingCost,
    inputCurrency,
    destCurrency,
    fxSnapshot
  );
  const insuranceDestExact = convertCurrency(
    insuranceCost,
    inputCurrency,
    destCurrency,
    fxSnapshot
  );
  const cifValueDestExact =
    goodsValueDestExact + shippingDestExact + insuranceDestExact;

  const ctx = {
    originCountry,
    destination,
    category,
    effectiveDate,
    importMode: input.importMode || "B2C_COMMERCIAL",
    shippingChannel: input.shippingChannel || "EXPRESS_COURIER",
    distinctItemLines,
    euWarehouseDispatched: Boolean(input.euWarehouseDispatched),
    goodsValueDestExact,
    shippingDestExact,
    insuranceDestExact,
    cifValueDestExact,
    mfnDutyRate,
    additionalTariffRate,
  };

  let evalOut;
  switch (destination.jurisdiction) {
    case "US":
      evalOut = evaluateUs(ctx);
      break;
    case "EU":
      evalOut = evaluateEu(ctx);
      break;
    case "JP":
      evalOut = evaluateJp(ctx);
      break;
    case "GB":
      evalOut = evaluateGb(ctx);
      break;
    case "CA":
      evalOut = evaluateCa(ctx);
      break;
    case "AU":
      evalOut = evaluateAu(ctx);
      break;
    default:
      throw new Error(`Unsupported jurisdiction: ${destination.jurisdiction}`);
  }

  const goodsValueDest = roundMoney(goodsValueDestExact, destCurrency);
  const shippingDest = roundMoney(shippingDestExact, destCurrency);
  const insuranceDest = roundMoney(insuranceDestExact, destCurrency);
  const cifValueDest = roundMoney(cifValueDestExact, destCurrency);

  const totalDutyDest = roundMoney(
    evalOut.adValoremDutyDest +
      evalOut.flatDutyDest +
      evalOut.additionalTariffDest,
    destCurrency
  );

  const totalTaxesAndFeesDest = roundMoney(
    totalDutyDest +
      evalOut.unionHandlingFeeDest +
      evalOut.mpfDest +
      evalOut.vatOrGstDest,
    destCurrency
  );

  const totalLandedCostDest = roundMoney(
    cifValueDest + totalTaxesAndFeesDest,
    destCurrency
  );
  const totalLandedCostInput = roundMoney(
    convertCurrency(totalLandedCostDest, destCurrency, inputCurrency, fxSnapshot),
    inputCurrency
  );
  const landedCostPerUnitDest = roundMoney(
    totalLandedCostDest / quantity,
    destCurrency
  );

  const effectiveTaxBurdenPct =
    goodsValueDest > 0
      ? Math.round((totalTaxesAndFeesDest / goodsValueDest) * 10000) / 10000
      : 0;

  // Target gross margin DDP recommended retail price calculation
  let recommendedDdpPriceDest = null;
  let recommendedDdpPriceInput = null;
  let marginAtCurrentPricePct = null;

  const totalCogsDest =
    unitCogs !== null
      ? convertCurrency(unitCogs * quantity, inputCurrency, destCurrency, fxSnapshot)
      : null;

  if (totalCogsDest !== null && goodsValueDest > 0) {
    const merchantDdpCostDest =
      totalCogsDest + shippingDest + insuranceDest + totalTaxesAndFeesDest;
    marginAtCurrentPricePct =
      Math.round(((goodsValueDest - merchantDdpCostDest) / goodsValueDest) * 10000) /
      10000;
  }

  if (targetGrossMarginPct !== null) {
    const costPerUnitDest =
      totalCogsDest !== null
        ? (totalCogsDest + shippingDest + insuranceDest + totalTaxesAndFeesDest) /
          quantity
        : totalLandedCostDest / quantity;
    const minPriceDest = costPerUnitDest / (1 - targetGrossMarginPct);
    recommendedDdpPriceDest = roundMoney(minPriceDest, destCurrency);
    recommendedDdpPriceInput = roundMoney(
      convertCurrency(minPriceDest, destCurrency, inputCurrency, fxSnapshot),
      inputCurrency
    );
  }

  return {
    originCountry,
    destinationCountry: destination.code,
    destinationName: destination.name,
    jurisdiction: destination.jurisdiction,
    categoryId: category.id,
    hsPrefix: category.hsPrefix,
    effectiveDate,
    inputCurrency,
    destinationCurrency: destCurrency,
    fxRateToDestination: Math.round(fxRateToDestination * 1e6) / 1e6,
    fxDate: fxSnapshot.date,
    quantity,
    distinctItemLines,
    customsValuationMethod: evalOut.customsValuationMethod,
    goodsValueDest,
    shippingDest,
    insuranceDest,
    cifValueDest,
    customsValueDest: evalOut.customsValueDest,
    mfnDutyRateApplied: mfnDutyRate,
    additionalTariffRateApplied: additionalTariffRate,
    deMinimisExempt: evalOut.deMinimisExempt,
    deMinimisReason: evalOut.deMinimisReason,
    breakdown: {
      adValoremDutyDest: evalOut.adValoremDutyDest,
      flatDutyDest: evalOut.flatDutyDest,
      additionalTariffDest: evalOut.additionalTariffDest,
      totalDutyDest,
      unionHandlingFeeDest: evalOut.unionHandlingFeeDest,
      mpfDest: evalOut.mpfDest,
      vatOrGstBaseDest: evalOut.vatOrGstBaseDest,
      vatOrGstRate: evalOut.vatOrGstRate,
      vatOrGstLabel: destination.taxLabel,
      vatOrGstDest: evalOut.vatOrGstDest,
      totalTaxesAndFeesDest,
      totalLandedCostDest,
      totalLandedCostInput,
      landedCostPerUnitDest,
      effectiveTaxBurdenPct,
    },
    pricing: {
      targetGrossMarginPct,
      recommendedDdpPriceDest,
      recommendedDdpPriceInput,
      marginAtCurrentPricePct,
    },
    rulesApplied: evalOut.rulesApplied,
    warnings: evalOut.warnings,
  };
}
