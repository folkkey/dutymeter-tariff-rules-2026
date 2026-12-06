/**
 * Live ECB FX rate loader with browser.storage.local caching and offline fallback.
 * Fetches only from https://dutymeter.com/data/fx-latest.json (matching host_permissions).
 */

export const FX_ENDPOINT = "https://dutymeter.com/data/fx-latest.json";
export const FX_STORAGE_KEY = "dutymeter_fx_cache_v1";
export const FX_CACHE_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

export const CURRENCY_META = Object.freeze({
  USD: { symbol: "$", decimals: 2, label: "USD ($)" },
  EUR: { symbol: "€", decimals: 2, label: "EUR (€)" },
  GBP: { symbol: "£", decimals: 2, label: "GBP (£)" },
  JPY: { symbol: "¥", decimals: 0, label: "JPY (¥)" },
  CAD: { symbol: "CA$", decimals: 2, label: "CAD (CA$)" },
  AUD: { symbol: "A$", decimals: 2, label: "AUD (A$)" },
  CNY: { symbol: "CN¥", decimals: 2, label: "CNY (CN¥)" },
});

/**
 * Built-in ECB reference rate snapshot (EUR base) used when offline or before first fetch.
 */
export const OFFLINE_FALLBACK_FX = Object.freeze({
  base: "EUR",
  date: "2026-12-04",
  source: "Built-in ECB fallback snapshot",
  rates: Object.freeze({
    EUR: 1,
    USD: 1.0801,
    GBP: 0.83413,
    JPY: 173.95,
    CAD: 1.5412,
    AUD: 1.6444,
    CNY: 7.2049,
  }),
});

export function isValidFxSnapshot(payload) {
  if (!payload || typeof payload !== "object") return false;
  if (payload.base !== "EUR") return false;
  if (typeof payload.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(payload.date)) {
    return false;
  }
  if (!payload.rates || typeof payload.rates !== "object") return false;

  const requiredCurrencies = ["EUR", "USD", "GBP", "JPY", "CAD", "AUD"];
  for (const code of requiredCurrencies) {
    const rate = payload.rates[code];
    if (typeof rate !== "number" || !Number.isFinite(rate) || rate <= 0) {
      return false;
    }
  }
  return true;
}

export function getFxRate(fromCurrency, toCurrency, fxSnapshot = OFFLINE_FALLBACK_FX) {
  const from = String(fromCurrency || "USD").toUpperCase();
  const to = String(toCurrency || "USD").toUpperCase();
  if (from === to) return 1;

  const rates = fxSnapshot?.rates ?? OFFLINE_FALLBACK_FX.rates;
  const fromRate = rates[from] ?? OFFLINE_FALLBACK_FX.rates[from];
  const toRate = rates[to] ?? OFFLINE_FALLBACK_FX.rates[to];

  if (!fromRate || !toRate) {
    throw new Error(`Unsupported currency conversion: ${from} -> ${to}`);
  }
  return toRate / fromRate;
}

export function convertCurrency(amount, fromCurrency, toCurrency, fxSnapshot = OFFLINE_FALLBACK_FX) {
  if (!Number.isFinite(amount)) return 0;
  return amount * getFxRate(fromCurrency, toCurrency, fxSnapshot);
}

export function roundMoney(amount, currency) {
  const decimals = CURRENCY_META[currency]?.decimals ?? 2;
  const factor = 10 ** decimals;
  return Math.round((amount + Number.EPSILON) * factor) / factor;
}

export function formatMoney(amount, currency) {
  const meta = CURRENCY_META[currency] ?? { symbol: `${currency} `, decimals: 2 };
  const safe = Number.isFinite(amount) ? amount : 0;
  const formatted = safe.toLocaleString("en-US", {
    minimumFractionDigits: meta.decimals,
    maximumFractionDigits: meta.decimals,
  });
  return `${meta.symbol}${formatted}`;
}

function getStorageArea() {
  if (typeof globalThis.browser !== "undefined" && globalThis.browser?.storage?.local) {
    return globalThis.browser.storage.local;
  }
  if (typeof globalThis.chrome !== "undefined" && globalThis.chrome?.storage?.local) {
    return globalThis.chrome.storage.local;
  }
  return null;
}

async function readCachedFx() {
  const storage = getStorageArea();
  if (!storage) return null;

  try {
    const result = await new Promise((resolve, reject) => {
      let settled = false;
      const maybePromise = storage.get(FX_STORAGE_KEY, (items) => {
        if (settled) return;
        settled = true;
        const lastErr = globalThis.chrome?.runtime?.lastError;
        if (lastErr) reject(new Error(lastErr.message));
        else resolve(items);
      });
      if (maybePromise && typeof maybePromise.then === "function") {
        maybePromise.then(
          (items) => {
            if (!settled) {
              settled = true;
              resolve(items);
            }
          },
          (err) => {
            if (!settled) {
              settled = true;
              reject(err);
            }
          }
        );
      }
    });

    const cached = result?.[FX_STORAGE_KEY];
    if (
      cached &&
      typeof cached.fetchedAt === "number" &&
      isValidFxSnapshot(cached.snapshot)
    ) {
      return cached;
    }
  } catch {
    return null;
  }
  return null;
}

async function writeCachedFx(snapshot) {
  const storage = getStorageArea();
  if (!storage) return;

  const entry = { fetchedAt: Date.now(), snapshot };
  try {
    await new Promise((resolve, reject) => {
      let settled = false;
      const maybePromise = storage.set({ [FX_STORAGE_KEY]: entry }, () => {
        if (settled) return;
        settled = true;
        const lastErr = globalThis.chrome?.runtime?.lastError;
        if (lastErr) reject(new Error(lastErr.message));
        else resolve();
      });
      if (maybePromise && typeof maybePromise.then === "function") {
        maybePromise.then(
          () => {
            if (!settled) {
              settled = true;
              resolve();
            }
          },
          (err) => {
            if (!settled) {
              settled = true;
              reject(err);
            }
          }
        );
      }
    });
  } catch {
    // Ignore quota or private-mode storage errors
  }
}

/**
 * Loads FX rates with cache-first strategy and graceful offline fallback.
 * Returns { snapshot, status: "live" | "cached" | "offline" }.
 */
export async function loadFxRates({ forceRefresh = false, timeoutMs = 5000 } = {}) {
  const cached = await readCachedFx();
  const isFresh =
    cached !== null && Date.now() - cached.fetchedAt < FX_CACHE_TTL_MS;

  if (!forceRefresh && isFresh) {
    return { snapshot: cached.snapshot, status: "cached" };
  }

  if (typeof globalThis.fetch === "function") {
    const controller =
      typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = controller
      ? setTimeout(() => controller.abort(), timeoutMs)
      : null;

    try {
      const response = await globalThis.fetch(FX_ENDPOINT, {
        method: "GET",
        headers: { Accept: "application/json" },
        cache: "no-cache",
        signal: controller?.signal,
      });

      if (response.ok) {
        const data = await response.json();
        if (isValidFxSnapshot(data)) {
          await writeCachedFx(data);
          return { snapshot: data, status: "live" };
        }
      }
    } catch {
      // Network offline, blocked, or timed out — fall through to cache/fallback
    } finally {
      if (timer !== null) clearTimeout(timer);
    }
  }

  if (cached !== null) {
    return { snapshot: cached.snapshot, status: "cached" };
  }

  return { snapshot: OFFLINE_FALLBACK_FX, status: "offline" };
}
