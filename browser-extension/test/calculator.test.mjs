import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  calculateLandedCost,
  DATE_PRESETS,
  DESTINATIONS,
} from "../src/calculator.js";
import {
  convertCurrency,
  isValidFxSnapshot,
  OFFLINE_FALLBACK_FX,
} from "../src/fx.js";

describe("US Section 321 suspension & statutory repeal", () => {
  it("assesses duty on FOB value (excluding shipping) with CN Section 301 estimate and $2.62 informal MPF", () => {
    const res = calculateLandedCost({
      originCountry: "CN",
      destinationCountry: "US",
      categoryId: "leather_bags", // US MFN 9%, CN Sec 301 estimate 25%
      effectiveDate: "2026-11-15",
      itemPrice: 100,
      shippingCost: 25,
      currency: "USD",
      shippingChannel: "EXPRESS_COURIER",
      includeCnSection301Estimate: true,
    });

    assert.equal(res.customsValuationMethod, "FOB");
    assert.equal(res.customsValueDest, 100);
    assert.equal(res.deMinimisExempt, false);
    assert.equal(res.breakdown.adValoremDutyDest, 9); // 9% of $100 FOB (not $125 CIF)
    assert.equal(res.breakdown.additionalTariffDest, 25); // 25% Sec 301 on $100 FOB
    assert.equal(res.breakdown.totalDutyDest, 34);
    assert.equal(res.breakdown.mpfDest, 2.62);
    assert.equal(res.breakdown.vatOrGstDest, 0);
    assert.equal(res.breakdown.totalTaxesAndFeesDest, 36.62);
    assert.equal(res.breakdown.totalLandedCostDest, 161.62);
  });

  it("charges $7.20 postal customs fee on US postal entries and applies Jul 2027 statutory repeal rule", () => {
    const res = calculateLandedCost({
      originCountry: "VN",
      destinationCountry: "US",
      categoryId: "apparel_woven", // US MFN 16.5%
      effectiveDate: "2027-07-15",
      itemPrice: 80,
      shippingCost: 12,
      currency: "USD",
      shippingChannel: "POSTAL",
    });

    assert.equal(res.deMinimisExempt, false);
    assert.equal(res.breakdown.adValoremDutyDest, 13.2);
    assert.equal(res.breakdown.mpfDest, 7.2);
    assert.ok(
      res.rulesApplied.some((r) => r.code === "US_SEC_321_REPEAL_2027"),
      "Expected US_SEC_321_REPEAL_2027 rule"
    );
  });

  it("computes formal entry MPF (0.3464%, min $32.71, max $634.62) above $2,500", () => {
    const res = calculateLandedCost({
      originCountry: "DE",
      destinationCountry: "US",
      categoryId: "consumer_electronics",
      effectiveDate: "2027-07-15",
      itemPrice: 3000,
      shippingCost: 100,
      currency: "USD",
    });

    assert.equal(res.breakdown.mpfDest, 32.71);
  });
});

describe("EU 2026–2027 rules (€3 flat duty + €2 / €0.50 UHF + destination VAT)", () => {
  it("exempts <= €150 intrinsic value from duty in May 2026 while applying German 19% VAT", () => {
    const res = calculateLandedCost({
      originCountry: "CN",
      destinationCountry: "DE",
      categoryId: "apparel_knit",
      effectiveDate: "2026-05-15",
      itemPrice: 100,
      shippingCost: 20,
      currency: "EUR",
    });

    assert.equal(res.deMinimisExempt, true);
    assert.equal(res.breakdown.flatDutyDest, 0);
    assert.equal(res.breakdown.unionHandlingFeeDest, 0);
    assert.equal(res.breakdown.vatOrGstRate, 0.19);
    assert.equal(res.breakdown.vatOrGstDest, 22.8); // 19% of €120 CIF
  });

  it("applies €3 flat duty per distinct HS line in July 2026 without UHF", () => {
    const res = calculateLandedCost({
      originCountry: "CN",
      destinationCountry: "FR",
      categoryId: "home_kitchen",
      effectiveDate: "2026-07-15",
      itemPrice: 90,
      shippingCost: 10,
      currency: "EUR",
      distinctItemLines: 3,
    });

    assert.equal(res.deMinimisExempt, false);
    assert.equal(res.breakdown.flatDutyDest, 9); // 3 lines × €3
    assert.equal(res.breakdown.unionHandlingFeeDest, 0);
    // FR 20% VAT on (€100 CIF + €9 flat duty) = €21.80
    assert.equal(res.breakdown.vatOrGstDest, 21.8);
    assert.equal(res.breakdown.totalLandedCostDest, 130.8);
  });

  it("applies €3 flat duty + €2 direct UHF vs €0.50 EU 3PL UHF in Nov 2026", () => {
    const direct = calculateLandedCost({
      originCountry: "CN",
      destinationCountry: "DE",
      categoryId: "home_kitchen",
      effectiveDate: "2026-11-15",
      itemPrice: 50,
      shippingCost: 10,
      currency: "EUR",
      distinctItemLines: 1,
      euWarehouseDispatched: false,
    });

    const warehouse = calculateLandedCost({
      originCountry: "CN",
      destinationCountry: "DE",
      categoryId: "home_kitchen",
      effectiveDate: "2026-11-15",
      itemPrice: 50,
      shippingCost: 10,
      currency: "EUR",
      distinctItemLines: 1,
      euWarehouseDispatched: true,
    });

    assert.equal(direct.breakdown.flatDutyDest, 3);
    assert.equal(direct.breakdown.unionHandlingFeeDest, 2);
    // 19% VAT on (€60 CIF + €3 + €2 = €65) = €12.35
    assert.equal(direct.breakdown.vatOrGstDest, 12.35);

    assert.equal(warehouse.breakdown.flatDutyDest, 3);
    assert.equal(warehouse.breakdown.unionHandlingFeeDest, 0.5);
    // 19% VAT on (€60 CIF + €3 + €0.50 = €63.50) = €12.07
    assert.equal(warehouse.breakdown.vatOrGstDest, 12.07);
    assert.ok(
      warehouse.breakdown.totalLandedCostDest < direct.breakdown.totalLandedCostDest
    );
  });

  it("supports exact destination VAT rates for DE 19%, FR 20%, NL 21%, ES 21%, IT 22%", () => {
    const expected = { DE: 0.19, FR: 0.2, NL: 0.21, ES: 0.21, IT: 0.22 };
    for (const [code, rate] of Object.entries(expected)) {
      const res = calculateLandedCost({
        originCountry: "CN",
        destinationCountry: code,
        categoryId: "toys_games",
        effectiveDate: "2026-11-15",
        itemPrice: 40,
        shippingCost: 10,
        currency: "EUR",
      });
      assert.equal(DESTINATIONS[code].vatRate, rate);
      assert.equal(res.breakdown.vatOrGstRate, rate);
    }
  });
});

describe("Japan 10,000 JPY rule (60% personal vs 100% B2C CIF & knitwear/leather exclusion)", () => {
  it("exempts non-excluded personal import at ¥16,666 retail (60% = ¥9,999 <= ¥10,000)", () => {
    const res = calculateLandedCost({
      originCountry: "US",
      destinationCountry: "JP",
      categoryId: "home_kitchen",
      effectiveDate: "2026-11-15",
      itemPrice: 16666,
      shippingCost: 3000,
      currency: "JPY",
      importMode: "PERSONAL",
    });

    assert.equal(res.customsValuationMethod, "JP_60PCT_PERSONAL");
    assert.equal(res.customsValueDest, 9999);
    assert.equal(res.deMinimisExempt, true);
    assert.equal(res.breakdown.totalDutyDest, 0);
    assert.equal(res.breakdown.vatOrGstDest, 0);
  });

  it("taxes B2C commercial import on 100% CIF when CIF exceeds ¥10,000", () => {
    const res = calculateLandedCost({
      originCountry: "US",
      destinationCountry: "JP",
      categoryId: "home_kitchen", // JP MFN 3.9%
      effectiveDate: "2026-11-15",
      itemPrice: 12000,
      shippingCost: 2000,
      currency: "JPY",
      importMode: "B2C_COMMERCIAL",
    });

    assert.equal(res.customsValuationMethod, "CIF");
    assert.equal(res.customsValueDest, 14000);
    assert.equal(res.deMinimisExempt, false);
    // Duty: floor(14000 * 0.039 / 100) * 100 = floor(546/100)*100 = 500
    assert.equal(res.breakdown.adValoremDutyDest, 500);
    // JCT base: floor((14000 + 500)/1000)*1000 = 14000; JCT = 1400
    assert.equal(res.breakdown.vatOrGstDest, 1400);
  });

  it("enforces mandatory exclusion and warning for knitwear and leather even <= ¥10,000", () => {
    for (const categoryId of ["apparel_knit", "leather_bags", "leather_footwear"]) {
      const res = calculateLandedCost({
        originCountry: "CN",
        destinationCountry: "JP",
        categoryId,
        effectiveDate: "2026-11-15",
        itemPrice: 8000,
        shippingCost: 1000,
        currency: "JPY",
        importMode: "PERSONAL",
      });

      assert.equal(res.deMinimisExempt, false);
      assert.ok(res.breakdown.totalDutyDest > 0, `${categoryId} must be dutiable`);
      assert.ok(res.breakdown.vatOrGstDest > 0, `${categoryId} must incur JCT`);
      assert.ok(
        res.warnings.some((w) => w.toLowerCase().includes("mandatory exclusion")),
        `${categoryId} must emit mandatory exclusion warning`
      );
    }
  });
});

describe("UK, Canada, and Australia landed cost rules", () => {
  it("UK: exempts duty <= £135 and charges 20% VAT; charges MFN duty > £135", () => {
    const low = calculateLandedCost({
      originCountry: "CN",
      destinationCountry: "GB",
      categoryId: "apparel_woven", // UK MFN 12%
      effectiveDate: "2026-11-15",
      itemPrice: 100,
      shippingCost: 15,
      currency: "GBP",
    });
    assert.equal(low.deMinimisExempt, true);
    assert.equal(low.breakdown.totalDutyDest, 0);
    assert.equal(low.breakdown.vatOrGstDest, 23); // 20% of £115 CIF

    const high = calculateLandedCost({
      originCountry: "CN",
      destinationCountry: "GB",
      categoryId: "apparel_woven",
      effectiveDate: "2026-11-15",
      itemPrice: 200,
      shippingCost: 20,
      currency: "GBP",
    });
    assert.equal(high.deMinimisExempt, false);
    assert.equal(high.breakdown.adValoremDutyDest, 26.4); // 12% of £220
    assert.equal(high.breakdown.vatOrGstDest, 49.28); // 20% of £246.40
  });

  it("Canada: applies CUSMA CAD 40 tax / CAD 150 duty thresholds for US courier + 5% GST", () => {
    const res = calculateLandedCost({
      originCountry: "US",
      destinationCountry: "CA",
      categoryId: "apparel_woven",
      effectiveDate: "2026-11-15",
      itemPrice: 100,
      shippingCost: 15,
      currency: "CAD",
      shippingChannel: "EXPRESS_COURIER",
    });

    assert.equal(res.deMinimisExempt, true); // <= CAD 150 duty-exempt
    assert.equal(res.breakdown.totalDutyDest, 0);
    assert.equal(res.breakdown.vatOrGstDest, 5); // > CAD 40 -> 5% GST on CAD 100 FOB
  });

  it("Australia: exempts duty <= AUD 1,000 while applying 10% GST on CIF", () => {
    const res = calculateLandedCost({
      originCountry: "CN",
      destinationCountry: "AU",
      categoryId: "apparel_woven",
      effectiveDate: "2026-11-15",
      itemPrice: 500,
      shippingCost: 40,
      currency: "AUD",
    });

    assert.equal(res.deMinimisExempt, true);
    assert.equal(res.breakdown.totalDutyDest, 0);
    assert.equal(res.breakdown.vatOrGstDest, 54); // 10% of AUD 540 CIF
  });
});

describe("Target gross margin DDP retail pricing & FX helpers", () => {
  it("computes recommended DDP retail price and current margin with COGS", () => {
    const res = calculateLandedCost({
      originCountry: "CN",
      destinationCountry: "DE",
      categoryId: "home_kitchen",
      effectiveDate: "2026-11-15",
      itemPrice: 50,
      shippingCost: 10,
      currency: "EUR",
      unitCogs: 15,
      targetGrossMarginPct: 0.5,
    });

    // Total taxes & fees = €3 flat + €2 UHF + €12.35 VAT = €17.35
    // Merchant DDP cost = €15 COGS + €10 ship + €17.35 taxes = €42.35
    // Recommended DDP retail at 50% margin = €42.35 / 0.5 = €84.70
    assert.equal(res.pricing.recommendedDdpPriceDest, 84.7);
    assert.equal(res.pricing.marginAtCurrentPricePct, 0.153); // (50 - 42.35) / 50 = 0.153
  });

  it("validates FX snapshots and converts currencies cleanly with offline fallback", () => {
    assert.equal(isValidFxSnapshot(OFFLINE_FALLBACK_FX), true);
    assert.equal(isValidFxSnapshot({ base: "USD", rates: {} }), false);
    assert.equal(DATE_PRESETS.length, 4);

    const eurFromUsd = convertCurrency(108.01, "USD", "EUR", OFFLINE_FALLBACK_FX);
    assert.ok(Math.abs(eurFromUsd - 100) < 0.01);
  });
});
