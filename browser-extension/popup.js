/**
 * DutyMeter Quick Checker popup controller.
 * Clean, unminified ES module using DOM APIs exclusively (no innerHTML).
 */

import {
  calculateLandedCost,
  DATE_PRESETS,
  DESTINATIONS,
  PRODUCT_CATEGORIES,
} from "./src/calculator.js";
import {
  formatMoney,
  loadFxRates,
  OFFLINE_FALLBACK_FX,
} from "./src/fx.js";

const els = {
  presetGrid: document.getElementById("presetGrid"),
  fxStatus: document.getElementById("fxStatus"),
  refreshFxBtn: document.getElementById("refreshFxBtn"),
  originCountry: document.getElementById("originCountry"),
  destinationCountry: document.getElementById("destinationCountry"),
  categoryId: document.getElementById("categoryId"),
  itemPrice: document.getElementById("itemPrice"),
  currency: document.getElementById("currency"),
  shippingCost: document.getElementById("shippingCost"),
  euOptions: document.getElementById("euOptions"),
  distinctItemLines: document.getElementById("distinctItemLines"),
  euWarehouseDispatched: document.getElementById("euWarehouseDispatched"),
  usOptions: document.getElementById("usOptions"),
  usShippingChannel: document.getElementById("usShippingChannel"),
  additionalTariffPct: document.getElementById("additionalTariffPct"),
  jpOptions: document.getElementById("jpOptions"),
  jpImportMode: document.getElementById("jpImportMode"),
  caOptions: document.getElementById("caOptions"),
  caShippingChannel: document.getElementById("caShippingChannel"),
  targetMarginPct: document.getElementById("targetMarginPct"),
  unitCogs: document.getElementById("unitCogs"),
  totalLandedDest: document.getElementById("totalLandedDest"),
  totalLandedAlt: document.getElementById("totalLandedAlt"),
  taxBurdenPill: document.getElementById("taxBurdenPill"),
  deMinimisPill: document.getElementById("deMinimisPill"),
  ddpStrip: document.getElementById("ddpStrip"),
  ddpMeta: document.getElementById("ddpMeta"),
  ddpPrice: document.getElementById("ddpPrice"),
  breakdownList: document.getElementById("breakdownList"),
  ruleSummary: document.getElementById("ruleSummary"),
  warningsBox: document.getElementById("warningsBox"),
};

const state = {
  effectiveDate: "2026-11-15",
  fxSnapshot: OFFLINE_FALLBACK_FX,
  fxStatus: "offline",
  userEditedSec301: false,
};

function renderPresets() {
  els.presetGrid.replaceChildren();
  for (const preset of DATE_PRESETS) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "preset-btn";
    btn.textContent = preset.label;
    btn.title = `${preset.effectiveDate}: ${preset.summary}`;
    btn.dataset.date = preset.effectiveDate;
    if (preset.effectiveDate === state.effectiveDate) {
      btn.classList.add("active");
      btn.setAttribute("aria-pressed", "true");
    } else {
      btn.setAttribute("aria-pressed", "false");
    }
    btn.addEventListener("click", () => {
      state.effectiveDate = preset.effectiveDate;
      updatePresetActiveState();
      recalculate();
    });
    els.presetGrid.appendChild(btn);
  }
}

function updatePresetActiveState() {
  for (const btn of els.presetGrid.querySelectorAll(".preset-btn")) {
    const isActive = btn.dataset.date === state.effectiveDate;
    btn.classList.toggle("active", isActive);
    btn.setAttribute("aria-pressed", String(isActive));
  }
}

function populateCategories() {
  els.categoryId.replaceChildren();
  for (const cat of Object.values(PRODUCT_CATEGORIES)) {
    const opt = document.createElement("option");
    opt.value = cat.id;
    opt.textContent = `HS ${cat.hsPrefix} · ${cat.name}`;
    if (cat.id === "apparel_knit") opt.selected = true;
    els.categoryId.appendChild(opt);
  }
}

function syncSuggestedSec301() {
  if (state.userEditedSec301) return;
  const origin = els.originCountry.value;
  const cat = PRODUCT_CATEGORIES[els.categoryId.value];
  const isCnOrHk = origin === "CN" || origin === "HK";
  if (isCnOrHk && cat) {
    els.additionalTariffPct.value = String(
      Math.round(cat.cnSec301Estimate * 1000) / 10
    );
  } else {
    els.additionalTariffPct.value = "0";
  }
}

function updateContextualRows() {
  const dest = DESTINATIONS[els.destinationCountry.value];
  const jurisdiction = dest?.jurisdiction ?? "EU";

  els.euOptions.classList.toggle("hidden", jurisdiction !== "EU");
  els.usOptions.classList.toggle("hidden", jurisdiction !== "US");
  els.jpOptions.classList.toggle("hidden", jurisdiction !== "JP");
  els.caOptions.classList.toggle("hidden", jurisdiction !== "CA");
}

function updateFxBadge() {
  const dateStr = state.fxSnapshot?.date ?? "";
  els.fxStatus.classList.toggle("live", state.fxStatus === "live");
  if (state.fxStatus === "live") {
    els.fxStatus.textContent = `ECB ${dateStr}`;
    els.fxStatus.title = `Live ECB reference rates fetched from dutymeter.com (${dateStr})`;
  } else if (state.fxStatus === "cached") {
    els.fxStatus.textContent = `Cached ${dateStr}`;
    els.fxStatus.title = `Cached ECB reference rates (${dateStr})`;
  } else {
    els.fxStatus.textContent = `Offline ${dateStr}`;
    els.fxStatus.title = `Built-in offline ECB snapshot (${dateStr})`;
  }
}

function makeBreakdownRow(label, value, isTotal = false) {
  const row = document.createElement("div");
  row.className = isTotal ? "b-row total" : "b-row";

  const k = document.createElement("span");
  k.className = "b-k";
  k.textContent = label;

  const v = document.createElement("span");
  v.className = "b-v";
  v.textContent = value;

  row.append(k, v);
  return row;
}

function safeNumber(inputEl, fallback = 0) {
  const n = Number(inputEl.value);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

function recalculate() {
  const destCode = els.destinationCountry.value;
  const dest = DESTINATIONS[destCode];
  const jurisdiction = dest.jurisdiction;

  const itemPrice = safeNumber(els.itemPrice, 0);
  const shippingCost = safeNumber(els.shippingCost, 0);
  const distinctItemLines = Math.max(
    1,
    Math.floor(safeNumber(els.distinctItemLines, 1))
  );
  const targetMarginRaw = Math.min(95, safeNumber(els.targetMarginPct, 50));
  const unitCogsVal = els.unitCogs.value.trim();
  const unitCogs = unitCogsVal !== "" ? safeNumber(els.unitCogs, 0) : undefined;

  let shippingChannel = "EXPRESS_COURIER";
  if (jurisdiction === "US") shippingChannel = els.usShippingChannel.value;
  else if (jurisdiction === "CA") shippingChannel = els.caShippingChannel.value;

  const additionalTariffRate =
    jurisdiction === "US"
      ? safeNumber(els.additionalTariffPct, 0) / 100
      : 0;

  let result;
  try {
    result = calculateLandedCost({
      originCountry: els.originCountry.value,
      destinationCountry: destCode,
      categoryId: els.categoryId.value,
      effectiveDate: state.effectiveDate,
      itemPrice,
      shippingCost,
      currency: els.currency.value,
      distinctItemLines,
      euWarehouseDispatched: els.euWarehouseDispatched.value === "true",
      shippingChannel,
      importMode:
        jurisdiction === "JP" ? els.jpImportMode.value : "B2C_COMMERCIAL",
      additionalTariffRate,
      targetGrossMarginPct: targetMarginRaw / 100,
      unitCogs,
      fxSnapshot: state.fxSnapshot,
    });
  } catch (err) {
    els.ruleSummary.textContent = err instanceof Error ? err.message : String(err);
    return;
  }

  const destCcy = result.destinationCurrency;
  const inCcy = result.inputCurrency;
  const b = result.breakdown;

  // Hero totals
  els.totalLandedDest.textContent = formatMoney(b.totalLandedCostDest, destCcy);
  if (destCcy !== inCcy) {
    els.totalLandedAlt.textContent = `≈ ${formatMoney(b.totalLandedCostInput, inCcy)} (1 ${inCcy} = ${result.fxRateToDestination.toFixed(4)} ${destCcy})`;
  } else {
    els.totalLandedAlt.textContent = `Valuation: ${result.customsValuationMethod} (${formatMoney(result.customsValueDest, destCcy)})`;
  }

  // Pills
  els.taxBurdenPill.textContent = `${(b.effectiveTaxBurdenPct * 100).toFixed(1)}% Tax/Fee`;
  els.deMinimisPill.textContent = result.deMinimisExempt
    ? "Duty Exempt"
    : "Duty Applies";
  els.deMinimisPill.classList.toggle("exempt", result.deMinimisExempt);

  // Recommended DDP retail strip
  if (result.pricing.recommendedDdpPriceDest !== null) {
    els.ddpStrip.classList.remove("hidden");
    const marginText =
      result.pricing.marginAtCurrentPricePct !== null
        ? `at ${targetMarginRaw}% target (now ${(result.pricing.marginAtCurrentPricePct * 100).toFixed(1)}%)`
        : `for ${targetMarginRaw}% gross margin`;
    els.ddpMeta.textContent = marginText;
    els.ddpPrice.textContent =
      destCcy !== inCcy
        ? `${formatMoney(result.pricing.recommendedDdpPriceDest, destCcy)} (${formatMoney(result.pricing.recommendedDdpPriceInput, inCcy)})`
        : formatMoney(result.pricing.recommendedDdpPriceDest, destCcy);
  } else {
    els.ddpStrip.classList.add("hidden");
  }

  // Itemized breakdown
  const rows = [
    makeBreakdownRow(
      "Goods Value (FOB)",
      formatMoney(result.goodsValueDest, destCcy)
    ),
    makeBreakdownRow(
      "International Shipping",
      formatMoney(result.shippingDest, destCcy)
    ),
  ];

  if (b.flatDutyDest > 0) {
    rows.push(
      makeBreakdownRow(
        `EU €3 Flat Duty (${result.distinctItemLines} HS line${result.distinctItemLines > 1 ? "s" : ""})`,
        formatMoney(b.flatDutyDest, destCcy)
      )
    );
  } else {
    rows.push(
      makeBreakdownRow(
        `Customs Duty (MFN ${(result.mfnDutyRateApplied * 100).toFixed(1)}%)`,
        formatMoney(b.adValoremDutyDest, destCcy)
      )
    );
  }

  if (b.additionalTariffDest > 0) {
    rows.push(
      makeBreakdownRow(
        `Sec 301 / Additional (${(result.additionalTariffRateApplied * 100).toFixed(1)}%)`,
        formatMoney(b.additionalTariffDest, destCcy)
      )
    );
  }

  if (b.unionHandlingFeeDest > 0) {
    const uhfLabel =
      els.euWarehouseDispatched.value === "true"
        ? "EU Union Handling Fee (3PL)"
        : "EU Union Handling Fee (Direct)";
    rows.push(
      makeBreakdownRow(uhfLabel, formatMoney(b.unionHandlingFeeDest, destCcy))
    );
  }

  if (b.mpfDest > 0) {
    const mpfLabel =
      shippingChannel === "POSTAL" ? "US CBP Postal Fee" : "US Entry MPF";
    rows.push(makeBreakdownRow(mpfLabel, formatMoney(b.mpfDest, destCcy)));
  }

  if (b.vatOrGstRate > 0) {
    rows.push(
      makeBreakdownRow(
        b.vatOrGstLabel,
        formatMoney(b.vatOrGstDest, destCcy)
      )
    );
  }

  rows.push(
    makeBreakdownRow(
      "Total Duties, Taxes & Fees",
      formatMoney(b.totalTaxesAndFeesDest, destCcy),
      true
    )
  );

  els.breakdownList.replaceChildren(...rows);

  // Rule summary
  els.ruleSummary.textContent = result.deMinimisReason;

  // Warnings
  els.warningsBox.replaceChildren();
  for (const warning of result.warnings) {
    const item = document.createElement("div");
    const isCritical = warning.toLowerCase().includes("mandatory exclusion");
    item.className = isCritical ? "warn-item critical" : "warn-item";
    item.textContent = warning;
    els.warningsBox.appendChild(item);
  }
}

async function refreshFx(forceRefresh = false) {
  els.fxStatus.textContent = "FX: Updating…";
  const { snapshot, status } = await loadFxRates({ forceRefresh });
  state.fxSnapshot = snapshot;
  state.fxStatus = status;
  updateFxBadge();
  recalculate();
}

function bindEvents() {
  els.destinationCountry.addEventListener("change", () => {
    updateContextualRows();
    recalculate();
  });

  els.originCountry.addEventListener("change", () => {
    state.userEditedSec301 = false;
    syncSuggestedSec301();
    recalculate();
  });

  els.categoryId.addEventListener("change", () => {
    state.userEditedSec301 = false;
    syncSuggestedSec301();
    recalculate();
  });

  els.additionalTariffPct.addEventListener("input", () => {
    state.userEditedSec301 = true;
    recalculate();
  });

  const liveInputs = [
    els.itemPrice,
    els.currency,
    els.shippingCost,
    els.distinctItemLines,
    els.euWarehouseDispatched,
    els.usShippingChannel,
    els.jpImportMode,
    els.caShippingChannel,
    els.targetMarginPct,
    els.unitCogs,
  ];

  for (const el of liveInputs) {
    el.addEventListener("input", recalculate);
    el.addEventListener("change", recalculate);
  }

  els.refreshFxBtn.addEventListener("click", () => {
    refreshFx(true);
  });
}

// Initialize popup
renderPresets();
populateCategories();
syncSuggestedSec301();
updateContextualRows();
updateFxBadge();
bindEvents();
recalculate();
refreshFx(false);
