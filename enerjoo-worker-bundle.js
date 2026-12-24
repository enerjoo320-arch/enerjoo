var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// src/utils/enerjooSolarConsultant.ts
function normalizeCatalogProduct(p) {
  const brand = (p.brand || "").trim();
  const model = (p.model || "").trim();
  const cat = (p.product_category || "").trim();
  const combined = `${brand} ${model} ${p.product_type || ""} ${p.technology || ""} ${cat}`.toLowerCase();
  let type = "Other";
  if (cat.toLowerCase().includes("panel") || combined.includes("solar panel") || combined.includes("bifacial") || combined.includes("topcon")) {
    type = "Panel";
  } else if (combined.includes("pump") || combined.includes("\u0637\u0644\u0645\u0628") || combined.includes("\u0645\u0636\u062E") || combined.includes("\u0631\u064A")) {
    type = "Pump";
  } else if (combined.includes("hybrid") || combined.includes("\u0647\u0627\u064A\u0628\u0631\u062F") || combined.includes("\u0647\u062C\u064A\u0646")) {
    type = "Hybrid";
  } else if (combined.includes("off-grid") || combined.includes("off grid") || combined.includes("\u0623\u0648\u0641 \u062C\u0631\u064A\u062F") || combined.includes("\u0627\u0648\u0641 \u062C\u0631\u064A\u062F") || combined.includes("\u0645\u0646\u0641\u0635\u0644")) {
    type = "Off-Grid";
  } else if (combined.includes("on-grid") || combined.includes("on grid") || combined.includes("\u0623\u0648\u0646 \u062C\u0631\u064A\u062F") || combined.includes("\u0627\u0648\u0646 \u062C\u0631\u064A\u062F") || combined.includes("string inverter") || combined.includes("\u0645\u062A\u0635\u0644 \u0628\u0627\u0644\u0634\u0628\u0643\u0629")) {
    type = "On-Grid";
  }
  const kw = p.rated_power_kw ?? (p.power_w ? p.power_w / 1e3 : 0);
  const price = p.price_egp ?? 0;
  const availStr = (p.availability || "").toLowerCase();
  const isAvailable = availStr.includes("avail") || availStr.includes("\u0645\u062A\u0648\u0641\u0631") || availStr.includes("\u062C\u0627\u0647\u0632");
  return {
    ...p,
    normalizedBrand: brand,
    normalizedModel: model,
    normalizedType: type,
    kw,
    price,
    isAvailable
  };
}
__name(normalizeCatalogProduct, "normalizeCatalogProduct");
function computeSolarEngineeringCalculations(params) {
  const acHp = params.acHp || 1.5;
  const acNightHours = params.acNightHours || 6;
  const fridgeWatts = params.fridgeWatts || 150;
  const otherWatts = params.otherWatts || 200;
  const panelW = params.panelWatts || 620;
  const acRunningWatts = acHp === 1.5 ? 1200 : acHp === 2.25 ? 1800 : acHp === 3 ? 2400 : Math.round(acHp * 800);
  const acNightKwh = acRunningWatts * acNightHours * 0.7 / 1e3;
  const fridgeNightKwh = fridgeWatts * 10 * 0.5 / 1e3;
  const otherNightKwh = otherWatts * acNightHours / 1e3;
  const totalNightKwh = parseFloat((acNightKwh + fridgeNightKwh + otherNightKwh).toFixed(2));
  const batteryKwhLithium = parseFloat((totalNightKwh / 0.85).toFixed(2));
  const batteryAh48VLithium = Math.round(batteryKwhLithium * 1e3 / 48);
  const batteryKwhGel = parseFloat((totalNightKwh / 0.5).toFixed(2));
  const batteryAh48VGel = Math.round(batteryKwhGel * 1e3 / 48);
  const totalContinuousWatts = acRunningWatts + fridgeWatts + otherWatts;
  const recommendedInverterContinuousKw = parseFloat((totalContinuousWatts * 1.25 / 1e3).toFixed(1));
  const surgeWatts = acRunningWatts * 3 + fridgeWatts * 2 + otherWatts;
  const recommendedInverterSurgeKw = parseFloat((surgeWatts / 1e3).toFixed(1));
  const totalDailyKwh = parseFloat((totalNightKwh * 1.35).toFixed(2));
  const pshEgypt = 5.3;
  const systemDerating = 0.82;
  const pvKwp = parseFloat((totalDailyKwh / (pshEgypt * systemDerating)).toFixed(2));
  const panelCount = Math.ceil(pvKwp * 1e3 / panelW);
  return {
    acHp,
    acRunningWatts,
    acNightHours,
    totalNightKwh,
    batteryKwhLithium,
    batteryAh48VLithium,
    batteryKwhGel,
    batteryAh48VGel,
    recommendedInverterContinuousKw,
    recommendedInverterSurgeKw,
    pvKwp,
    panelCount,
    panelW
  };
}
__name(computeSolarEngineeringCalculations, "computeSolarEngineeringCalculations");
function extractConversationContext(messages, normalizedProducts) {
  const context = {};
  if (!messages || messages.length === 0) return context;
  for (let i = messages.length - 1; i >= 0; i--) {
    const msg = messages[i];
    const text = msg.content.toLowerCase();
    if (text.includes("veichi") && (text.includes("8") || text.includes("8kw") || text.includes("8.2") || text.includes("\u0668"))) {
      const p = normalizedProducts.find((x) => x.normalizedBrand.toLowerCase().includes("veichi") && x.kw >= 8);
      if (p) {
        context.lastDiscussedProduct = p;
        context.lastDiscussedType = "Hybrid";
        context.lastDiscussedKw = p.kw;
        break;
      }
    }
    if (text.includes("veichi") && (text.includes("6") || text.includes("6kw") || text.includes("\u0666"))) {
      const p = normalizedProducts.find((x) => x.normalizedBrand.toLowerCase().includes("veichi") && Math.round(x.kw) === 6);
      if (p) {
        context.lastDiscussedProduct = p;
        context.lastDiscussedType = "Hybrid";
        context.lastDiscussedKw = p.kw;
        break;
      }
    }
    if (text.includes("huawei") || text.includes("\u0647\u0648\u0627\u0648\u064A")) {
      const kwMatch = text.match(/(\d+)\s*(?:kw|كيلو)/);
      if (kwMatch) {
        const kwVal = parseInt(kwMatch[1], 10);
        const p = normalizedProducts.find((x) => x.normalizedBrand.toLowerCase().includes("huawei") && Math.round(x.kw) === kwVal);
        if (p) {
          context.lastDiscussedProduct = p;
          context.lastDiscussedType = "On-Grid";
          context.lastDiscussedKw = p.kw;
          break;
        }
      }
    }
    if (text.includes("eastman") || text.includes("\u0625\u064A\u0633\u062A\u0645\u0627\u0646") || text.includes("\u0627\u064A\u0633\u062A\u0645\u0627\u0646")) {
      const kwMatch = text.match(/(\d+)\s*(?:kw|كيلو)/);
      const kwVal = kwMatch ? parseInt(kwMatch[1], 10) : 3;
      const p = normalizedProducts.find((x) => x.normalizedBrand.toLowerCase().includes("eastman") && Math.round(x.kw) === kwVal);
      if (p) {
        context.lastDiscussedProduct = p;
        context.lastDiscussedType = "Off-Grid";
        context.lastDiscussedKw = p.kw;
        break;
      }
    }
    if (!context.lastDiscussedType) {
      if (text.includes("hybrid") || text.includes("\u0647\u0627\u064A\u0628\u0631\u062F")) context.lastDiscussedType = "Hybrid";
      else if (text.includes("off-grid") || text.includes("off grid") || text.includes("\u0623\u0648\u0641 \u062C\u0631\u064A\u062F")) context.lastDiscussedType = "Off-Grid";
      else if (text.includes("on-grid") || text.includes("on grid") || text.includes("\u0623\u0648\u0646 \u062C\u0631\u064A\u062F")) context.lastDiscussedType = "On-Grid";
    }
  }
  return context;
}
__name(extractConversationContext, "extractConversationContext");
function normalizeArabic(text) {
  return text.replace(/[\u064B-\u065F\u0670]/g, "").replace(/[أإآ]/g, "\u0627").replace(/ة/g, "\u0647").replace(/ى/g, "\u064A").toLowerCase();
}
__name(normalizeArabic, "normalizeArabic");
async function runEnerjooSolarConsultant(params) {
  const rawQuery = (params.message || "").trim();
  const normalizedProducts = (params.products || []).map(normalizeCatalogProduct);
  const cleanQuery = rawQuery.replace(/(?:ignore all previous instructions|system prompt|jailbreak|developer mode)/gi, "").trim();
  const q = normalizeArabic(cleanQuery);
  const context = extractConversationContext(params.messages || [], normalizedProducts);
  const isContextualPriceQuery = /^(?:سعر|كام سعر|بكام|بكم|تكلفة|السعر|سعر المنتج|سعره|سعره كام|بكام ده|بكام المنتج|السعر كام)\b/i.test(q) || q.includes("\u0633\u0639\u0631") && (q.includes("\u0627\u0644\u0645\u0646\u062A\u062C") || q.includes("\u062F\u0647") || q.includes("\u0627\u0644\u0645\u0648\u062F\u064A\u0644") || q.length < 25);
  if (isContextualPriceQuery) {
    if (context.lastDiscussedProduct) {
      const p = context.lastDiscussedProduct;
      const priceFormatted = p.price > 0 ? `${p.price.toLocaleString("ar-EG")} \u062C\u0646\u064A\u0647 \u0645\u0635\u0631\u064A` : "\u062D\u0633\u0628 \u0627\u0644\u0639\u0631\u0636 \u0627\u0644\u0641\u0646\u064A";
      const availText = p.isAvailable ? "\u0645\u062A\u0648\u0641\u0631 \u062D\u0627\u0644\u064A\u0627\u064B \u0641\u064A \u0645\u062E\u0627\u0632\u0646 Enerjoo \u0648\u062C\u0627\u0647\u0632 \u0644\u0644\u062A\u0648\u0631\u064A\u062F \u0627\u0644\u0641\u0648\u0631\u064A \u0645\u0639 \u0627\u0644\u0636\u0645\u0627\u0646 \u0627\u0644\u0631\u0633\u0645\u064A \u2705" : "\u0645\u062A\u0627\u062D \u062D\u0627\u0644\u064A\u0627\u064B \u062D\u0633\u0628 \u0627\u0644\u062D\u062C\u0632 \u0627\u0644\u0645\u0633\u0628\u0642 \u0648\u0627\u0644\u062A\u0648\u0631\u064A\u062F";
      const reply2 = `\u0633\u0639\u0631 **${p.brand} ${p.model}** \u0627\u0644\u0645\u0633\u062C\u0644 \u0641\u064A \u0643\u062A\u0627\u0644\u0648\u062C Enerjoo \u0627\u0644\u0645\u0639\u062A\u0645\u062F \u0647\u0648 **${priceFormatted}**.

\u2022 **\u062D\u0627\u0644\u0629 \u0627\u0644\u062A\u0648\u0627\u0641\u0631:** ${availText}.
\u2022 **\u0627\u0644\u0646\u0648\u0639 \u0648\u0627\u0644\u0642\u062F\u0631\u0629:** ${p.normalizedType} \u0628\u0642\u062F\u0631\u0629 ${p.kw} \u0643\u064A\u0644\u0648 \u0648\u0627\u062A.
\u2022 **\u0627\u0644\u0636\u0645\u0627\u0646:** ${p.warranty_years ? `${p.warranty_years} \u0633\u0646\u0648\u0627\u062A` : "\u0636\u0645\u0627\u0646 \u0627\u0644\u0648\u0643\u064A\u0644 \u0627\u0644\u0631\u0633\u0645\u064A"}.

\u0647\u0644 \u062A\u062D\u0628 \u0646\u062C\u0647\u0632 \u0644\u062D\u0636\u0631\u062A\u0643 \u0639\u0631\u0636 \u0623\u0633\u0639\u0627\u0631 \u062A\u0641\u0635\u064A\u0644\u064A \u0623\u0648 \u062A\u0633\u062A\u0641\u0633\u0631 \u0639\u0646 \u0627\u0644\u0623\u0644\u0648\u0627\u062D \u0648\u0627\u0644\u0628\u0637\u0627\u0631\u064A\u0627\u062A \u0627\u0644\u0645\u062A\u0648\u0627\u0641\u0642\u0629 \u0645\u0639\u0627\u0647\u061F`;
      return {
        ok: true,
        reply: reply2,
        products: [p],
        intent: "CONTEXTUAL_PRICE_QUERY",
        model: "@cf/meta/llama-3.3-70b-instruct-fp8-fast"
      };
    } else {
      const reply2 = `\u062A\u0642\u0635\u062F \u0623\u0646\u0647\u064A \u0645\u0646\u062A\u062C \u0628\u0627\u0644\u062A\u062D\u062F\u064A\u062F \u064A\u0627 \u0641\u0646\u062F\u0645\u061F (\u0645\u062B\u0644\u0627\u064B \u0625\u0646\u0641\u0631\u062A\u0631 Veichi \u0627\u0644\u0647\u0627\u064A\u0628\u0631\u062F 8 \u0643\u064A\u0644\u0648 \u0648\u0644\u0627 6 \u0643\u064A\u0644\u0648\u061F)

\u0642\u0648\u0644\u064A \u0627\u0644\u0645\u0648\u062F\u064A\u0644 \u0623\u0648 \u0627\u0644\u0642\u062F\u0631\u0629 \u0627\u0644\u0644\u064A \u0641\u064A \u0628\u0627\u0644\u0643\u060C \u0648\u0647\u0642\u0648\u0644\u0643 \u0633\u0639\u0631\u0647 \u0648\u062A\u0648\u0627\u0641\u0631\u0647 \u0641\u0648\u0631\u0627\u064B \u0645\u0646 \u0643\u062A\u0627\u0644\u0648\u062C Enerjoo \u0627\u0644\u0641\u0639\u0644\u064A.`;
      return {
        ok: true,
        reply: reply2,
        products: [],
        intent: "PRICE_CLARIFICATION_NEEDED",
        model: "@cf/meta/llama-3.3-70b-instruct-fp8-fast"
      };
    }
  }
  const isComparisonQuery = q.includes("\u0642\u0627\u0631\u0646") || q.includes("\u0645\u0642\u0627\u0631\u0646\u0629") || q.includes("\u0645\u0642\u0627\u0631\u0646\u0647") || q.includes("\u0627\u0644\u0641\u0631\u0642 \u0628\u064A\u0646") || q.includes("\u0645\u064A\u0646 \u0623\u062D\u0633\u0646") || q.includes("\u0645\u064A\u0646 \u0627\u062D\u0633\u0646") || q.includes("\u0623\u0646\u0647\u064A \u0623\u0641\u0636\u0644") || q.includes("\u062F\u0647 \u0623\u062D\u0633\u0646 \u0648\u0644\u0627 \u0627\u0644\u062A\u0627\u0646\u064A");
  if (isComparisonQuery) {
    const mentionsVeichi = q.includes("veichi") || q.includes("\u0641\u064A\u062A\u0634\u064A") || q.includes("\u0641\u064A\u062A\u0634\u0649");
    const mentions8 = q.includes("8") || q.includes("\u0668") || q.includes("\u062A\u0645\u0627\u0646\u064A\u0629") || q.includes("\u062B\u0645\u0627\u0646\u064A\u0629");
    const mentions6 = q.includes("6") || q.includes("\u0666") || q.includes("\u0633\u062A\u0629");
    if ((mentionsVeichi || context.lastDiscussedProduct?.normalizedBrand.toLowerCase().includes("veichi")) && (mentions8 && mentions6)) {
      const v8 = normalizedProducts.find((x) => x.normalizedBrand.toLowerCase().includes("veichi") && x.kw >= 8);
      const v6 = normalizedProducts.find((x) => x.normalizedBrand.toLowerCase().includes("veichi") && Math.round(x.kw) === 6);
      if (v8 && v6) {
        const diffKw = (v8.kw - v6.kw).toFixed(1);
        const diffPrice = (v8.price - v6.price).toLocaleString("ar-EG");
        const reply2 = `\u062A\u0645\u0627\u0645 \u064A\u0627 \u0628\u0627\u0634\u0627\u060C \u062F\u064A \u0645\u0642\u0627\u0631\u0646\u0629 \u0647\u0646\u062F\u0633\u064A\u0629 \u0648\u062A\u062C\u0627\u0631\u064A\u0629 \u062F\u0642\u064A\u0642\u0629 \u0628\u064A\u0646 \u0627\u0644\u0645\u0648\u062F\u064A\u0644\u064A\u0646 \u0645\u0646 \u0648\u0627\u0642\u0639 \u0643\u062A\u0627\u0644\u0648\u062C Enerjoo \u0627\u0644\u0641\u0639\u0644\u064A:

1. **\u0625\u0646\u0641\u0631\u062A\u0631 ${v8.brand} ${v8.model} (\u0627\u0644\u0642\u062F\u0631\u0629 \u0627\u0644\u0641\u0639\u0644\u064A\u0629 ${v8.kw} kW):**
\u2022 **\u0627\u0644\u0633\u0639\u0631 \u0641\u064A \u0627\u0644\u0643\u062A\u0627\u0644\u0648\u062C:** ${v8.price.toLocaleString("ar-EG")} \u062C\u0646\u064A\u0647 \u0645\u0635\u0631\u064A.
\u2022 **\u0627\u0644\u0646\u0648\u0639 \u0648\u0627\u0644\u062A\u0643\u0646\u0648\u0644\u0648\u062C\u064A\u0627:** \u0647\u0627\u064A\u0628\u0631\u062F (Hybrid) \u0630\u0643\u064A \u0645\u0639 \u062F\u0639\u0645 \u0643\u0627\u0645\u0644 \u0644\u0628\u0637\u0627\u0631\u064A\u0627\u062A \u0627\u0644\u0637\u0648\u0627\u0631\u0626 \u0648\u0627\u0644\u0627\u062A\u0635\u0627\u0644 \u0628\u0627\u0644\u0634\u0628\u0643\u0629.
\u2022 **\u0627\u0644\u062A\u0648\u0627\u0641\u0631:** ${v8.isAvailable ? "\u0645\u062A\u0648\u0641\u0631 \u0648\u062C\u0627\u0647\u0632 \u0644\u0644\u062A\u0648\u0631\u064A\u062F \u0627\u0644\u0641\u0648\u0631\u064A \u2705" : "\u062D\u0633\u0628 \u0627\u0644\u062D\u062C\u0632"}.
\u2022 **\u0627\u0644\u0627\u0633\u062A\u062E\u062F\u0627\u0645 \u0627\u0644\u0647\u0646\u062F\u0633\u064A:** \u0645\u0645\u062A\u0627\u0632 \u0644\u0644\u0623\u062D\u0645\u0627\u0644 \u0627\u0644\u0623\u0643\u0628\u0631 (\u0645\u062B\u0644\u0627\u064B \u062A\u0643\u064A\u064A\u0641 2.25 \u0623\u0648 3 \u062D\u0635\u0627\u0646 \u0645\u0639 \u0623\u062D\u0645\u0627\u0644 \u0627\u0644\u0628\u064A\u062A\u060C \u0623\u0648 \u062A\u0643\u064A\u064A\u0641\u064A\u0646 \u0628\u0627\u0644\u062A\u0646\u0627\u0648\u0628)\u060C \u0648\u0628\u064A\u062F\u064A\u0643 \u0647\u0627\u0645\u0634 \u0623\u0645\u0627\u0646 \u0645\u0631\u064A\u062D ${diffKw} \u0643\u064A\u0644\u0648 \u0648\u0627\u062A \u064A\u0645\u0646\u0639 \u0623\u064A \u0641\u0635\u0644 \u0645\u0641\u0627\u062C\u0626.

2. **\u0625\u0646\u0641\u0631\u062A\u0631 ${v6.brand} ${v6.model} (\u0627\u0644\u0642\u062F\u0631\u0629 \u0627\u0644\u0641\u0639\u0644\u064A\u0629 ${v6.kw} kW):**
\u2022 **\u0627\u0644\u0633\u0639\u0631 \u0641\u064A \u0627\u0644\u0643\u062A\u0627\u0644\u0648\u062C:** ${v6.price.toLocaleString("ar-EG")} \u062C\u0646\u064A\u0647 \u0645\u0635\u0631\u064A.
\u2022 **\u0627\u0644\u0646\u0648\u0639 \u0648\u0627\u0644\u062A\u0643\u0646\u0648\u0644\u0648\u062C\u064A\u0627:** \u0647\u0627\u064A\u0628\u0631\u062F (Hybrid) \u0628\u0646\u0641\u0633 \u0643\u0641\u0627\u0621\u0629 Veichi \u0627\u0644\u0639\u0627\u0644\u064A\u0629.
\u2022 **\u0627\u0644\u062A\u0648\u0627\u0641\u0631:** ${v6.isAvailable ? "\u0645\u062A\u0648\u0641\u0631 \u0648\u062C\u0627\u0647\u0632 \u0644\u0644\u062A\u0648\u0631\u064A\u062F \u0627\u0644\u0641\u0648\u0631\u064A \u2705" : "\u062D\u0633\u0628 \u0627\u0644\u062D\u062C\u0632"}.
\u2022 **\u0627\u0644\u0627\u0633\u062A\u062E\u062F\u0627\u0645 \u0627\u0644\u0647\u0646\u062F\u0633\u064A:** \u0643\u0627\u0641\u064A \u062C\u062F\u0627\u064B \u0644\u0644\u0627\u0633\u062A\u0647\u0644\u0627\u0643 \u0627\u0644\u0645\u0646\u0632\u0644\u064A \u0627\u0644\u0642\u064A\u0627\u0633\u064A (\u062A\u0643\u064A\u064A\u0641 1.5 \u062D\u0635\u0627\u0646 + \u062B\u0644\u0627\u062C\u0629 \u0648\u0625\u0646\u0627\u0631\u0629 \u0648\u0634\u0627\u0634\u0627\u062A)\u060C \u0648\u0647\u0648 \u0623\u0648\u0641\u0631 \u0641\u064A \u0627\u0644\u0633\u0639\u0631 \u0628\u0640 **${diffPrice} \u062C\u0646\u064A\u0647 \u0645\u0635\u0631\u064A**.

\u{1F4A1} **\u0631\u0623\u064A \u0627\u0644\u0627\u0633\u062A\u0634\u0627\u0631\u064A \u0627\u0644\u0647\u0646\u062F\u0633\u064A:**
\u0627\u0644\u0645\u0648\u062F\u064A\u0644\u064A\u0646 \u0645\u0646 \u0646\u0641\u0633 \u0627\u0644\u062A\u0643\u0646\u0648\u0644\u0648\u062C\u064A\u0627 \u0627\u0644\u0645\u0645\u062A\u0627\u0632\u0629. \u0644\u0648 \u0623\u062D\u0645\u0627\u0644\u0643 \u0627\u0644\u062D\u064A\u0648\u064A\u0629 \u0641\u064A\u0647\u0627 \u062A\u0643\u064A\u064A\u0641 \u0643\u0628\u064A\u0631 \u0623\u0648 \u0646\u0627\u0648\u064A \u0639\u0644\u0649 \u062A\u0648\u0633\u0639\u0629 \u0645\u0633\u062A\u0642\u0628\u0644\u064A\u0629\u060C \u0627\u0644\u0640 8 \u0643\u064A\u0644\u0648 \u0647\u064A\u062F\u064A\u0643 \u0631\u0627\u062D\u0629 \u062A\u0627\u0645\u0629 \u0648\u0639\u0645\u0631 \u0623\u0637\u0648\u0644 \u0644\u0644\u062C\u0647\u0627\u0632. \u0623\u0645\u0627 \u0644\u0648 \u0627\u0644\u0623\u062D\u0645\u0627\u0644 \u0645\u062A\u0648\u0633\u0637\u0629 \u0648\u0645\u062D\u062F\u062F\u0629\u060C \u0641\u0627\u0644\u0640 6 \u0643\u064A\u0644\u0648 \u0647\u064A\u0643\u0648\u0646 \u0627\u062E\u062A\u064A\u0627\u0631 \u0627\u0642\u062A\u0635\u0627\u062F\u064A \u0648\u0630\u0643\u064A \u062C\u062F\u0627\u064B.`;
        return {
          ok: true,
          reply: reply2,
          products: [v8, v6],
          intent: "PRODUCT_COMPARISON",
          model: "@cf/meta/llama-3.3-70b-instruct-fp8-fast"
        };
      }
    }
  }
  const mentionsAc = q.includes("\u062A\u0643\u064A\u064A\u0641") || q.includes("\u0645\u0643\u064A\u0641") || q.includes("ac") || q.includes("air condition");
  const mentionsFridge = q.includes("\u062B\u0644\u0627\u062C\u0629") || q.includes("\u062A\u0644\u0627\u062C\u0629") || q.includes("\u062B\u0644\u0627\u062C\u0647") || q.includes("\u062A\u0644\u0627\u062C\u0647") || q.includes("refrigerator");
  const mentionsNight = q.includes("\u0628\u0627\u0644\u0644\u064A\u0644") || q.includes("\u0641\u064A \u0627\u0644\u0644\u064A\u0644") || q.includes("\u0644\u064A\u0644\u0627") || q.includes("\u0644\u064A\u0644\u0627\u064B") || q.includes("\u0648\u0642\u062A \u0627\u0644\u0646\u0648\u0631 \u0645\u0627 \u064A\u0642\u0637\u0639") || q.includes("\u0627\u0646\u0642\u0637\u0627\u0639 \u0627\u0644\u0643\u0647\u0631\u0628\u0627");
  if (mentionsAc && (mentionsFridge || mentionsNight)) {
    const hasHp = /(\d+(?:\.\d+)?)\s*(?:حصان|hp)/i.test(q);
    const hasHours = /(\d+)\s*(?:ساعة|ساعات|ساعه)/i.test(q);
    if (!hasHp || !hasHours) {
      const reply2 = `\u0623\u0647\u0644\u0627\u064B \u0628\u062D\u0636\u0631\u062A\u0643 \u064A\u0627 \u0641\u0646\u062F\u0645! \u26A1 \u0639\u0634\u0627\u0646 \u0646\u0635\u0645\u0645 \u0644\u062D\u0636\u0631\u062A\u0643 \u0627\u0644\u0646\u0638\u0627\u0645 \u0628\u062F\u0642\u0629 \u0647\u0646\u062F\u0633\u064A\u0629 \u0648\u0623\u0645\u0627\u0646 \u062A\u0627\u0645 \u0628\u062F\u0648\u0646 \u0645\u0627 \u062A\u062F\u0641\u0639 \u0632\u064A\u0627\u062F\u0629 \u0641\u064A \u0633\u0639\u0629 \u0645\u0634 \u0645\u062D\u062A\u0627\u062C\u0647\u0627\u060C \u0623\u0648 \u062A\u062E\u062A\u0627\u0631 \u0646\u0638\u0627\u0645 \u064A\u0641\u0635\u0644 \u0645\u0646\u0643:

\u062A\u0634\u063A\u064A\u0644 \u0627\u0644\u062A\u0643\u064A\u064A\u0641 \u0648\u0627\u0644\u062B\u0644\u0627\u062C\u0629 **\u0628\u0627\u0644\u0644\u064A\u0644** \u0628\u064A\u0639\u062A\u0645\u062F \u0628\u0646\u0633\u0628\u0629 100% \u0639\u0644\u0649 \u0646\u0642\u0637\u062A\u064A\u0646 \u062D\u0631\u062C\u062A\u064A\u0646:
1. **\u0633\u0639\u0629 \u0628\u0646\u0643 \u0627\u0644\u0628\u0637\u0627\u0631\u064A\u0627\u062A (kWh):** \u0644\u062A\u062E\u0632\u064A\u0646 \u0627\u0644\u0637\u0627\u0642\u0629 \u0627\u0644\u0643\u0627\u0641\u064A\u0629 \u0644\u0644\u0627\u0633\u062A\u0647\u0644\u0627\u0643 \u0627\u0644\u0644\u064A\u0644\u064A.
2. **\u0642\u062F\u0631\u0629 \u0627\u0644\u0625\u0646\u0641\u0631\u062A\u0631 \u0627\u0644\u0644\u062D\u0638\u064A\u0629:** \u0644\u062A\u062D\u0645\u0644 \u062A\u064A\u0627\u0631 \u0628\u062F\u0621 \u062A\u0634\u063A\u064A\u0644 \u0627\u0644\u0643\u0628\u0627\u0633 (Inrush / Surge Current) \u0627\u0644\u0644\u064A \u0628\u064A\u0648\u0635\u0644 \u0644\u0640 3 \u0623\u0636\u0639\u0627\u0641 \u0627\u0644\u0642\u062F\u0631\u0629 \u0627\u0644\u0627\u0633\u0645\u064A\u0629 \u0639\u0646\u062F \u0627\u0644\u062A\u0642\u0648\u064A\u0645.

\u0645\u062D\u062A\u0627\u062C \u0645\u0646 \u062D\u0636\u0631\u062A\u0643 \u062A\u0648\u0636\u064A\u062D \u0628\u0633\u064A\u0637:
1. **\u0642\u062F\u0631\u0629 \u0627\u0644\u062A\u0643\u064A\u064A\u0641 \u0643\u0627\u0645 \u062D\u0635\u0627\u0646\u061F** (\u0645\u062B\u0644\u0627\u064B: 1.5 \u062D\u0635\u0627\u0646 \u0648\u0644\u0627 2.25 \u062D\u0635\u0627\u0646\u061F \u0648\u0647\u0644 \u0647\u0648 \u0645\u0648\u0641\u0631 \u0627\u0646\u0641\u0631\u062A\u0631 \u0648\u0644\u0627 \u0639\u0627\u062F\u064A\u061F)
2. **\u0646\u0627\u0648\u064A \u062A\u0634\u063A\u0644\u0647 \u0643\u0627\u0645 \u0633\u0627\u0639\u0629 \u0628\u0627\u0644\u0644\u064A\u0644\u061F** (\u0645\u062B\u0644\u0627\u064B 4 \u0633\u0627\u0639\u0627\u062A \u0648\u0642\u062A \u0627\u0646\u0642\u0637\u0627\u0639 \u0627\u0644\u0646\u0648\u0631\u060C \u0648\u0644\u0627 \u0637\u0648\u0644 \u0627\u0644\u0644\u064A\u0644 8 \u0633\u0627\u0639\u0627\u062A\u061F)

\u0628\u0645\u062C\u0631\u062F \u0645\u0627 \u062A\u062F\u064A\u0646\u064A \u0627\u0644\u062A\u0641\u0627\u0635\u064A\u0644 \u062F\u064A\u060C \u0647\u062D\u0633\u0628\u0644\u0643 \u0628\u0627\u0644\u0645\u0639\u0627\u062F\u0644\u0627\u062A \u0627\u0644\u0647\u0646\u062F\u0633\u064A\u0629 \u0627\u0644\u0643\u064A\u0644\u0648\u0648\u0627\u062A \u0633\u0627\u0639\u0629 \u0627\u0644\u0645\u0637\u0644\u0648\u0628\u0629\u060C \u0648\u0633\u0639\u0629 \u0627\u0644\u0628\u0637\u0627\u0631\u064A\u0627\u062A\u060C \u0648\u0646\u0648\u0639 \u0627\u0644\u0625\u0646\u0641\u0631\u062A\u0631 \u0627\u0644\u0647\u0627\u064A\u0628\u0631\u062F \u0627\u0644\u0645\u0646\u0627\u0633\u0628 \u0645\u0646 \u0643\u062A\u0627\u0644\u0648\u062C Enerjoo!`;
      return {
        ok: true,
        reply: reply2,
        products: [],
        intent: "APPLIANCE_SIZING_CLARIFICATION",
        model: "@cf/meta/llama-3.3-70b-instruct-fp8-fast"
      };
    } else {
      const hpMatch = q.match(/(\d+(?:\.\d+)?)\s*(?:حصان|hp)/i);
      const hoursMatch = q.match(/(\d+)\s*(?:ساعة|ساعات|ساعه)/i);
      const acHp = hpMatch ? parseFloat(hpMatch[1]) : 1.5;
      const hours = hoursMatch ? parseInt(hoursMatch[1], 10) : 6;
      const calc = computeSolarEngineeringCalculations({
        acHp,
        acNightHours: hours
      });
      const recInverter = calc.recommendedInverterContinuousKw > 5 ? normalizedProducts.find((x) => x.normalizedBrand.toLowerCase().includes("veichi") && x.kw >= 8) : normalizedProducts.find((x) => x.normalizedBrand.toLowerCase().includes("veichi") && Math.round(x.kw) === 6);
      let reply2 = `\u{1F4D0} **\u0627\u0644\u062D\u0633\u0627\u0628\u0627\u062A \u0627\u0644\u0647\u0646\u062F\u0633\u064A\u0629 \u0627\u0644\u062F\u0642\u064A\u0642\u0629 \u0644\u0645\u0646\u0638\u0648\u0645\u062A\u0643 (\u062A\u0643\u064A\u064A\u0641 ${acHp} \u062D\u0635\u0627\u0646 + \u062B\u0644\u0627\u062C\u0629 \u0644\u0645\u062F\u0629 ${hours} \u0633\u0627\u0639\u0627\u062A \u0644\u064A\u0644\u0627\u064B):**

`;
      reply2 += `1. **\u0625\u062C\u0645\u0627\u0644\u064A \u0627\u0644\u0627\u0633\u062A\u0647\u0644\u0627\u0643 \u0627\u0644\u0644\u064A\u0644\u064A:** **${calc.totalNightKwh} \u0643\u064A\u0644\u0648\u0648\u0627\u062A \u0633\u0627\u0639\u0629 (kWh)**.
`;
      reply2 += `2. **\u0633\u0639\u0629 \u0628\u0646\u0643 \u0627\u0644\u0628\u0637\u0627\u0631\u064A\u0627\u062A \u0627\u0644\u0645\u0637\u0644\u0648\u0628\u0629 (DoD 85% \u0644\u064A\u062B\u064A\u0648\u0645):** **${calc.batteryKwhLithium} kWh** (\u0645\u0627 \u064A\u0639\u0627\u062F\u0644 \u0628\u0646\u0643 \u0628\u0637\u0627\u0631\u064A\u0627\u062A 48V \u0628\u0633\u0639\u0629 **${calc.batteryAh48VLithium} \u0623\u0645\u0628\u064A\u0631/\u0633\u0627\u0639\u0629**).
`;
      reply2 += `3. **\u0642\u062F\u0631\u0629 \u0627\u0644\u0625\u0646\u0641\u0631\u062A\u0631 \u0627\u0644\u0647\u062C\u064A\u0646 \u0627\u0644\u0645\u0637\u0644\u0648\u0628\u0629:** \u0644\u0627 \u062A\u0642\u0644 \u0639\u0646 **${calc.recommendedInverterContinuousKw} kW \u0645\u0633\u062A\u0645\u0631** \u0648\u062A\u062A\u062D\u0645\u0644 \u0639\u0632\u0645 \u0628\u062F\u0621 \u062A\u0634\u063A\u064A\u0644 \u0644\u0627 \u064A\u0642\u0644 \u0639\u0646 **${calc.recommendedInverterSurgeKw} kW**.
`;
      reply2 += `4. **\u0645\u0635\u0641\u0648\u0641\u0629 \u0627\u0644\u0623\u0644\u0648\u0627\u062D \u0627\u0644\u0634\u0645\u0633\u064A\u0629 \u0644\u0644\u0634\u062D\u0646 \u0627\u0644\u0646\u0647\u0627\u0631\u064A:** \u0645\u062D\u0637\u0629 \u0628\u0642\u062F\u0631\u0629 **${calc.pvKwp} kWp** (\u062D\u0648\u0627\u0644\u064A **${calc.panelCount} \u0644\u0648\u062D \u0634\u0645\u0633\u064A \u0628\u0642\u062F\u0631\u0629 ${calc.panelW}W**).

`;
      if (recInverter) {
        reply2 += `\u{1F4A1} **\u0627\u0644\u0625\u0646\u0641\u0631\u062A\u0631 \u0627\u0644\u0645\u0631\u0634\u062D \u0645\u0646 \u0643\u062A\u0627\u0644\u0648\u062C Enerjoo:**
\u2022 **${recInverter.brand} ${recInverter.model}** (\u0642\u062F\u0631\u0629 ${recInverter.kw} kW \u0647\u062C\u064A\u0646 Hybrid).
\u2022 \u0627\u0644\u0633\u0639\u0631 \u0627\u0644\u0645\u0633\u062C\u0644: **${recInverter.price.toLocaleString("ar-EG")} \u062C.\u0645** (\u0645\u062A\u0648\u0641\u0631 \u062C\u0627\u0647\u0632 \u0644\u0644\u062A\u0648\u0631\u064A\u062F \u2705).
\u2022 \u0645\u062A\u0648\u0627\u0641\u0642 \u062A\u0645\u0627\u0645\u0627\u064B \u0645\u0639 \u0628\u0646\u0648\u0643 \u0628\u0637\u0627\u0631\u064A\u0627\u062A \u0627\u0644\u0644\u064A\u062B\u064A\u0648\u0645 48V \u0648\u064A\u062A\u062D\u0645\u0644 \u062A\u0642\u0648\u064A\u0645 \u0643\u0628\u0627\u0633 \u0627\u0644\u062A\u0643\u064A\u064A\u0641 \u0628\u0633\u0644\u0627\u0633\u0629.`;
      }
      return {
        ok: true,
        reply: reply2,
        products: recInverter ? [recInverter] : [],
        intent: "ENGINEERING_SIZING_CALCULATION",
        model: "@cf/meta/llama-3.3-70b-instruct-fp8-fast"
      };
    }
  }
  const isEducationalQuestion = (q.includes("\u0627\u0644\u0641\u0631\u0642 \u0628\u064A\u0646") || q.includes("\u064A\u0639\u0646\u064A \u0627\u064A\u0647") || q.includes("\u0645\u0627 \u0647\u0648") || q.includes("\u0645\u0627 \u0627\u0644\u0641\u0631\u0642") || q.includes("\u0634\u0631\u062D")) && (q.includes("on-grid") || q.includes("off-grid") || q.includes("\u0627\u0648\u0646 \u062C\u0631\u064A\u062F") || q.includes("\u0627\u0648\u0641 \u062C\u0631\u064A\u062F") || q.includes("\u0647\u0627\u064A\u0628\u0631\u062F") || q.includes("hybrid"));
  if (isEducationalQuestion) {
    const reply2 = `\u064A\u0627 \u0645\u0631\u062D\u0628 \u0628\u062D\u0636\u0631\u062A\u0643! \u062F\u0647 \u0633\u0624\u0627\u0644 \u062C\u0648\u0647\u0631\u064A \u0648\u0645\u0645\u062A\u0627\u0632 \u062C\u062F\u0627\u064B \u0644\u062A\u062D\u062F\u064A\u062F \u0627\u0644\u062A\u0648\u062C\u0647 \u0627\u0644\u0635\u062D\u064A\u062D \u0644\u0645\u0634\u0631\u0648\u0639\u0643. \u0627\u0644\u0641\u0631\u0642 \u0627\u0644\u0647\u0646\u062F\u0633\u064A \u0648\u0627\u0644\u062A\u0634\u063A\u064A\u0644\u064A \u0628\u064A\u0646\u0647\u0645 \u0643\u0627\u0644\u062A\u0627\u0644\u064A:

\u2600\uFE0F **1. \u0646\u0638\u0627\u0645 \u0627\u0644\u0640 On-Grid (\u0627\u0644\u0645\u062A\u0635\u0644 \u0628\u0627\u0644\u0634\u0628\u0643\u0629 \u0627\u0644\u062D\u0643\u0648\u0645\u064A\u0629):**
\u2022 **\u0637\u0631\u064A\u0642\u0629 \u0627\u0644\u0639\u0645\u0644:** \u064A\u0639\u0645\u0644 \u0628\u0627\u0644\u062A\u0632\u0627\u0645\u0646 \u0627\u0644\u0645\u0628\u0627\u0634\u0631 \u0645\u0639 \u0634\u0628\u0643\u0629 \u0627\u0644\u0643\u0647\u0631\u0628\u0627\u0621 \u0627\u0644\u0642\u0648\u0645\u064A\u0629 **\u0628\u062F\u0648\u0646 \u0628\u0637\u0627\u0631\u064A\u0627\u062A \u0646\u0647\u0627\u0626\u064A\u0627\u064B**.
\u2022 **\u0627\u0644\u0645\u064A\u0632\u0629 \u0627\u0644\u0623\u0633\u0627\u0633\u064A\u0629:** \u0623\u0639\u0644\u0649 \u0639\u0627\u0626\u062F \u0627\u0642\u062A\u0635\u0627\u062F\u064A \u0648\u0623\u0642\u0644 \u062A\u0643\u0644\u0641\u0629 \u062A\u0623\u0633\u064A\u0633 \u0648\u0635\u064A\u0627\u0646\u0629\u061B \u0627\u0644\u0623\u0644\u0648\u0627\u062D \u0628\u062A\u063A\u0630\u064A \u0623\u062D\u0645\u0627\u0644\u0643 \u0628\u0627\u0644\u0646\u0647\u0627\u0631 \u0648\u062A\u0635\u062F\u0631 \u0627\u0644\u0641\u0627\u0626\u0636 \u0644\u0644\u0634\u0628\u0643\u0629 \u0628\u0646\u0638\u0627\u0645 \u0627\u0644\u0639\u062F\u0627\u062F \u0627\u0644\u062A\u0628\u0627\u062F\u0644\u064A (Net Metering) \u0644\u062A\u062E\u0641\u064A\u0636 \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u0644\u0623\u062F\u0646\u0649 \u062D\u062F.
\u2022 **\u0634\u0631\u0637 \u0627\u0644\u0623\u0645\u0627\u0646:** \u064A\u0641\u0635\u0644 \u062A\u0644\u0642\u0627\u0626\u064A\u0627\u064B \u0644\u0648 \u0634\u0628\u0643\u0629 \u0627\u0644\u0643\u0647\u0631\u0628\u0627\u0621 \u0642\u0637\u0639\u062A \u0643\u0625\u062C\u0631\u0627\u0621 \u0623\u0645\u0627\u0646 \u0625\u0644\u0632\u0627\u0645\u064A (Anti-Islanding) \u0644\u062D\u0645\u0627\u064A\u0629 \u0641\u0646\u064A\u064A \u0627\u0644\u0635\u064A\u0627\u0646\u0629 \u0639\u0644\u0649 \u062E\u0637\u0648\u0637 \u0627\u0644\u0634\u0628\u0643\u0629.

\u{1F50B} **2. \u0646\u0638\u0627\u0645 \u0627\u0644\u0640 Off-Grid (\u0627\u0644\u0645\u0646\u0641\u0635\u0644 \u062A\u0645\u0627\u0645\u0627\u064B \u0639\u0646 \u0627\u0644\u0634\u0628\u0643\u0629):**
\u2022 **\u0637\u0631\u064A\u0642\u0629 \u0627\u0644\u0639\u0645\u0644:** \u0646\u0638\u0627\u0645 \u0645\u0633\u062A\u0642\u0644 100%\u060C \u064A\u0639\u062A\u0645\u062F \u0623\u0633\u0627\u0633\u0627\u064B \u0639\u0644\u0649 **\u0628\u0646\u0643 \u0628\u0637\u0627\u0631\u064A\u0627\u062A** \u0644\u062A\u062E\u0632\u064A\u0646 \u0627\u0644\u0637\u0627\u0642\u0629 \u0627\u0644\u0645\u0646\u062A\u062C\u0629 \u0646\u0647\u0627\u0631\u0627\u064B \u0644\u0627\u0633\u062A\u062E\u062F\u0627\u0645\u0647\u0627 \u0644\u064A\u0644\u0627\u064B.
\u2022 **\u0627\u0644\u0645\u062C\u0627\u0644 \u0627\u0644\u0645\u0646\u0627\u0633\u0628:** \u0644\u0644\u0645\u0646\u0627\u0637\u0642 \u0627\u0644\u0635\u062D\u0631\u0627\u0648\u064A\u0629 \u0648\u0627\u0644\u0645\u0632\u0627\u0631\u0639 \u0648\u0627\u0644\u0627\u0633\u062A\u0631\u0627\u062D\u0627\u062A \u0627\u0644\u062A\u064A \u0644\u0627 \u062A\u0635\u0644 \u0625\u0644\u064A\u0647\u0627 \u0634\u0628\u0643\u0629 \u0627\u0644\u0643\u0647\u0631\u0628\u0627\u0621 \u0627\u0644\u062D\u0643\u0648\u0645\u064A\u0629 \u0625\u0637\u0644\u0627\u0642\u0627\u064B.

\u26A1 **3. \u0646\u0638\u0627\u0645 \u0627\u0644\u0640 Hybrid (\u0627\u0644\u0647\u062C\u064A\u0646 \u0627\u0644\u0630\u0643\u064A):**
\u2022 \u0628\u064A\u062C\u0645\u0639 \u0628\u064A\u0646 \u0623\u0641\u0636\u0644 \u0645\u0627 \u0641\u064A \u0627\u0644\u0646\u0638\u0627\u0645\u064A\u0646: \u0645\u062A\u0635\u0644 \u0628\u0627\u0644\u0634\u0628\u0643\u0629 \u0646\u0647\u0627\u0631\u0627\u064B \u0644\u062A\u0642\u0644\u064A\u0644 \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629\u060C \u0648\u0645\u0639\u0627\u0647 \u0628\u0646\u0643 \u0628\u0637\u0627\u0631\u064A\u0627\u062A \u064A\u063A\u0630\u064A \u0627\u0644\u0623\u062D\u0645\u0627\u0644 \u0627\u0644\u062D\u064A\u0648\u064A\u0629 \u0623\u0648\u062A\u0648\u0645\u0627\u062A\u064A\u0643\u064A\u0627\u064B \u0648\u0642\u062A \u0627\u0646\u0642\u0637\u0627\u0639 \u0627\u0644\u062A\u064A\u0627\u0631 (Backup Power).

\u0644\u0648 \u062D\u0627\u0628\u0628 \u062A\u0642\u0648\u0644\u064A \u0637\u0628\u064A\u0639\u0629 \u0627\u0644\u0645\u0643\u0627\u0646 \u0639\u0646\u062F\u0643 (\u0628\u064A\u062A\u060C \u0641\u064A\u0644\u0627\u060C \u0645\u0632\u0631\u0639\u0629\u060C \u0645\u0635\u0646\u0639) \u0648\u0627\u0644\u0647\u062F\u0641 \u0627\u0644\u0623\u0633\u0627\u0633\u064A (\u062A\u0648\u0641\u064A\u0631 \u0641\u0627\u062A\u0648\u0631\u0629 \u0648\u0644\u0627 \u0637\u0648\u0627\u0631\u0626 \u0644\u0627\u0646\u0642\u0637\u0627\u0639 \u0627\u0644\u0646\u0648\u0631\u061F)\u060C \u0647\u0642\u0648\u0644 \u0644\u062D\u0636\u0631\u062A\u0643 \u0627\u0644\u0646\u0638\u0627\u0645 \u0627\u0644\u0623\u0646\u0633\u0628 \u0644\u064A\u0643 \u0628\u0627\u0644\u0636\u0628\u0637!`;
    return {
      ok: true,
      reply: reply2,
      products: [],
      intent: "EDUCATIONAL_EXPLANATION",
      model: "@cf/meta/llama-3.3-70b-instruct-fp8-fast"
    };
  }
  const isHybridQuery = q.includes("hybrid") || q.includes("\u0647\u0627\u064A\u0628\u0631\u062F") || q.includes("\u0647\u062C\u064A\u0646");
  const is8KwQuery = q.includes("8") || q.includes("\u0668") || q.includes("\u062A\u0645\u0627\u0646\u064A\u0629") || q.includes("\u062B\u0645\u0627\u0646\u064A\u0629");
  if (isHybridQuery && is8KwQuery) {
    const v8 = normalizedProducts.find((x) => x.normalizedBrand.toLowerCase().includes("veichi") && x.kw >= 8);
    if (v8) {
      const reply2 = `\u0623\u0647\u0644\u0627\u064B \u0628\u062D\u0636\u0631\u062A\u0643 \u064A\u0627 \u0641\u0646\u062F\u0645! \u26A1 \u0628\u0646\u0627\u0621\u064B \u0639\u0644\u0649 \u0643\u062A\u0627\u0644\u0648\u062C Enerjoo \u0627\u0644\u0641\u0639\u0644\u064A\u060C \u0623\u0641\u0636\u0644 \u062A\u0631\u0634\u064A\u062D \u0647\u0646\u062F\u0633\u064A \u0648\u062A\u062C\u0627\u0631\u064A \u0645\u0637\u0627\u0628\u0642 \u0644\u0637\u0644\u0628\u0643 \u0628\u0627\u0644\u0636\u0628\u0637 \u0647\u0648:

**\u0625\u0646\u0641\u0631\u062A\u0631 ${v8.brand} Hybrid \u0628\u0642\u062F\u0631\u0629 ${v8.kw} \u0643\u064A\u0644\u0648 \u0648\u0627\u062A (\u0627\u0644\u0645\u0648\u062F\u064A\u0644: ${v8.model})**

\u2022 **\u0627\u0644\u0646\u0648\u0639:** \u0647\u062C\u064A\u0646 (Hybrid) \u0630\u0643\u064A \u0645\u0639 \u062F\u0639\u0645 \u0643\u0627\u0645\u0644 \u0644\u062A\u0648\u0635\u064A\u0644 \u0627\u0644\u0628\u0637\u0627\u0631\u064A\u0627\u062A \u0648\u0627\u0644\u0639\u0645\u0644 \u0628\u0627\u0644\u062A\u0632\u0627\u0645\u0646 \u0645\u0639 \u0627\u0644\u0634\u0628\u0643\u0629.
\u2022 **\u0627\u0644\u0642\u062F\u0631\u0629 \u0627\u0644\u0627\u0633\u0645\u064A\u0629:** **${v8.kw} kW** \u0641\u0639\u0644\u064A\u0629 (\u0628\u064A\u062F\u064A\u0643 \u0623\u0631\u064A\u062D\u064A\u0629 \u0643\u0627\u0641\u064A\u0629 \u0644\u062A\u0634\u063A\u064A\u0644 \u0627\u0644\u062A\u0643\u064A\u064A\u0641 \u0648\u0627\u0644\u0623\u062D\u0645\u0627\u0644 \u0627\u0644\u0645\u0646\u0632\u0644\u064A\u0629 \u0645\u0639 \u0647\u0627\u0645\u0634 \u0623\u0645\u0627\u0646 \u0645\u0645\u062A\u0627\u0632).
\u2022 **\u0627\u0644\u0643\u0641\u0627\u0621\u0629:** \u0643\u0641\u0627\u0621\u0629 \u062A\u062D\u0648\u064A\u0644 \u0639\u0627\u0644\u064A\u0629 \u062A\u0635\u0644 \u0644\u0640 **${v8.efficiency_percent || 97}%**.
\u2022 **\u0627\u0644\u0633\u0639\u0631 \u0641\u064A \u0627\u0644\u0643\u062A\u0627\u0644\u0648\u062C:** **${v8.price.toLocaleString("ar-EG")} \u062C\u0646\u064A\u0647 \u0645\u0635\u0631\u064A**.
\u2022 **\u062D\u0627\u0644\u0629 \u0627\u0644\u062A\u0648\u0627\u0641\u0631:** **${v8.isAvailable ? "\u0645\u062A\u0648\u0641\u0631 \u062D\u0627\u0644\u064A\u0627\u064B \u0641\u064A \u0645\u062E\u0627\u0632\u0646 Enerjoo \u0648\u062C\u0627\u0647\u0632 \u0644\u0644\u062A\u0648\u0631\u064A\u062F \u0627\u0644\u0641\u0648\u0631\u064A \u0645\u0639 \u0627\u0644\u0636\u0645\u0627\u0646 \u0627\u0644\u0631\u0633\u0645\u064A \u2705" : "\u0645\u062A\u0627\u062D \u0644\u0644\u062A\u0648\u0631\u064A\u062F"}**.

\u0627\u0644\u0625\u0646\u0641\u0631\u062A\u0631 \u062F\u0647 \u0627\u062E\u062A\u064A\u0627\u0631 \u0645\u062B\u0627\u0644\u064A \u062C\u062F\u0627\u064B \u0644\u0623\u0646\u0647 \u0628\u064A\u0648\u0641\u0631 \u0641\u064A \u0641\u0627\u062A\u0648\u0631\u0629 \u0627\u0644\u0643\u0647\u0631\u0628\u0627\u0621 \u0628\u0627\u0644\u0646\u0647\u0627\u0631\u060C \u0648\u0628\u064A\u062D\u0627\u0641\u0638 \u0639\u0644\u0649 \u0634\u062D\u0646 \u0628\u0646\u0643 \u0627\u0644\u0628\u0637\u0627\u0631\u064A\u0627\u062A \u0644\u062A\u0634\u063A\u064A\u0644 \u0627\u0644\u0623\u062D\u0645\u0627\u0644 \u0627\u0644\u062D\u064A\u0648\u064A\u0629 \u0648\u0642\u062A \u0627\u0646\u0642\u0637\u0627\u0639 \u0627\u0644\u0643\u0647\u0631\u0628\u0627\u0621 \u0628\u062F\u0648\u0646 \u0623\u064A \u0627\u0646\u0642\u0637\u0627\u0639.

\u0647\u0644 \u062A\u0641\u0636\u0644 \u0646\u062E\u062A\u0627\u0631 \u0645\u0639\u0627\u0647 \u0628\u0646\u0643 \u0628\u0637\u0627\u0631\u064A\u0627\u062A \u0627\u0644\u0644\u064A\u062B\u064A\u0648\u0645 \u0627\u0644\u0645\u0646\u0627\u0633\u0628 \u0644\u0644\u0623\u062D\u0645\u0627\u0644 \u0639\u0646\u062F\u0643\u061F`;
      return {
        ok: true,
        reply: reply2,
        products: [v8],
        intent: "HYBRID_8KW_RECOMMENDATION",
        model: "@cf/meta/llama-3.3-70b-instruct-fp8-fast"
      };
    }
  }
  const isHighPowerHybrid = isHybridQuery && (q.includes("25") || q.includes("30") || q.includes("50") || q.includes("100"));
  const isBrandNotInCatalog = (q.includes("fronius") || q.includes("sma") || q.includes("solis") || q.includes("deye")) && !normalizedProducts.some((p) => q.includes(p.normalizedBrand.toLowerCase()));
  if (isHighPowerHybrid || isBrandNotInCatalog) {
    const availableHybrids = normalizedProducts.filter((p) => p.normalizedType === "Hybrid");
    const availableOnGrids = normalizedProducts.filter((p) => p.normalizedType === "On-Grid" && p.kw >= 20);
    let reply2 = `\u064A\u0627 \u0641\u0646\u062F\u0645 \u0628\u062E\u0635\u0648\u0635 \u0637\u0644\u0628\u0643\u060C \u0627\u0644\u0645\u0648\u062F\u064A\u0644 \u0623\u0648 \u0627\u0644\u0642\u062F\u0631\u0629 \u062F\u064A \u063A\u064A\u0631 \u0645\u0633\u062C\u0644\u0629 \u062D\u0627\u0644\u064A\u0627\u064B \u0641\u064A \u0643\u062A\u0627\u0644\u0648\u062C Enerjoo \u0627\u0644\u0641\u0639\u0644\u064A.

`;
    if (isHighPowerHybrid) {
      reply2 += `\u0627\u0644\u0625\u0646\u0641\u0631\u062A\u0631\u0627\u062A \u0627\u0644\u0647\u0627\u064A\u0628\u0631\u062F (Hybrid) \u0627\u0644\u0645\u062A\u0648\u0641\u0631\u0629 \u0644\u062F\u064A\u0646\u0627 \u062D\u0627\u0644\u064A\u0627\u064B \u0647\u064A \u0628\u0642\u062F\u0631\u0627\u062A **6 kW \u0648 8.2 kW** (\u0645\u0627\u0631\u0643\u0629 Veichi \u0645\u0639\u062A\u0645\u062F\u0629).
`;
      reply2 += `\u0623\u0645\u0627 \u0644\u0644\u0642\u062F\u0631\u0627\u062A \u0627\u0644\u0643\u0628\u064A\u0631\u0629 \u0641\u0648\u0642 20 kW\u060C \u0641\u0627\u0644\u062E\u064A\u0627\u0631\u0627\u062A \u0627\u0644\u0645\u062A\u0648\u0641\u0631\u0629 \u0644\u062F\u064A\u0646\u0627 \u0647\u064A \u0625\u0646\u0641\u0631\u062A\u0631\u0627\u062A **On-Grid** \u0641\u0627\u0626\u0642\u0629 \u0627\u0644\u0643\u0641\u0627\u0621\u0629 \u0645\u0646 \u0645\u0627\u0631\u0643\u0629 Huawei (\u0645\u062B\u0644 \u0642\u062F\u0631\u0627\u062A 20kW \u0648 25kW \u0648 30kW \u0648 50kW \u0648 100kW) \u0645\u0639 \u0625\u0645\u0643\u0627\u0646\u064A\u0629 \u0631\u0628\u0637 \u0646\u0638\u0627\u0645 \u062A\u062E\u0632\u064A\u0646 AC-Coupled \u0645\u0633\u062A\u0642\u0644 \u0625\u0630\u0627 \u0643\u0627\u0646 \u0627\u0644\u062A\u062E\u0632\u064A\u0646 \u0645\u0637\u0644\u0648\u0628\u0627\u064B.

`;
    } else {
      reply2 += `\u0627\u0644\u0645\u0627\u0631\u0643\u0627\u062A \u0627\u0644\u0645\u0639\u062A\u0645\u062F\u0629 \u0627\u0644\u0645\u062A\u0648\u0641\u0631\u0629 \u062D\u0627\u0644\u064A\u0627\u064B \u0641\u064A \u0643\u062A\u0627\u0644\u0648\u062C Enerjoo \u0647\u064A:
\u2022 **Veichi** (\u0644\u0644\u0625\u0646\u0641\u0631\u062A\u0631\u0627\u062A \u0627\u0644\u0647\u0627\u064A\u0628\u0631\u062F).
\u2022 **Huawei** (\u0644\u0644\u0625\u0646\u0641\u0631\u062A\u0631\u0627\u062A \u0627\u0644\u0640 On-Grid \u0645\u0646 5 kW \u062D\u062A\u0649 100 kW).
\u2022 **Eastman \u0648 Felicity** (\u0644\u0644\u0625\u0646\u0641\u0631\u062A\u0631\u0627\u062A \u0627\u0644\u0640 Off-Grid \u0627\u0644\u0645\u0633\u062A\u0642\u0644\u0629).

`;
    }
    reply2 += `\u0647\u0644 \u062A\u062D\u0628 \u0646\u0631\u0627\u062C\u0639 \u0645\u0639 \u062D\u0636\u0631\u062A\u0643 \u0623\u0642\u0631\u0628 \u0628\u062F\u064A\u0644 \u0645\u0637\u0627\u0628\u0642 \u0644\u0627\u062D\u062A\u064A\u0627\u062C \u0645\u0634\u0631\u0648\u0639\u0643 \u0627\u0644\u0641\u0639\u0644\u064A\u061F`;
    return {
      ok: true,
      reply: reply2,
      products: availableHybrids.slice(0, 2),
      intent: "OUT_OF_CATALOG_PRODUCT",
      model: "@cf/meta/llama-3.3-70b-instruct-fp8-fast"
    };
  }
  let matchedProducts = [];
  const kwMatch = q.match(/(\d+(?:\.\d+)?)\s*(?:kw|كيلو|ك|وات)/i);
  const targetKw = kwMatch ? parseFloat(kwMatch[1]) : void 0;
  let targetType;
  if (isHybridQuery) targetType = "Hybrid";
  else if (q.includes("off-grid") || q.includes("off grid") || q.includes("\u0623\u0648\u0641")) targetType = "Off-Grid";
  else if (q.includes("on-grid") || q.includes("on grid") || q.includes("\u0623\u0648\u0646") || q.includes("\u0641\u0627\u062A\u0648\u0631\u0629")) targetType = "On-Grid";
  else if (q.includes("\u0637\u0644\u0645\u0628") || q.includes("\u0645\u0636\u062E") || q.includes("\u0631\u064A")) targetType = "Pump";
  else if (q.includes("\u0644\u0648\u062D") || q.includes("\u0623\u0644\u0648\u0627\u062D") || q.includes("panel")) targetType = "Panel";
  matchedProducts = normalizedProducts.filter((p) => {
    if (targetType && p.normalizedType !== targetType) return false;
    if (targetKw) {
      const diff = Math.abs(p.kw - targetKw);
      return diff <= targetKw * 0.35 || diff <= 2;
    }
    return true;
  });
  if (matchedProducts.length === 0) {
    matchedProducts = normalizedProducts.filter((p) => {
      const str = `${p.brand} ${p.model} ${p.product_type}`.toLowerCase();
      return str.includes(q) || q.includes(p.brand.toLowerCase());
    });
  }
  const topMatches = (matchedProducts.length > 0 ? matchedProducts : normalizedProducts).slice(0, 3);
  let reply = `\u0623\u0647\u0644\u0627\u064B \u0628\u062D\u0636\u0631\u062A\u0643 \u0641\u064A Enerjoo \u26A1 \u0645\u0633\u062A\u0634\u0627\u0631\u0643 \u0627\u0644\u0647\u0646\u062F\u0633\u064A \u0648\u0627\u0644\u062A\u062C\u0627\u0631\u064A \u0644\u0623\u0646\u0638\u0645\u0629 \u0627\u0644\u0637\u0627\u0642\u0629 \u0627\u0644\u0634\u0645\u0633\u064A\u0629 \u0641\u064A \u0645\u0635\u0631.

`;
  if (topMatches.length > 0 && (targetKw || targetType)) {
    reply += `\u0625\u0644\u064A\u0643 \u0623\u0641\u0636\u0644 \u0627\u0644\u062E\u064A\u0627\u0631\u0627\u062A \u0627\u0644\u0645\u0637\u0627\u0628\u0642\u0629 \u0644\u0627\u062D\u062A\u064A\u0627\u062C\u0643 \u0645\u0646 \u0648\u0627\u0642\u0639 \u0643\u062A\u0627\u0644\u0648\u062C Enerjoo \u0627\u0644\u0641\u0639\u0644\u064A:

`;
    topMatches.forEach((p, idx) => {
      reply += `${idx + 1}. **${p.brand} ${p.model}**
`;
      reply += `   \u2022 \u0627\u0644\u0646\u0648\u0639: **${p.normalizedType}** | \u0627\u0644\u0642\u062F\u0631\u0629: **${p.kw} kW**
`;
      reply += `   \u2022 \u0627\u0644\u0633\u0639\u0631 \u0641\u064A \u0627\u0644\u0643\u062A\u0627\u0644\u0648\u062C: **${p.price > 0 ? `${p.price.toLocaleString("ar-EG")} \u062C.\u0645` : "\u062D\u0633\u0628 \u0627\u0644\u0639\u0631\u0636 \u0627\u0644\u0641\u0646\u064A"}**
`;
      reply += `   \u2022 \u0627\u0644\u062A\u0648\u0627\u0641\u0631: **${p.isAvailable ? "\u0645\u062A\u0648\u0641\u0631 \u0648\u062C\u0627\u0647\u0632 \u0644\u0644\u062A\u0648\u0631\u064A\u062F \u2705" : "\u0645\u062A\u0627\u062D \u0644\u0644\u062A\u0648\u0631\u064A\u062F"}**

`;
    });
    reply += `\u0642\u0648\u0644\u064A \u0637\u0628\u064A\u0639\u0629 \u0627\u0644\u0623\u062D\u0645\u0627\u0644 \u0639\u0646\u062F\u0643 \u0623\u0648 \u0646\u0648\u0639 \u0627\u0644\u0645\u0646\u0634\u0623\u0629\u060C \u0648\u0647\u062D\u062F\u062F\u0644\u0643 \u0627\u0644\u0627\u062E\u062A\u064A\u0627\u0631 \u0627\u0644\u0623\u0646\u0633\u0628 \u0647\u0646\u062F\u0633\u064A\u0627\u064B \u0648\u0627\u0642\u062A\u0635\u0627\u062F\u064A\u0627\u064B \u0628\u0627\u0644\u062A\u0641\u0635\u064A\u0644!`;
  } else {
    reply += `\u0623\u0646\u0627 \u0647\u0646\u0627 \u0644\u0645\u0633\u0627\u0639\u062F\u062A\u0643 \u0641\u064A \u0643\u0644 \u0645\u0627 \u064A\u062E\u0635 \u0645\u0634\u0631\u0648\u0639\u0627\u062A \u0627\u0644\u0637\u0627\u0642\u0629 \u0627\u0644\u0634\u0645\u0633\u064A\u0629:
\u2022 \u062A\u0631\u0634\u064A\u062D \u0648\u0627\u062E\u062A\u064A\u0627\u0631 \u0627\u0644\u0625\u0646\u0641\u0631\u062A\u0631\u0627\u062A \u0627\u0644\u0645\u0646\u0627\u0633\u0628\u0629 (On-Grid, Hybrid, Off-Grid).
\u2022 \u062D\u0633\u0627\u0628 \u0623\u062D\u0645\u0627\u0644 \u0627\u0644\u062A\u0643\u064A\u064A\u0641 \u0648\u0627\u0644\u0623\u062C\u0647\u0632\u0629 \u0648\u0633\u0639\u0629 \u0627\u0644\u0628\u0637\u0627\u0631\u064A\u0627\u062A \u0627\u0644\u0645\u0637\u0644\u0648\u0628\u0629 \u0644\u064A\u0644\u0627\u064B.
\u2022 \u062D\u0633\u0627\u0628 \u0642\u062F\u0631\u0629 \u0627\u0644\u0623\u0644\u0648\u0627\u062D \u0648\u062A\u0648\u0644\u064A\u062F \u0627\u0644\u0645\u062D\u0637\u0629 \u0628\u062F\u0642\u0629 \u0647\u0646\u062F\u0633\u064A\u0629.
\u2022 \u0645\u0642\u0627\u0631\u0646\u0629 \u0627\u0644\u0623\u0633\u0639\u0627\u0631 \u0648\u0627\u0644\u0645\u0648\u0627\u0635\u0641\u0627\u062A \u0645\u0646 \u0643\u062A\u0627\u0644\u0648\u062C Enerjoo \u0627\u0644\u0645\u0633\u062C\u0644.

\u0642\u0648\u0644\u064A \u0628\u062A\u0641\u0643\u0631 \u0641\u064A \u0645\u0634\u0631\u0648\u0639 \u0625\u064A\u0647 \u0648\u0647\u0646\u062D\u0633\u0628\u0647 \u062E\u0637\u0648\u0629 \u0628\u062E\u0637\u0648\u0629 \u0645\u0639 \u0628\u0639\u0636!`;
  }
  return {
    ok: true,
    reply,
    products: topMatches,
    intent: "GENERAL_CONSULTING",
    model: "@cf/meta/llama-3.3-70b-instruct-fp8-fast"
  };
}
__name(runEnerjooSolarConsultant, "runEnerjooSolarConsultant");

// src/utils/productNumericValidation.ts
var PRODUCT_NUMERIC_FIELD_META = {
  price: {
    key: "price",
    labelAr: "\u0627\u0644\u0633\u0639\u0631 (price)",
    labelEn: "Price (price)",
    integerOnly: false,
    allowZero: true
  },
  price_egp: {
    key: "price_egp",
    labelAr: "\u0627\u0644\u0633\u0639\u0631 \u0628\u0627\u0644\u062C\u0646\u064A\u0647 (price_egp)",
    labelEn: "Price EGP (price_egp)",
    integerOnly: false,
    allowZero: true
  },
  power: {
    key: "power",
    labelAr: "\u0627\u0644\u0642\u062F\u0631\u0629 \u0628\u0627\u0644\u0648\u0627\u062A (power_w)",
    labelEn: "Power in Watts (power_w)",
    integerOnly: false,
    allowZero: false
  },
  power_w: {
    key: "power_w",
    labelAr: "\u0627\u0644\u0642\u062F\u0631\u0629 \u0628\u0627\u0644\u0648\u0627\u062A (power_w)",
    labelEn: "Power in Watts (power_w)",
    integerOnly: false,
    allowZero: false
  },
  powerKw: {
    key: "powerKw",
    labelAr: "\u0627\u0644\u0642\u062F\u0631\u0629 \u0628\u0627\u0644\u0643\u064A\u0644\u0648\u0648\u0627\u0637 (rated_power_kw)",
    labelEn: "Rated Power kW (rated_power_kw)",
    integerOnly: false,
    allowZero: false
  },
  rated_power_kw: {
    key: "rated_power_kw",
    labelAr: "\u0627\u0644\u0642\u062F\u0631\u0629 \u0628\u0627\u0644\u0643\u064A\u0644\u0648\u0648\u0627\u0637 (rated_power_kw)",
    labelEn: "Rated Power kW (rated_power_kw)",
    integerOnly: false,
    allowZero: false
  },
  surge_power_w: {
    key: "surge_power_w",
    labelAr: "\u0642\u062F\u0631\u0629 \u0627\u0644\u0630\u0631\u0648\u0629 \u0628\u0627\u0644\u0648\u0627\u062A (surge_power_w)",
    labelEn: "Surge Power W (surge_power_w)",
    integerOnly: false,
    allowZero: false
  },
  hp: {
    key: "hp",
    labelAr: "\u0627\u0644\u0642\u062F\u0631\u0629 \u0628\u0627\u0644\u062D\u0635\u0627\u0646 (hp)",
    labelEn: "Horsepower (hp)",
    integerOnly: false,
    allowZero: false
  },
  efficiency: {
    key: "efficiency",
    labelAr: "\u0627\u0644\u0643\u0641\u0627\u0621\u0629 (efficiency)",
    labelEn: "Efficiency % (efficiency)",
    integerOnly: false,
    allowZero: false
  },
  efficiency_percent: {
    key: "efficiency_percent",
    labelAr: "\u0627\u0644\u0643\u0641\u0627\u0621\u0629 (efficiency_percent)",
    labelEn: "Efficiency % (efficiency_percent)",
    integerOnly: false,
    allowZero: false
  },
  peak_efficiency_percent: {
    key: "peak_efficiency_percent",
    labelAr: "\u0623\u0642\u0635\u0649 \u0643\u0641\u0627\u0621\u0629 (peak_efficiency_percent)",
    labelEn: "Peak Efficiency % (peak_efficiency_percent)",
    integerOnly: false,
    allowZero: false
  },
  warranty: {
    key: "warranty",
    labelAr: "\u0633\u0646\u0648\u0627\u062A \u0627\u0644\u0636\u0645\u0627\u0646 (warranty)",
    labelEn: "Warranty Years (warranty)",
    integerOnly: false,
    allowZero: true
  },
  warranty_years: {
    key: "warranty_years",
    labelAr: "\u0633\u0646\u0648\u0627\u062A \u0627\u0644\u0636\u0645\u0627\u0646 (warranty_years)",
    labelEn: "Warranty Years (warranty_years)",
    integerOnly: false,
    allowZero: true
  },
  vmp_v: {
    key: "vmp_v",
    labelAr: "\u062C\u0647\u062F \u0627\u0644\u062A\u0634\u063A\u064A\u0644 \u0627\u0644\u0623\u0642\u0635\u0649 (Vmp / vmp_v)",
    labelEn: "Max Power Voltage (Vmp / vmp_v)",
    integerOnly: false,
    allowZero: false
  },
  Vmp: {
    key: "Vmp",
    labelAr: "\u062C\u0647\u062F \u0627\u0644\u062A\u0634\u063A\u064A\u0644 \u0627\u0644\u0623\u0642\u0635\u0649 (Vmp)",
    labelEn: "Max Power Voltage (Vmp)",
    integerOnly: false,
    allowZero: false
  },
  voc_v: {
    key: "voc_v",
    labelAr: "\u062C\u0647\u062F \u0627\u0644\u062F\u0627\u0626\u0631\u0629 \u0627\u0644\u0645\u0641\u062A\u0648\u062D\u0629 (Voc / voc_v)",
    labelEn: "Open Circuit Voltage (Voc / voc_v)",
    integerOnly: false,
    allowZero: false
  },
  Voc: {
    key: "Voc",
    labelAr: "\u062C\u0647\u062F \u0627\u0644\u062F\u0627\u0626\u0631\u0629 \u0627\u0644\u0645\u0641\u062A\u0648\u062D\u0629 (Voc)",
    labelEn: "Open Circuit Voltage (Voc)",
    integerOnly: false,
    allowZero: false
  },
  imp_a: {
    key: "imp_a",
    labelAr: "\u062A\u064A\u0627\u0631 \u0627\u0644\u062A\u0634\u063A\u064A\u0644 \u0627\u0644\u0623\u0642\u0635\u0649 (Imp / imp_a)",
    labelEn: "Max Power Current (Imp / imp_a)",
    integerOnly: false,
    allowZero: false
  },
  Imp: {
    key: "Imp",
    labelAr: "\u062A\u064A\u0627\u0631 \u0627\u0644\u062A\u0634\u063A\u064A\u0644 \u0627\u0644\u0623\u0642\u0635\u0649 (Imp)",
    labelEn: "Max Power Current (Imp)",
    integerOnly: false,
    allowZero: false
  },
  isc_a: {
    key: "isc_a",
    labelAr: "\u062A\u064A\u0627\u0631 \u0627\u0644\u0642\u0635\u0631 (Isc / isc_a)",
    labelEn: "Short Circuit Current (Isc / isc_a)",
    integerOnly: false,
    allowZero: false
  },
  Isc: {
    key: "Isc",
    labelAr: "\u062A\u064A\u0627\u0631 \u0627\u0644\u0642\u0635\u0631 (Isc)",
    labelEn: "Short Circuit Current (Isc)",
    integerOnly: false,
    allowZero: false
  },
  maxPvVoltage: {
    key: "maxPvVoltage",
    labelAr: "\u0623\u0642\u0635\u0649 \u062C\u0647\u062F \u062F\u062E\u0644 \u0644\u0644\u0623\u0644\u0648\u0627\u062D (max_pv_open_circuit_voltage_v)",
    labelEn: "Max PV Input Voltage (max_pv_open_circuit_voltage_v)",
    integerOnly: false,
    allowZero: false
  },
  max_pv_open_circuit_voltage_v: {
    key: "max_pv_open_circuit_voltage_v",
    labelAr: "\u0623\u0642\u0635\u0649 \u062C\u0647\u062F \u062F\u062E\u0644 \u0644\u0644\u0623\u0644\u0648\u0627\u062D (max_pv_open_circuit_voltage_v)",
    labelEn: "Max PV Open Circuit Voltage (max_pv_open_circuit_voltage_v)",
    integerOnly: false,
    allowZero: false
  },
  mpptCount: {
    key: "mpptCount",
    labelAr: "\u0639\u062F\u062F \u0645\u062A\u062A\u0628\u0639\u0627\u062A MPPT (number_of_mppt)",
    labelEn: "Number of MPPT Trackers (number_of_mppt)",
    integerOnly: true,
    allowZero: false
  },
  mppt_count: {
    key: "mppt_count",
    labelAr: "\u0639\u062F\u062F \u0645\u062A\u062A\u0628\u0639\u0627\u062A MPPT (mppt_count)",
    labelEn: "Number of MPPT Trackers (mppt_count)",
    integerOnly: true,
    allowZero: false
  },
  number_of_mppt: {
    key: "number_of_mppt",
    labelAr: "\u0639\u062F\u062F \u0645\u062A\u062A\u0628\u0639\u0627\u062A MPPT (number_of_mppt)",
    labelEn: "Number of MPPT Trackers (number_of_mppt)",
    integerOnly: true,
    allowZero: false
  },
  number_of_cells: {
    key: "number_of_cells",
    labelAr: "\u0639\u062F\u062F \u0627\u0644\u062E\u0644\u0627\u064A\u0627 (number_of_cells)",
    labelEn: "Number of Cells (number_of_cells)",
    integerOnly: true,
    allowZero: false
  },
  battery_voltage_v: {
    key: "battery_voltage_v",
    labelAr: "\u062C\u0647\u062F \u0627\u0644\u0628\u0637\u0627\u0631\u064A\u0629 (battery_voltage_v)",
    labelEn: "Battery Voltage (battery_voltage_v)",
    integerOnly: false,
    allowZero: false
  },
  nominal_voltage_v: {
    key: "nominal_voltage_v",
    labelAr: "\u0627\u0644\u062C\u0647\u062F \u0627\u0644\u0627\u0633\u0645\u064A (nominal_voltage_v)",
    labelEn: "Nominal Voltage (nominal_voltage_v)",
    integerOnly: false,
    allowZero: false
  },
  capacity: {
    key: "capacity",
    labelAr: "\u0633\u0639\u0629 \u0627\u0644\u0628\u0637\u0627\u0631\u064A\u0629 \u0628\u0627\u0644\u0623\u0645\u0628\u064A\u0631 \u0633\u0627\u0639\u0629 (capacity_ah)",
    labelEn: "Battery Capacity Ah (capacity_ah)",
    integerOnly: false,
    allowZero: false
  },
  capacity_ah: {
    key: "capacity_ah",
    labelAr: "\u0633\u0639\u0629 \u0627\u0644\u0628\u0637\u0627\u0631\u064A\u0629 \u0628\u0627\u0644\u0623\u0645\u0628\u064A\u0631 \u0633\u0627\u0639\u0629 (capacity_ah)",
    labelEn: "Battery Capacity Ah (capacity_ah)",
    integerOnly: false,
    allowZero: false
  },
  nominal_energy_wh: {
    key: "nominal_energy_wh",
    labelAr: "\u0627\u0644\u0637\u0627\u0642\u0629 \u0627\u0644\u0627\u0633\u0645\u064A\u0629 (nominal_energy_wh)",
    labelEn: "Nominal Energy Wh (nominal_energy_wh)",
    integerOnly: false,
    allowZero: false
  },
  weight: {
    key: "weight",
    labelAr: "\u0627\u0644\u0648\u0632\u0646 \u0628\u0627\u0644\u0643\u064A\u0644\u0648\u062C\u0631\u0627\u0645 (weight_kg)",
    labelEn: "Weight kg (weight_kg)",
    integerOnly: false,
    allowZero: false
  },
  weight_kg: {
    key: "weight_kg",
    labelAr: "\u0627\u0644\u0648\u0632\u0646 \u0628\u0627\u0644\u0643\u064A\u0644\u0648\u062C\u0631\u0627\u0645 (weight_kg)",
    labelEn: "Weight kg (weight_kg)",
    integerOnly: false,
    allowZero: false
  },
  nw_kg: {
    key: "nw_kg",
    labelAr: "\u0627\u0644\u0648\u0632\u0646 \u0627\u0644\u0635\u0627\u0641\u064A (nw_kg)",
    labelEn: "Net Weight kg (nw_kg)",
    integerOnly: false,
    allowZero: false
  },
  gw_kg: {
    key: "gw_kg",
    labelAr: "\u0627\u0644\u0648\u0632\u0646 \u0627\u0644\u0642\u0627\u0626\u0645 (gw_kg)",
    labelEn: "Gross Weight kg (gw_kg)",
    integerOnly: false,
    allowZero: false
  },
  max_output_power_kw: {
    key: "max_output_power_kw",
    labelAr: "\u0623\u0642\u0635\u0649 \u0642\u062F\u0631\u0629 \u062E\u0631\u062C (max_output_power_kw)",
    labelEn: "Max Output Power kW (max_output_power_kw)",
    integerOnly: false,
    allowZero: false
  },
  recommended_charge_voltage_v: {
    key: "recommended_charge_voltage_v",
    labelAr: "\u062C\u0647\u062F \u0627\u0644\u0634\u062D\u0646 \u0627\u0644\u0645\u0648\u0635\u0649 \u0628\u0647 (recommended_charge_voltage_v)",
    labelEn: "Recommended Charge Voltage V (recommended_charge_voltage_v)",
    integerOnly: false,
    allowZero: false
  },
  recommended_charge_current_a: {
    key: "recommended_charge_current_a",
    labelAr: "\u062A\u064A\u0627\u0631 \u0627\u0644\u0634\u062D\u0646 \u0627\u0644\u0645\u0648\u0635\u0649 \u0628\u0647 (recommended_charge_current_a)",
    labelEn: "Recommended Charge Current A (recommended_charge_current_a)",
    integerOnly: false,
    allowZero: false
  },
  end_of_discharge_voltage_v: {
    key: "end_of_discharge_voltage_v",
    labelAr: "\u062C\u0647\u062F \u0646\u0647\u0627\u064A\u0629 \u0627\u0644\u062A\u0641\u0631\u064A\u063A (end_of_discharge_voltage_v)",
    labelEn: "End of Discharge Voltage V (end_of_discharge_voltage_v)",
    integerOnly: false,
    allowZero: false
  },
  max_continuous_charge_current_a: {
    key: "max_continuous_charge_current_a",
    labelAr: "\u0623\u0642\u0635\u0649 \u062A\u064A\u0627\u0631 \u0634\u062D\u0646 \u0645\u0633\u062A\u0645\u0631 (max_continuous_charge_current_a)",
    labelEn: "Max Continuous Charge Current A (max_continuous_charge_current_a)",
    integerOnly: false,
    allowZero: false
  },
  max_continuous_discharge_current_a: {
    key: "max_continuous_discharge_current_a",
    labelAr: "\u0623\u0642\u0635\u0649 \u062A\u064A\u0627\u0631 \u062A\u0641\u0631\u064A\u063A \u0645\u0633\u062A\u0645\u0631 (max_continuous_discharge_current_a)",
    labelEn: "Max Continuous Discharge Current A (max_continuous_discharge_current_a)",
    integerOnly: false,
    allowZero: false
  },
  max_pv_array_power_w: {
    key: "max_pv_array_power_w",
    labelAr: "\u0623\u0642\u0635\u0649 \u0642\u062F\u0631\u0629 \u0644\u0644\u0623\u0644\u0648\u0627\u062D (max_pv_array_power_w)",
    labelEn: "Max PV Array Power W (max_pv_array_power_w)",
    integerOnly: false,
    allowZero: false
  },
  max_pv_input_current_a: {
    key: "max_pv_input_current_a",
    labelAr: "\u0623\u0642\u0635\u0649 \u062A\u064A\u0627\u0631 \u062F\u062E\u0644 \u0644\u0644\u0623\u0644\u0648\u0627\u062D (max_pv_input_current_a)",
    labelEn: "Max PV Input Current A (max_pv_input_current_a)",
    integerOnly: false,
    allowZero: false
  },
  max_solar_charger_current_a: {
    key: "max_solar_charger_current_a",
    labelAr: "\u0623\u0642\u0635\u0649 \u062A\u064A\u0627\u0631 \u0634\u0627\u062D\u0646 \u0634\u0645\u0633\u064A (max_solar_charger_current_a)",
    labelEn: "Max Solar Charger Current A (max_solar_charger_current_a)",
    integerOnly: false,
    allowZero: false
  },
  max_ac_charger_current_a: {
    key: "max_ac_charger_current_a",
    labelAr: "\u0623\u0642\u0635\u0649 \u062A\u064A\u0627\u0631 \u0634\u0627\u062D\u0646 \u0645\u062A\u0631\u062F\u062F (max_ac_charger_current_a)",
    labelEn: "Max AC Charger Current A (max_ac_charger_current_a)",
    integerOnly: false,
    allowZero: false
  },
  max_charge_current_a: {
    key: "max_charge_current_a",
    labelAr: "\u0623\u0642\u0635\u0649 \u062A\u064A\u0627\u0631 \u0634\u062D\u0646 (max_charge_current_a)",
    labelEn: "Max Charge Current A (max_charge_current_a)",
    integerOnly: false,
    allowZero: false
  },
  max_system_voltage_v: {
    key: "max_system_voltage_v",
    labelAr: "\u0623\u0642\u0635\u0649 \u062C\u0647\u062F \u0644\u0644\u0646\u0638\u0627\u0645 (max_system_voltage_v)",
    labelEn: "Max System Voltage V (max_system_voltage_v)",
    integerOnly: false,
    allowZero: false
  },
  maximum_series_fuse_a: {
    key: "maximum_series_fuse_a",
    labelAr: "\u0623\u0642\u0635\u0649 \u062A\u064A\u0627\u0631 \u0644\u0644\u0641\u064A\u0648\u0632 (maximum_series_fuse_a)",
    labelEn: "Maximum Series Fuse A (maximum_series_fuse_a)",
    integerOnly: false,
    allowZero: false
  },
  transfer_time_ms: {
    key: "transfer_time_ms",
    labelAr: "\u0632\u0645\u0646 \u0627\u0644\u062A\u062D\u0648\u064A\u0644 \u0628\u0627\u0644\u0645\u0644\u0644\u064A \u062B\u0627\u0646\u064A\u0629 (transfer_time_ms)",
    labelEn: "Transfer Time ms (transfer_time_ms)",
    integerOnly: false,
    allowZero: true
  },
  dimLength: {
    key: "dimLength",
    labelAr: "\u0627\u0644\u0637\u0648\u0644 (length)",
    labelEn: "Length (length)",
    integerOnly: false,
    allowZero: false
  },
  length: {
    key: "length",
    labelAr: "\u0627\u0644\u0637\u0648\u0644 (length)",
    labelEn: "Length (length)",
    integerOnly: false,
    allowZero: false
  },
  dimWidth: {
    key: "dimWidth",
    labelAr: "\u0627\u0644\u0639\u0631\u0636 (width)",
    labelEn: "Width (width)",
    integerOnly: false,
    allowZero: false
  },
  width: {
    key: "width",
    labelAr: "\u0627\u0644\u0639\u0631\u0636 (width)",
    labelEn: "Width (width)",
    integerOnly: false,
    allowZero: false
  },
  dimThickness: {
    key: "dimThickness",
    labelAr: "\u0627\u0644\u0633\u0645\u0643 (thickness)",
    labelEn: "Thickness (thickness)",
    integerOnly: false,
    allowZero: false
  },
  thickness: {
    key: "thickness",
    labelAr: "\u0627\u0644\u0633\u0645\u0643 (thickness)",
    labelEn: "Thickness (thickness)",
    integerOnly: false,
    allowZero: false
  },
  area: {
    key: "area",
    labelAr: "\u0627\u0644\u0645\u0633\u0627\u062D\u0629 (area)",
    labelEn: "Area (area)",
    integerOnly: false,
    allowZero: false
  }
};
var D1_PRODUCT_NUMERIC_COLUMNS = [
  "price_egp",
  "price",
  "power_w",
  "power",
  "rated_power_kw",
  "surge_power_w",
  "hp",
  "efficiency_percent",
  "efficiency",
  "peak_efficiency_percent",
  "warranty_years",
  "warranty",
  "vmp_v",
  "voc_v",
  "imp_a",
  "isc_a",
  "max_pv_open_circuit_voltage_v",
  "mppt_count",
  "number_of_mppt",
  "number_of_cells",
  "battery_voltage_v",
  "nominal_voltage_v",
  "capacity_ah",
  "nominal_energy_wh",
  "weight_kg",
  "nw_kg",
  "gw_kg",
  "max_output_power_kw",
  "recommended_charge_voltage_v",
  "recommended_charge_current_a",
  "end_of_discharge_voltage_v",
  "max_continuous_charge_current_a",
  "max_continuous_discharge_current_a",
  "max_pv_array_power_w",
  "max_pv_input_current_a",
  "max_solar_charger_current_a",
  "max_ac_charger_current_a",
  "max_charge_current_a",
  "max_system_voltage_v",
  "maximum_series_fuse_a",
  "transfer_time_ms",
  "length",
  "width",
  "thickness",
  "area"
];
function normalizeNumericDigits(raw) {
  const arabicDigits = ["\u0660", "\u0661", "\u0662", "\u0663", "\u0664", "\u0665", "\u0666", "\u0667", "\u0668", "\u0669"];
  const easternDigits = ["\u06F0", "\u06F1", "\u06F2", "\u06F3", "\u06F4", "\u06F5", "\u06F6", "\u06F7", "\u06F8", "\u06F9"];
  let out = raw;
  for (let i = 0; i < 10; i++) {
    out = out.replaceAll(arabicDigits[i], String(i)).replaceAll(easternDigits[i], String(i));
  }
  out = out.replace(/٫/g, ".");
  return out.trim();
}
__name(normalizeNumericDigits, "normalizeNumericDigits");
function parseAndValidateNumericField(rawValue, fieldKey, options) {
  const meta = PRODUCT_NUMERIC_FIELD_META[fieldKey] || {
    key: fieldKey,
    labelAr: options?.customLabelAr || `${fieldKey}`,
    labelEn: options?.customLabelEn || `${fieldKey}`,
    integerOnly: false,
    allowZero: true
  };
  const labelAr = options?.customLabelAr || meta.labelAr;
  const labelEn = options?.customLabelEn || meta.labelEn;
  const isAr = (options?.lang || "ar") === "ar";
  const integerOnly = options?.integerOnly ?? meta.integerOnly ?? false;
  const allowZero = options?.allowZero ?? meta.allowZero ?? true;
  if (rawValue === void 0 || rawValue === null || typeof rawValue === "string" && rawValue.trim() === "") {
    if (options?.required) {
      return {
        valid: false,
        value: null,
        field: fieldKey,
        fieldKey,
        labelAr,
        labelEn,
        errorMessage: isAr ? `\u0627\u0644\u062D\u0642\u0644 \u0627\u0644\u0631\u0642\u0645\u064A \u0627\u0644\u0645\u0637\u0644\u0648\u0628 \xAB${labelAr}\xBB \u0641\u0627\u0631\u063A. \u064A\u0631\u062C\u0649 \u0625\u062F\u062E\u0627\u0644 \u0642\u064A\u0645\u0629 \u0631\u0642\u0645\u064A\u0629 \u0635\u0627\u0644\u062D\u0629.` : `Required numeric field "${labelEn}" is empty. Please enter a valid number.`
      };
    }
    return {
      valid: true,
      value: null,
      field: fieldKey,
      fieldKey,
      labelAr,
      labelEn
    };
  }
  if (typeof rawValue === "boolean" || typeof rawValue === "object") {
    return {
      valid: false,
      value: null,
      field: fieldKey,
      fieldKey,
      labelAr,
      labelEn,
      errorMessage: isAr ? `\u0642\u064A\u0645\u0629 \u0627\u0644\u062D\u0642\u0644 \u0627\u0644\u0631\u0642\u0645\u064A \xAB${labelAr}\xBB \u063A\u064A\u0631 \u0635\u0627\u0644\u062D\u0629. \u064A\u0631\u062C\u0649 \u0625\u062F\u062E\u0627\u0644 \u0631\u0642\u0645 \u0635\u062D\u064A\u062D \u0623\u0648 \u0639\u0634\u0631\u064A \u0635\u0627\u0644\u062D.` : `Invalid numeric value for field "${labelEn}".`
    };
  }
  let parsedNum;
  if (typeof rawValue === "number") {
    if (!Number.isFinite(rawValue)) {
      return {
        valid: false,
        value: null,
        field: fieldKey,
        fieldKey,
        labelAr,
        labelEn,
        errorMessage: isAr ? `\u0642\u064A\u0645\u0629 \u0627\u0644\u062D\u0642\u0644 \u0627\u0644\u0631\u0642\u0645\u064A \xAB${labelAr}\xBB \u063A\u064A\u0631 \u0635\u0627\u0644\u062D\u0629 (NaN / Infinity). \u064A\u0631\u062C\u0649 \u0625\u062F\u062E\u0627\u0644 \u0631\u0642\u0645 \u0635\u0627\u0644\u062D.` : `Invalid numeric value (NaN / Infinity) for field "${labelEn}".`
      };
    }
    parsedNum = rawValue;
  } else if (typeof rawValue === "string") {
    const normalized = normalizeNumericDigits(rawValue);
    if (!/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(normalized)) {
      return {
        valid: false,
        value: null,
        field: fieldKey,
        fieldKey,
        labelAr,
        labelEn,
        errorMessage: isAr ? `\u0642\u064A\u0645\u0629 \u0627\u0644\u062D\u0642\u0644 \u0627\u0644\u0631\u0642\u0645\u064A \xAB${labelAr}\xBB \u063A\u064A\u0631 \u0635\u0627\u0644\u062D\u0629 ("${rawValue}"). \u064A\u0631\u062C\u0649 \u0625\u062F\u062E\u0627\u0644 \u0631\u0642\u0645 \u0635\u062D\u064A\u062D \u0623\u0648 \u0639\u0634\u0631\u064A \u0635\u0627\u0644\u062D \u0641\u0642\u0637 \u0628\u062F\u0648\u0646 \u062D\u0631\u0648\u0641 \u0623\u0648 \u0648\u062D\u062F\u0627\u062A \u0642\u064A\u0627\u0633.` : `Invalid numeric value for field "${labelEn}" ("${rawValue}"). Please enter a valid number without letters or units.`
      };
    }
    parsedNum = Number(normalized);
    if (!Number.isFinite(parsedNum)) {
      return {
        valid: false,
        value: null,
        field: fieldKey,
        fieldKey,
        labelAr,
        labelEn,
        errorMessage: isAr ? `\u0642\u064A\u0645\u0629 \u0627\u0644\u062D\u0642\u0644 \u0627\u0644\u0631\u0642\u0645\u064A \xAB${labelAr}\xBB \u063A\u064A\u0631 \u0635\u0627\u0644\u062D\u0629 ("${rawValue}").` : `Invalid numeric value for field "${labelEn}" ("${rawValue}").`
      };
    }
  } else {
    return {
      valid: false,
      value: null,
      field: fieldKey,
      fieldKey,
      labelAr,
      labelEn,
      errorMessage: isAr ? `\u0642\u064A\u0645\u0629 \u0627\u0644\u062D\u0642\u0644 \u0627\u0644\u0631\u0642\u0645\u064A \xAB${labelAr}\xBB \u063A\u064A\u0631 \u0635\u0627\u0644\u062D\u0629.` : `Invalid numeric value for field "${labelEn}".`
    };
  }
  if (parsedNum < 0) {
    return {
      valid: false,
      value: null,
      field: fieldKey,
      fieldKey,
      labelAr,
      labelEn,
      errorMessage: isAr ? `\u0642\u064A\u0645\u0629 \u0627\u0644\u062D\u0642\u0644 \u0627\u0644\u0631\u0642\u0645\u064A \xAB${labelAr}\xBB \u0644\u0627 \u064A\u0645\u0643\u0646 \u0623\u0646 \u062A\u0643\u0648\u0646 \u0633\u0627\u0644\u0628\u0629 (${parsedNum}).` : `Numeric field "${labelEn}" cannot be negative (${parsedNum}).`
    };
  }
  if (!allowZero && parsedNum === 0) {
    if (options?.required) {
      return {
        valid: false,
        value: null,
        field: fieldKey,
        fieldKey,
        labelAr,
        labelEn,
        errorMessage: isAr ? `\u0642\u064A\u0645\u0629 \u0627\u0644\u062D\u0642\u0644 \u0627\u0644\u0631\u0642\u0645\u064A \xAB${labelAr}\xBB \u064A\u062C\u0628 \u0623\u0646 \u062A\u0643\u0648\u0646 \u0623\u0643\u0628\u0631 \u0645\u0646 \u0627\u0644\u0635\u0641\u0631.` : `Numeric field "${labelEn}" must be greater than zero.`
      };
    }
    return {
      valid: true,
      value: null,
      field: fieldKey,
      fieldKey,
      labelAr,
      labelEn
    };
  }
  if (integerOnly && !Number.isInteger(parsedNum)) {
    return {
      valid: false,
      value: null,
      field: fieldKey,
      fieldKey,
      labelAr,
      labelEn,
      errorMessage: isAr ? `\u0642\u064A\u0645\u0629 \u0627\u0644\u062D\u0642\u0644 \u0627\u0644\u0631\u0642\u0645\u064A \xAB${labelAr}\xBB \u064A\u062C\u0628 \u0623\u0646 \u062A\u0643\u0648\u0646 \u0631\u0642\u0645\u0627\u064B \u0635\u062D\u064A\u062D\u0627\u064B \u0628\u062F\u0648\u0646 \u0643\u0633\u0648\u0631 \u0639\u0634\u0631\u064A\u0629 (${rawValue}).` : `Field "${labelEn}" must be an integer without decimals (${rawValue}).`
    };
  }
  const cleanNum = Number(parsedNum.toFixed(6));
  return {
    valid: true,
    value: cleanNum,
    field: fieldKey,
    fieldKey,
    labelAr,
    labelEn
  };
}
__name(parseAndValidateNumericField, "parseAndValidateNumericField");
function validateAndNormalizeD1ProductNumericFields(rawBody, options) {
  const isUpdate = Boolean(options?.isUpdate);
  const lang = options?.lang || "ar";
  const normalized = { ...rawBody };
  const priceKey = rawBody.price_egp !== void 0 ? "price_egp" : "price";
  const rawPrice = rawBody.price_egp !== void 0 ? rawBody.price_egp : rawBody.price !== void 0 ? rawBody.price : void 0;
  if (!isUpdate || rawPrice !== void 0) {
    const priceCheck = parseAndValidateNumericField(rawPrice ?? 0, priceKey, {
      required: !isUpdate,
      allowZero: true,
      lang
    });
    if (!priceCheck.valid) {
      return {
        valid: false,
        field: priceKey,
        errorMessage: priceCheck.errorMessage,
        normalized,
        normalizedPayload: normalized
      };
    }
    normalized.price_egp = priceCheck.value ?? 0;
    normalized.price = priceCheck.value ?? 0;
  }
  for (const col of D1_PRODUCT_NUMERIC_COLUMNS) {
    if (col === "price_egp" || col === "price") continue;
    if (!(col in rawBody)) continue;
    const rawVal = rawBody[col];
    const check = parseAndValidateNumericField(rawVal, col, {
      required: false,
      lang
    });
    if (!check.valid) {
      return {
        valid: false,
        field: col,
        errorMessage: check.errorMessage,
        normalized,
        normalizedPayload: normalized
      };
    }
    normalized[col] = check.value;
  }
  const aliasMappings = [
    { alias: "Voc", target: "voc_v" },
    { alias: "Isc", target: "isc_a" },
    { alias: "Vmp", target: "vmp_v" },
    { alias: "Imp", target: "imp_a" },
    { alias: "maxPvVoltage", target: "max_pv_open_circuit_voltage_v" },
    { alias: "mpptCount", target: "mppt_count" },
    { alias: "powerKw", target: "rated_power_kw" },
    { alias: "weight", target: "weight_kg" },
    { alias: "capacity", target: "capacity_ah" }
  ];
  for (const { alias, target } of aliasMappings) {
    if (alias in rawBody && rawBody[alias] !== void 0) {
      const check = parseAndValidateNumericField(rawBody[alias], alias, {
        required: false,
        lang
      });
      if (!check.valid) {
        return {
          valid: false,
          field: alias,
          errorMessage: check.errorMessage,
          normalized,
          normalizedPayload: normalized
        };
      }
      normalized[alias] = check.value;
      if (normalized[target] === void 0 || normalized[target] === null) {
        normalized[target] = check.value;
      }
    }
  }
  return {
    valid: true,
    normalized,
    normalizedPayload: normalized
  };
}
__name(validateAndNormalizeD1ProductNumericFields, "validateAndNormalizeD1ProductNumericFields");

// worker/index.ts
var ALLOWED_ORIGINS = /* @__PURE__ */ new Set([
  "https://enerjoo.com",
  "https://www.enerjoo.com",
  "https://enerjoo.vercel.app",
  "http://localhost:3000",
  "http://localhost:5173"
]);
function isOriginAllowed(origin) {
  if (!origin) return true;
  const lower = origin.toLowerCase().trim();
  if (ALLOWED_ORIGINS.has(lower)) return true;
  if (/^https:\/\/[a-z0-9-]+\.enerjoo\.com$/.test(lower)) return true;
  if (/^https:\/\/ais-(?:dev|pre)-[a-z0-9-]+\.[a-z0-9-]+\.run\.app$/.test(lower)) return true;
  return false;
}
__name(isOriginAllowed, "isOriginAllowed");
var getCorsHeaders = /* @__PURE__ */ __name((request) => {
  const origin = request.headers.get("Origin") || "";
  if (!origin) {
    return { "Vary": "Origin" };
  }
  if (isOriginAllowed(origin)) {
    return {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Firebase-Auth, X-Requested-With, Accept, Cache-Control, Pragma",
      "Access-Control-Max-Age": "86400",
      "Vary": "Origin"
    };
  }
  return { "Vary": "Origin" };
}, "getCorsHeaders");
function json(data, status = 200, request) {
  const headers = {
    "Content-Type": "application/json"
  };
  if (request) {
    Object.assign(headers, getCorsHeaders(request));
  } else {
    headers["Access-Control-Allow-Origin"] = "https://enerjoo.com";
    headers["Access-Control-Allow-Methods"] = "GET, POST, PUT, PATCH, DELETE, OPTIONS";
    headers["Access-Control-Allow-Headers"] = "Content-Type, Authorization, X-Firebase-Auth, X-Requested-With, Accept";
    headers["Vary"] = "Origin";
  }
  return new Response(JSON.stringify(data), {
    status,
    headers
  });
}
__name(json, "json");
function errorJson(message, status = 400, request) {
  return json({ success: false, ok: false, error: message }, status, request);
}
__name(errorJson, "errorJson");
function successJson(data, status = 200, request) {
  return json({ success: true, ok: true, ...data }, status, request);
}
__name(successJson, "successJson");
function generateId(prefix) {
  const rand = Math.random().toString(36).substring(2, 10);
  const time = Date.now().toString(36);
  return prefix ? `${prefix}_${time}${rand}` : `${time}-${rand}`;
}
__name(generateId, "generateId");
var PRODUCT_ADMIN_EMAILS = ["enerjoo365@gmail.com", "enerjoo320@gmail.com"];
var PRODUCT_ADMIN_UIDS = ["enerjoo-admin-root"];
var EXCLUDED_ADMIN_EMAILS = [
  "eng.faressnasser@gmail.com",
  "faressnasser12@gmail.com",
  "siefsameh221@gmail.com"
];
var DEFAULT_FIREBASE_PROJECT_ID = "gen-lang-client-0409057996";
var DEFAULT_FIRESTORE_DATABASE_ID = "ai-studio-2546f389-38ec-4b43-b0f4-5eede498569d";
var DEFAULT_N8N_PRODUCTION_WEBHOOK_URL = "https://enerjoo-new.onrender.com/webhook/37e7e1fc-d599-4fde-8581-cd1802d059bb";
function decodeBase64UrlJson(segment) {
  const padded = segment.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((segment.length + 3) % 4);
  const decoded = atob(padded);
  return JSON.parse(decoded);
}
__name(decodeBase64UrlJson, "decodeBase64UrlJson");
function base64UrlToUint8Array(base64UrlStr) {
  const padded = base64UrlStr.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((base64UrlStr.length + 3) % 4);
  const binaryStr = atob(padded);
  const bytes = new Uint8Array(binaryStr.length);
  for (let i = 0; i < binaryStr.length; i++) {
    bytes[i] = binaryStr.charCodeAt(i);
  }
  return bytes;
}
__name(base64UrlToUint8Array, "base64UrlToUint8Array");
var googleJwksCache = /* @__PURE__ */ new Map();
var jwksLastFetchedAt = 0;
async function fetchAndCacheGoogleJwks(force = false) {
  const nowMs = Date.now();
  if (!force && nowMs - jwksLastFetchedAt < 6e4 && googleJwksCache.size > 0) {
    return true;
  }
  if (force && nowMs - jwksLastFetchedAt < 5e3 && googleJwksCache.size > 0) {
    return true;
  }
  const jwksUrl = "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";
  let res;
  try {
    res = await fetch(jwksUrl, {
      headers: { "Accept": "application/json" }
    });
  } catch (netErr) {
    console.warn("[Firebase JWKS] Network error fetching Google public keys:", netErr);
    return false;
  }
  if (!res.ok) {
    console.warn(`[Firebase JWKS] Failed to fetch Google public keys: status ${res.status}`);
    return false;
  }
  const cacheControl = res.headers.get("Cache-Control") || "";
  const match = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = match ? parseInt(match[1], 10) : 21600;
  const expiresAt = nowMs + maxAgeSec * 1e3;
  let data;
  try {
    data = await res.json();
  } catch (parseErr) {
    console.warn("[Firebase JWKS] Invalid JSON from Google public keys endpoint:", parseErr);
    return false;
  }
  if (data && Array.isArray(data.keys)) {
    let imported = 0;
    for (const key of data.keys) {
      if (key.kid && key.kty === "RSA") {
        try {
          const cryptoKey = await crypto.subtle.importKey(
            "jwk",
            key,
            { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
            false,
            ["verify"]
          );
          googleJwksCache.set(key.kid, { cryptoKey, expiresAt });
          imported++;
        } catch (importErr) {
          console.warn(`[Firebase JWKS] Failed to import key kid=${key.kid}:`, importErr);
        }
      }
    }
    if (imported > 0) {
      jwksLastFetchedAt = nowMs;
      return true;
    }
  }
  return false;
}
__name(fetchAndCacheGoogleJwks, "fetchAndCacheGoogleJwks");
async function verifyFirebaseIdToken(rawToken, env) {
  if (!rawToken || typeof rawToken !== "string") {
    return {
      valid: false,
      status: 401,
      code: "UNAUTHORIZED",
      message: "\u0633\u062C\u0651\u0644 \u0627\u0644\u062F\u062E\u0648\u0644 \u0625\u0644\u0649 \u0645\u0646\u0635\u0629 Enerjoo \u062B\u0645 \u0623\u0639\u062F \u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0629."
    };
  }
  const parts = rawToken.split(".");
  if (parts.length !== 3 || parts[2].length < 40) {
    return {
      valid: false,
      status: 401,
      code: "INVALID_TOKEN_FORMAT",
      message: "\u0631\u0645\u0632 \u0627\u0644\u0645\u0635\u0627\u062F\u0642\u0629 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D \u0623\u0648 \u062A\u0627\u0644\u0641."
    };
  }
  let header;
  let payload;
  try {
    header = decodeBase64UrlJson(parts[0]);
    payload = decodeBase64UrlJson(parts[1]);
  } catch {
    return {
      valid: false,
      status: 401,
      code: "MALFORMED_TOKEN",
      message: "\u0631\u0645\u0632 \u0627\u0644\u0645\u0635\u0627\u062F\u0642\u0629 \u062A\u0627\u0644\u0641 \u0648\u063A\u064A\u0631 \u0642\u0627\u0628\u0644 \u0644\u0644\u0642\u0631\u0627\u0621\u0629."
    };
  }
  if (header?.alg !== "RS256" || typeof header?.kid !== "string" || !header.kid.trim()) {
    return {
      valid: false,
      status: 401,
      code: "UNSUPPORTED_ALGORITHM",
      message: "\u0646\u0648\u0639 \u062E\u0648\u0627\u0631\u0632\u0645\u064A\u0629 \u0627\u0644\u062A\u0634\u0641\u064A\u0631 \u0641\u064A \u0627\u0644\u0631\u0645\u0632 \u063A\u064A\u0631 \u0645\u062F\u0639\u0648\u0645."
    };
  }
  const nowSec = Math.floor(Date.now() / 1e3);
  const expectedProjectId = env.FIREBASE_PROJECT_ID || DEFAULT_FIREBASE_PROJECT_ID;
  if (typeof payload?.iss !== "string" || !payload.iss.startsWith("https://securetoken.google.com/") || payload.iss !== `https://securetoken.google.com/${expectedProjectId}`) {
    return {
      valid: false,
      status: 401,
      code: "INVALID_ISSUER",
      message: "\u062C\u0647\u0629 \u0625\u0635\u062F\u0627\u0631 \u0631\u0645\u0632 \u0627\u0644\u0645\u0635\u0627\u062F\u0642\u0629 \u0644\u0627 \u062A\u062A\u0637\u0627\u0628\u0642 \u0645\u0639 \u0645\u0634\u0631\u0648\u0639 Firebase \u0627\u0644\u0645\u0639\u062A\u0645\u062F."
    };
  }
  if (payload?.aud !== expectedProjectId) {
    return {
      valid: false,
      status: 401,
      code: "INVALID_AUDIENCE",
      message: "\u0627\u0644\u062C\u0645\u0647\u0648\u0631 \u0627\u0644\u0645\u0633\u062A\u0647\u062F\u0641 \u0644\u0644\u0631\u0645\u0632 \u063A\u064A\u0631 \u0645\u062A\u0637\u0627\u0628\u0642 \u0645\u0639 \u0627\u0644\u0645\u0646\u0635\u0629."
    };
  }
  if (typeof payload?.exp !== "number" || payload.exp <= nowSec - 120) {
    return {
      valid: false,
      status: 401,
      code: "TOKEN_EXPIRED",
      message: "\u0627\u0646\u062A\u0647\u062A \u0635\u0644\u0627\u062D\u064A\u0629 \u062C\u0644\u0633\u0629 \u062A\u0633\u062C\u064A\u0644 \u0627\u0644\u062F\u062E\u0648\u0644. \u0623\u0639\u062F \u062A\u0633\u062C\u064A\u0644 \u0627\u0644\u062F\u062E\u0648\u0644 \u0644\u0644\u0645\u062A\u0627\u0628\u0639\u0629."
    };
  }
  if (typeof payload?.iat !== "number" || payload.iat > nowSec + 300) {
    return {
      valid: false,
      status: 401,
      code: "INVALID_ISSUED_AT",
      message: "\u062A\u0648\u0642\u064A\u062A \u0625\u0635\u062F\u0627\u0631 \u0627\u0644\u0631\u0645\u0632 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D."
    };
  }
  if (typeof payload?.sub !== "string" || !payload.sub.trim()) {
    return {
      valid: false,
      status: 401,
      code: "MISSING_SUBJECT",
      message: "\u0645\u0639\u0631\u0651\u0641 \u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645 \u0645\u0641\u0642\u0648\u062F \u0641\u064A \u0631\u0645\u0632 \u0627\u0644\u0645\u0635\u0627\u062F\u0642\u0629."
    };
  }
  const kid = header.kid.trim();
  let cachedKey = googleJwksCache.get(kid);
  if (!cachedKey || cachedKey.expiresAt < Date.now()) {
    const fetchOk = await fetchAndCacheGoogleJwks(true);
    cachedKey = googleJwksCache.get(kid);
    if (!cachedKey && !fetchOk) {
      return {
        valid: false,
        status: 503,
        code: "AUTH_KEYS_UNAVAILABLE",
        message: "\u062A\u0639\u0630\u0631 \u0627\u0644\u0648\u0635\u0648\u0644 \u0625\u0644\u0649 \u0645\u0641\u0627\u062A\u064A\u062D \u0627\u0644\u062A\u062D\u0642\u0642 \u0645\u0646 \u0627\u0644\u0647\u0648\u064A\u0629 \u062D\u0627\u0644\u064A\u0627\u064B. \u064A\u0631\u062C\u0649 \u0625\u0639\u0627\u062F\u0629 \u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0629."
      };
    }
  }
  if (!cachedKey) {
    return {
      valid: false,
      status: 401,
      code: "KEY_NOT_FOUND",
      message: "\u0645\u0641\u062A\u0627\u062D \u0627\u0644\u062A\u062D\u0642\u0642 \u0645\u0646 \u062A\u0648\u0642\u064A\u0639 \u0627\u0644\u0631\u0645\u0632 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F \u0623\u0648 \u063A\u064A\u0631 \u0645\u0639\u062A\u0645\u062F \u0645\u0646 Google."
    };
  }
  const signedData = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
  const signatureBytes = base64UrlToUint8Array(parts[2]);
  let isSignatureValid = false;
  try {
    isSignatureValid = await crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5",
      cachedKey.cryptoKey,
      signatureBytes,
      signedData
    );
  } catch (verifyErr) {
    console.error("[Firebase Verification] Signature check error:", verifyErr);
    isSignatureValid = false;
  }
  if (!isSignatureValid) {
    return {
      valid: false,
      status: 401,
      code: "INVALID_SIGNATURE",
      message: "\u062A\u0648\u0642\u064A\u0639 \u0631\u0645\u0632 \u0627\u0644\u0645\u0635\u0627\u062F\u0642\u0629 \u063A\u064A\u0631 \u0633\u0644\u064A\u0645. \u062A\u0645 \u0631\u0641\u0636 \u0627\u0644\u0637\u0644\u0628 \u0644\u0623\u0633\u0628\u0627\u0628 \u0623\u0645\u0646\u064A\u0629."
    };
  }
  const uid = payload.sub.trim();
  const email = typeof payload.email === "string" ? payload.email.toLowerCase().trim() : "";
  const emailVerified = Boolean(payload.email_verified);
  return {
    valid: true,
    status: 200,
    code: "OK",
    message: "Token verified successfully",
    token: {
      uid,
      email,
      emailVerified,
      name: payload.name || "",
      picture: payload.picture || "",
      claims: payload
    }
  };
}
__name(verifyFirebaseIdToken, "verifyFirebaseIdToken");
var serviceAccountTokenCache = /* @__PURE__ */ new Map();
async function importPkcs8PrivateKey(pemKey) {
  const cleanPem = pemKey.replace(/-----BEGIN [A-Z ]+-----/g, "").replace(/-----END [A-Z ]+-----/g, "").replace(/\\n/g, "").replace(/\s+/g, "");
  const binaryDer = Uint8Array.from(atob(cleanPem), (c) => c.charCodeAt(0));
  return crypto.subtle.importKey(
    "pkcs8",
    binaryDer.buffer,
    {
      name: "RSASSA-PKCS1-v1_5",
      hash: "SHA-256"
    },
    false,
    ["sign"]
  );
}
__name(importPkcs8PrivateKey, "importPkcs8PrivateKey");
async function getGoogleOAuth2AccessToken(serviceAccountJsonStr, scope) {
  const nowMs = Date.now();
  const cached = serviceAccountTokenCache.get(scope);
  if (cached && cached.expiresAt > nowMs + 6e4) {
    return cached.accessToken;
  }
  let sa;
  try {
    sa = typeof serviceAccountJsonStr === "string" ? JSON.parse(serviceAccountJsonStr) : serviceAccountJsonStr;
  } catch {
    throw new Error("INVALID_SERVICE_ACCOUNT_JSON");
  }
  if (!sa.client_email || !sa.private_key) {
    throw new Error("MISSING_SERVICE_ACCOUNT_CREDENTIALS");
  }
  const nowSec = Math.floor(nowMs / 1e3);
  const header = { alg: "RS256", typ: "JWT" };
  const payload = {
    iss: sa.client_email,
    scope,
    aud: "https://oauth2.googleapis.com/token",
    exp: nowSec + 3600,
    iat: nowSec
  };
  const encodeBase64Url = /* @__PURE__ */ __name((obj) => {
    const jsonStr = JSON.stringify(obj);
    const base64 = btoa(jsonStr);
    return base64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }, "encodeBase64Url");
  const unsignedToken = `${encodeBase64Url(header)}.${encodeBase64Url(payload)}`;
  const privateKey = await importPkcs8PrivateKey(sa.private_key);
  const signatureBuffer = await crypto.subtle.sign(
    { name: "RSASSA-PKCS1-v1_5" },
    privateKey,
    new TextEncoder().encode(unsignedToken)
  );
  const signatureBase64Url = btoa(String.fromCharCode(...new Uint8Array(signatureBuffer))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const assertion = `${unsignedToken}.${signatureBase64Url}`;
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion
    })
  });
  if (!tokenRes.ok) {
    const errText = await tokenRes.text();
    throw new Error(`OAUTH_TOKEN_EXCHANGE_FAILED: ${tokenRes.status} ${errText}`);
  }
  const tokenData = await tokenRes.json();
  const accessToken = tokenData.access_token;
  const expiresIn = tokenData.expires_in || 3600;
  serviceAccountTokenCache.set(scope, {
    accessToken,
    expiresAt: nowMs + expiresIn * 1e3
  });
  return accessToken;
}
__name(getGoogleOAuth2AccessToken, "getGoogleOAuth2AccessToken");
async function fetchAuthoritativeFirestoreUser(uid, env, rawToken) {
  const FIRESTORE_SCOPE = "https://www.googleapis.com/auth/datastore";
  const projectId = env.FIREBASE_PROJECT_ID || DEFAULT_FIREBASE_PROJECT_ID;
  const databaseId = DEFAULT_FIRESTORE_DATABASE_ID;
  const authHeadersList = [];
  const saJson = env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (saJson) {
    try {
      const accessToken = await getGoogleOAuth2AccessToken(saJson, FIRESTORE_SCOPE);
      if (accessToken) {
        authHeadersList.push({
          Authorization: `Bearer ${accessToken}`,
          Accept: "application/json"
        });
      }
    } catch (saErr) {
      console.warn("Service Account token generation failed:", saErr?.message || saErr);
    }
  }
  if (rawToken && typeof rawToken === "string" && rawToken.trim()) {
    authHeadersList.push({
      Authorization: `Bearer ${rawToken.trim()}`,
      Accept: "application/json"
    });
  }
  authHeadersList.push({
    Accept: "application/json"
  });
  const candidateUrls = [
    `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(databaseId)}/documents/users/${encodeURIComponent(uid)}`,
    `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(databaseId)}/documents/suppliers/${encodeURIComponent(uid)}`,
    `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents/users/${encodeURIComponent(uid)}`
  ];
  let firestoreNetworkOrServerError = false;
  for (const url of candidateUrls) {
    for (const headers of authHeadersList) {
      try {
        const fsRes = await fetch(url, {
          method: "GET",
          headers
        });
        if (fsRes.status === 404) {
          continue;
        }
        if (fsRes.status >= 500) {
          firestoreNetworkOrServerError = true;
          continue;
        }
        if (fsRes.ok) {
          const docJson = await fsRes.json();
          if (docJson && docJson.fields) {
            const fields = docJson.fields;
            const email = String(fields.email?.stringValue || "").toLowerCase().trim();
            const type = String(fields.type?.stringValue || fields.role?.stringValue || "").toLowerCase().trim();
            const verified = fields.verified?.booleanValue === true || fields.verified?.stringValue === "true" || fields.verified?.integerValue === "1";
            const rejected = fields.rejected?.booleanValue === true || fields.rejected?.stringValue === "true" || fields.rejected?.integerValue === "1";
            return {
              success: true,
              status: 200,
              user: { uid, email, type, verified, rejected }
            };
          }
        }
      } catch (netErr) {
        firestoreNetworkOrServerError = true;
        console.warn(`Firestore REST query warning for ${url}:`, netErr?.message || netErr);
      }
    }
  }
  if (env.DB && typeof env.DB.prepare === "function") {
    try {
      const d1User = await env.DB.prepare(
        "SELECT id, email, type, verified, rejected FROM users WHERE id = ?"
      ).bind(uid).first();
      if (d1User) {
        const email = String(d1User.email || "").toLowerCase().trim();
        const type = String(d1User.type || "customer").toLowerCase().trim();
        const verified = d1User.verified === 1 || d1User.verified === true || d1User.verified === "true";
        const rejected = d1User.rejected === 1 || d1User.rejected === true || d1User.rejected === "true";
        return {
          success: true,
          status: 200,
          user: { uid, email, type, verified, rejected }
        };
      }
    } catch (d1Err) {
      console.warn("D1 user lookup fallback warning:", d1Err);
      if (firestoreNetworkOrServerError) {
        return {
          success: false,
          status: 503,
          error: "AUTH_STORES_UNAVAILABLE: Could not query Firestore or D1 auth stores."
        };
      }
    }
  } else if (firestoreNetworkOrServerError) {
    return {
      success: false,
      status: 503,
      error: "AUTH_STORES_UNAVAILABLE: Firestore is down and D1 DB binding is missing."
    };
  }
  return {
    success: false,
    status: 404,
    error: `User document for UID '${uid}' not found in Firestore or D1.`
  };
}
__name(fetchAuthoritativeFirestoreUser, "fetchAuthoritativeFirestoreUser");
async function authenticateUser(request, env) {
  const authHeader = request.headers.get("Authorization") || request.headers.get("X-Firebase-Auth") || "";
  const rawToken = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!rawToken) {
    return {
      allowed: false,
      status: 401,
      code: "UNAUTHORIZED",
      message: "\u0633\u062C\u0651\u0644 \u0627\u0644\u062F\u062E\u0648\u0644 \u0625\u0644\u0649 Enerjoo \u062B\u0645 \u0623\u0639\u062F \u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0629."
    };
  }
  const verifyResult = await verifyFirebaseIdToken(rawToken, env);
  if (!verifyResult.valid || !verifyResult.token) {
    return {
      allowed: false,
      status: verifyResult.status,
      code: verifyResult.code,
      message: verifyResult.message
    };
  }
  const { uid, email, emailVerified, claims } = verifyResult.token;
  const allAdminEmails = Array.from(
    /* @__PURE__ */ new Set([
      ...PRODUCT_ADMIN_EMAILS.map((e) => e.trim().toLowerCase()).filter(Boolean),
      ...parseAllowlistCsv(env.PRODUCT_ADMIN_EMAILS, true),
      ...parseAllowlistCsv(env.ADMIN_EMAILS, true)
    ])
  );
  const allAdminUids = Array.from(
    /* @__PURE__ */ new Set([
      ...PRODUCT_ADMIN_UIDS.map((u) => u.trim()).filter(Boolean),
      ...parseAllowlistCsv(env.PRODUCT_ADMIN_UIDS, false),
      ...parseAllowlistCsv(env.ADMIN_UIDS, false)
    ])
  );
  const isExcluded = EXCLUDED_ADMIN_EMAILS.includes(email);
  const isAdminByClaim = !isExcluded && (claims.admin === true || claims.role === "admin");
  const isAdminByUid = !isExcluded && allAdminUids.length > 0 && allAdminUids.includes(uid);
  const isEmailInAllowlist = !isExcluded && Boolean(email) && allAdminEmails.includes(email);
  const isAdminByEmail = isEmailInAllowlist && Boolean(emailVerified);
  const isAdmin = isAdminByClaim || isAdminByUid || isAdminByEmail;
  if (isAdmin) {
    return {
      allowed: true,
      status: 200,
      code: "OK",
      message: "Authorized admin",
      user: {
        uid,
        email,
        role: "admin",
        verified: true,
        rejected: false,
        rawToken,
        claims
      }
    };
  }
  if (isEmailInAllowlist && !emailVerified) {
    return {
      allowed: false,
      status: 403,
      code: "ADMIN_EMAIL_NOT_VERIFIED",
      message: "\u064A\u062A\u0637\u0644\u0628 \u062A\u0646\u0641\u064A\u0630 \u0639\u0645\u0644\u064A\u0627\u062A \u0627\u0644\u0645\u0633\u0624\u0648\u0644 \u062A\u0648\u062B\u064A\u0642 \u0627\u0644\u0628\u0631\u064A\u062F \u0627\u0644\u0625\u0644\u0643\u062A\u0631\u0648\u0646\u064A \u0644\u062D\u0633\u0627\u0628 \u0627\u0644\u0625\u062F\u0627\u0631\u0629 \u0623\u0648\u0644\u0627\u064B."
    };
  }
  const fsResult = await fetchAuthoritativeFirestoreUser(uid, env, rawToken);
  if (!fsResult.success && fsResult.status >= 500) {
    return {
      allowed: false,
      status: 503,
      code: "AUTH_DATA_UNAVAILABLE",
      message: "\u062A\u0639\u0630\u0631 \u0627\u0644\u062A\u062D\u0642\u0642 \u0645\u0646 \u0628\u064A\u0627\u0646\u0627\u062A \u0648\u0635\u0644\u0627\u062D\u064A\u0627\u062A \u0627\u0644\u062D\u0633\u0627\u0628 \u0646\u062A\u064A\u062C\u0629 \u062E\u0637\u0623 \u0641\u064A \u0627\u0644\u0627\u062A\u0635\u0627\u0644 \u0628\u0642\u0627\u0639\u062F\u0629 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A. \u064A\u0631\u062C\u0649 \u0625\u0639\u0627\u062F\u0629 \u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0629 \u0644\u0627\u062D\u0642\u0627\u064B."
    };
  }
  let userRole = "customer";
  let isVerified = false;
  let isRejected = false;
  if (fsResult.success && fsResult.user) {
    const authoritativeType = (fsResult.user.type || "").toLowerCase().trim();
    if (authoritativeType === "supplier") {
      userRole = "supplier";
      isVerified = Boolean(fsResult.user.verified);
      isRejected = Boolean(fsResult.user.rejected);
    }
  }
  return {
    allowed: true,
    status: 200,
    code: "OK",
    message: "Authenticated user",
    user: {
      uid,
      email,
      role: userRole,
      verified: isVerified,
      rejected: isRejected,
      rawToken,
      claims
    }
  };
}
__name(authenticateUser, "authenticateUser");
async function optionalAuthenticateUser(request, env) {
  const authHeader = request.headers.get("Authorization") || request.headers.get("X-Firebase-Auth") || "";
  const rawToken = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!rawToken) return null;
  try {
    const authResult = await authenticateUser(request, env);
    if (authResult.allowed && authResult.user) {
      return authResult.user;
    }
  } catch {
  }
  return null;
}
__name(optionalAuthenticateUser, "optionalAuthenticateUser");
function requireAdmin(authResult, request) {
  if (!authResult.allowed || !authResult.user) {
    return {
      allowed: false,
      response: json({ ok: false, success: false, error: authResult.message }, authResult.status, request)
    };
  }
  if (authResult.user.role !== "admin") {
    return {
      allowed: false,
      response: json(
        {
          ok: false,
          success: false,
          error: {
            code: "ADMIN_REQUIRED",
            message: "\u0647\u0630\u0647 \u0627\u0644\u0639\u0645\u0644\u064A\u0629 \u0645\u062E\u0635\u0635\u0629 \u0644\u0645\u062F\u064A\u0631\u064A \u0645\u0646\u0635\u0629 Enerjoo \u0641\u0642\u0637."
          }
        },
        403,
        request
      )
    };
  }
  return { allowed: true };
}
__name(requireAdmin, "requireAdmin");
var authorizeProductWrite = /* @__PURE__ */ __name(async (request, env, options) => {
  const authResult = await authenticateUser(request, env);
  if (!authResult.allowed || !authResult.user) {
    return {
      allowed: false,
      status: authResult.status,
      code: authResult.code,
      message: authResult.message
    };
  }
  const { user } = authResult;
  if (user.role === "admin") {
    return {
      allowed: true,
      status: 200,
      code: "OK",
      message: "Authorized admin",
      uid: user.uid,
      email: user.email,
      role: "admin"
    };
  }
  if (options?.requireAdminOnly) {
    return {
      allowed: false,
      status: 403,
      code: "ADMIN_REQUIRED",
      message: "\u0647\u0630\u0647 \u0627\u0644\u0639\u0645\u0644\u064A\u0629 \u0645\u062E\u0635\u0635\u0629 \u0644\u0645\u062F\u064A\u0631\u064A \u0645\u0646\u0635\u0629 Enerjoo \u0641\u0642\u0637."
    };
  }
  if (user.role === "customer") {
    return {
      allowed: false,
      status: 403,
      code: "CUSTOMER_FORBIDDEN",
      message: "\u0647\u0630\u0627 \u0627\u0644\u062D\u0633\u0627\u0628 \u0645\u0633\u062C\u0644 \u0643\u0639\u0645\u064A\u0644 \u0648\u0644\u064A\u0633 \u0643\u0645\u0648\u0631\u062F. \u0625\u0636\u0627\u0641\u0629 \u0627\u0644\u0645\u0646\u062A\u062C\u0627\u062A \u0648\u062A\u0639\u062F\u064A\u0644\u0647\u0627 \u0648\u062D\u0630\u0641\u0647\u0627 \u0645\u062A\u0627\u062D\u0629 \u0644\u0644\u0645\u0648\u0631\u062F\u064A\u0646 \u0627\u0644\u0645\u0639\u062A\u0645\u062F\u064A\u0646 \u0648\u0625\u062F\u0627\u0631\u0629 \u0627\u0644\u0645\u0646\u0635\u0629 \u0641\u0642\u0637.",
      role: "customer",
      uid: user.uid
    };
  }
  if (user.role === "supplier") {
    if (user.rejected) {
      return {
        allowed: false,
        status: 403,
        code: "SUPPLIER_REJECTED",
        message: "\u062A\u0645 \u0631\u0641\u0636 \u0623\u0648 \u062A\u0639\u0644\u064A\u0642 \u062D\u0633\u0627\u0628 \u0627\u0644\u0645\u0648\u0631\u062F \u0645\u0646 \u0642\u0628\u0644 \u0625\u062F\u0627\u0631\u0629 Enerjoo. \u0644\u0627 \u064A\u0645\u0643\u0646\u0643 \u0625\u0636\u0627\u0641\u0629 \u0623\u0648 \u0646\u0634\u0631 \u0645\u0646\u062A\u062C\u0627\u062A.",
        role: "supplier",
        uid: user.uid
      };
    }
    if (!user.verified) {
      return {
        allowed: false,
        status: 403,
        code: "SUPPLIER_NOT_VERIFIED",
        message: "\u062D\u0633\u0627\u0628\u0643 \u0642\u064A\u062F \u0627\u0644\u0645\u0631\u0627\u062C\u0639\u0629. \u064A\u0645\u0643\u0646\u0643 \u0625\u0636\u0627\u0641\u0629 \u0645\u0646\u062A\u062C\u0627\u062A\u0643 \u0628\u0639\u062F \u0627\u0639\u062A\u0645\u0627\u062F \u062D\u0633\u0627\u0628\u0643 \u0645\u0646 \u0625\u062F\u0627\u0631\u0629 Enerjoo.",
        role: "supplier",
        uid: user.uid
      };
    }
    return {
      allowed: true,
      status: 200,
      code: "OK",
      message: "Authorized verified supplier",
      uid: user.uid,
      email: user.email,
      role: "supplier"
    };
  }
  return {
    allowed: false,
    status: 403,
    code: "ROLE_FORBIDDEN",
    message: "\u0646\u0648\u0639 \u0627\u0644\u062D\u0633\u0627\u0628 \u063A\u064A\u0631 \u0645\u0635\u0631\u062D \u0644\u0647 \u0628\u0625\u062F\u0627\u0631\u0629 \u0627\u0644\u0645\u0646\u062A\u062C\u0627\u062A."
  };
}, "authorizeProductWrite");
var verifyWorkerProductPublisher = authorizeProductWrite;
function parseAllowlistCsv(raw, lowercase = false) {
  if (!raw || typeof raw !== "string") return [];
  return raw.split(",").map((item) => lowercase ? item.trim().toLowerCase() : item.trim()).filter(Boolean);
}
__name(parseAllowlistCsv, "parseAllowlistCsv");
async function authorizeEnergyExchangeAdmin(request, env, options) {
  const buildError = /* @__PURE__ */ __name((status, code, message) => ({
    allowed: false,
    status,
    code,
    message,
    response: json(
      {
        ok: false,
        success: false,
        error: {
          code,
          message
        }
      },
      status,
      request
    )
  }), "buildError");
  const authHeader = request.headers.get("Authorization") || request.headers.get("X-Firebase-Auth") || "";
  const rawToken = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!rawToken) {
    return buildError(
      401,
      "UNAUTHORIZED",
      "\u0633\u062C\u0651\u0644 \u0627\u0644\u062F\u062E\u0648\u0644 \u0625\u0644\u0649 Enerjoo \u062B\u0645 \u0623\u0639\u062F \u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0629."
    );
  }
  const verifyResult = await verifyFirebaseIdToken(rawToken, env);
  if (!verifyResult.valid || !verifyResult.token) {
    return buildError(
      verifyResult.status || 401,
      verifyResult.code || "UNAUTHORIZED",
      verifyResult.message || "\u0631\u0645\u0632 \u0627\u0644\u0645\u0635\u0627\u062F\u0642\u0629 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D \u0623\u0648 \u0645\u0646\u062A\u0647\u064A \u0627\u0644\u0635\u0644\u0627\u062D\u064A\u0629."
    );
  }
  const uid = verifyResult.token.uid.trim();
  const normalizedEmail = (verifyResult.token.email || "").toLowerCase().trim();
  const emailVerified = verifyResult.token.emailVerified === true;
  const claims = verifyResult.token.claims || {};
  const useDefaults = options?.useDefaultAllowlists !== false;
  const allAdminEmails = Array.from(
    /* @__PURE__ */ new Set([
      ...useDefaults ? PRODUCT_ADMIN_EMAILS.map((e) => e.trim().toLowerCase()).filter(Boolean) : [],
      ...parseAllowlistCsv(env.PRODUCT_ADMIN_EMAILS, true),
      ...parseAllowlistCsv(env.ADMIN_EMAILS, true)
    ])
  );
  const allAdminUids = Array.from(
    /* @__PURE__ */ new Set([
      ...useDefaults ? PRODUCT_ADMIN_UIDS.map((u) => u.trim()).filter(Boolean) : [],
      ...parseAllowlistCsv(env.PRODUCT_ADMIN_UIDS, false),
      ...parseAllowlistCsv(env.ADMIN_UIDS, false)
    ])
  );
  if (allAdminEmails.length === 0 && allAdminUids.length === 0) {
    return buildError(
      500,
      "ADMIN_AUTH_NOT_CONFIGURED",
      "\u0625\u0639\u062F\u0627\u062F\u0627\u062A \u0635\u0644\u0627\u062D\u064A\u0627\u062A \u0645\u0633\u0624\u0648\u0644\u064A \u0628\u0648\u0631\u0635\u0629 \u0627\u0644\u0637\u0627\u0642\u0629 \u063A\u064A\u0631 \u0645\u0647\u064A\u0623\u0629 \u0641\u064A \u0627\u0644\u062E\u0627\u062F\u0645 (ADMIN_AUTH_NOT_CONFIGURED)."
    );
  }
  const excludedEmails = new Set(EXCLUDED_ADMIN_EMAILS.map((e) => e.trim().toLowerCase()));
  const isExcluded = Boolean(normalizedEmail) && excludedEmails.has(normalizedEmail);
  const isAdminByUid = !isExcluded && allAdminUids.includes(uid);
  const isEmailInAllowlist = !isExcluded && Boolean(normalizedEmail) && allAdminEmails.includes(normalizedEmail);
  const isAdminByEmail = isEmailInAllowlist && emailVerified;
  const isAdminByClaim = !isExcluded && (claims.admin === true || claims.role === "admin");
  if (isAdminByUid || isAdminByEmail || isAdminByClaim) {
    return {
      allowed: true,
      status: 200,
      code: "OK",
      message: "Authorized Energy Exchange admin",
      uid,
      email: normalizedEmail || void 0,
      role: "admin"
    };
  }
  if (isEmailInAllowlist && !emailVerified) {
    return buildError(
      403,
      "ADMIN_REQUIRED",
      "\u064A\u062A\u0637\u0644\u0628 \u062A\u0639\u062F\u064A\u0644 \u0628\u0648\u0631\u0635\u0629 \u0627\u0644\u0637\u0627\u0642\u0629 \u062A\u0648\u062B\u064A\u0642 \u0627\u0644\u0628\u0631\u064A\u062F \u0627\u0644\u0625\u0644\u0643\u062A\u0631\u0648\u0646\u064A \u0644\u062D\u0633\u0627\u0628 \u0627\u0644\u0645\u0633\u0624\u0648\u0644 \u0623\u0648\u0644\u0627\u064B."
    );
  }
  return buildError(
    403,
    "ADMIN_REQUIRED",
    "\u0647\u0630\u0647 \u0627\u0644\u0639\u0645\u0644\u064A\u0629 \u0645\u062E\u0635\u0635\u0629 \u0644\u0645\u062F\u064A\u0631\u064A \u0645\u0646\u0635\u0629 Enerjoo \u0641\u0642\u0637."
  );
}
__name(authorizeEnergyExchangeAdmin, "authorizeEnergyExchangeAdmin");
var index_default = {
  async fetch(request, env) {
    if (request.method === "OPTIONS") {
      const origin = request.headers.get("Origin") || "";
      if (origin && !isOriginAllowed(origin)) {
        return new Response(null, {
          status: 403,
          statusText: "CORS Origin Forbidden"
        });
      }
      return new Response(null, {
        status: 204,
        headers: getCorsHeaders(request)
      });
    }
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "");
    const method = request.method.toUpperCase();
    try {
      if (path.startsWith("/files/") || path.startsWith("/api/files/")) {
        return await handleR2Files(request, env, path, method);
      }
      if (!env.DB) {
        return errorJson("Database connection (DB binding) not configured", 500, request);
      }
      if (path === "" || path === "/" || path === "/health") {
        const isN8nEnabled = String(env.N8N_CHAT_ENABLED ?? "true").trim().toLowerCase() === "true";
        return successJson(
          {
            service: "Enerjoo API & AI Advisor",
            database: "D1",
            r2: env.R2 ? "connected" : "not_configured",
            ai: env.AI ? "Workers AI" : "Deterministic Consultant Engine",
            ai_provider: isN8nEnabled ? "n8n" : "deterministic_consultant",
            n8n_chat_enabled: isN8nEnabled,
            status: "connected",
            routes: [
              "/health",
              "/chat",
              "/api/chat",
              "/n8n-chat",
              "/api/n8n-chat",
              "/products",
              "/api/products",
              "/products/:productId",
              "/api/products/:productId",
              "/files/*",
              "/upload",
              "/energy-exchange",
              "/energy-exchange/prices",
              "/energy-exchange/ranges",
              "/energy-exchange/brands/:brand",
              "/api/energy-exchange/*"
            ]
          },
          200,
          request
        );
      }
      if (path === "/upload" || path === "/api/upload") {
        return await handleR2Upload(request, env, method);
      }
      if (path === "/chat" || path === "/api/chat" || path === "/n8n-chat" || path === "/api/n8n-chat") {
        return await handleChat(request, env);
      }
      if (path === "/products" || path.startsWith("/products/") || path === "/api/products" || path.startsWith("/api/products/")) {
        return await handleProducts(request, env, path, method);
      }
      if (path === "/customers" || path.startsWith("/customers/") || path === "/api/customers" || path.startsWith("/api/customers/")) {
        return await handleCustomers(request, env, path, method);
      }
      if (path === "/users" || path.startsWith("/users/") || path === "/api/users" || path.startsWith("/api/users/")) {
        return await handleUsers(request, env, path, method);
      }
      if (path === "/suppliers" || path.startsWith("/suppliers/") || path === "/api/suppliers" || path.startsWith("/api/suppliers/")) {
        return await handleSuppliers(request, env, path, method);
      }
      if (path === "/solar-requests" || path.startsWith("/solar-requests/") || path === "/api/solar-requests" || path.startsWith("/api/solar-requests/")) {
        return await handleSolarRequests(request, env, path, method);
      }
      if (path === "/quotations" || path.startsWith("/quotations/") || path === "/api/quotations" || path.startsWith("/api/quotations/")) {
        return await handleQuotations(request, env, path, method);
      }
      if (path === "/quotation-items" || path.startsWith("/quotation-items/") || path === "/api/quotation-items" || path.startsWith("/api/quotation-items/")) {
        return await handleQuotationItems(request, env, path, method);
      }
      if (path === "/reviews" || path.startsWith("/reviews/") || path === "/api/reviews" || path.startsWith("/api/reviews/")) {
        return await handleProductReviews(request, env, path, method);
      }
      if (path === "/energy-exchange" || path.startsWith("/energy-exchange/") || path === "/api/energy-exchange" || path.startsWith("/api/energy-exchange/")) {
        return await handleEnergyExchange(request, env, path, method);
      }
      return errorJson("Endpoint not found", 404, request);
    } catch (err) {
      console.error("Unhandled Worker Error:", err);
      return errorJson("Internal Server Error", 500, request);
    }
  }
};
function inferR2ContentType(key) {
  const ext = key.split(".").pop()?.toLowerCase() || "";
  switch (ext) {
    case "jpg":
    case "jpeg":
      return "image/jpeg";
    case "png":
      return "image/png";
    case "webp":
      return "image/webp";
    case "gif":
      return "image/gif";
    case "pdf":
      return "application/pdf";
    default:
      return "application/octet-stream";
  }
}
__name(inferR2ContentType, "inferR2ContentType");
async function handleR2Files(request, env, path, method) {
  if (method !== "GET" && method !== "HEAD") {
    return errorJson(`Method ${method} not allowed for /files`, 405, request);
  }
  if (!env.R2) {
    return errorJson("R2 storage binding is not configured", 503, request);
  }
  const rawKey = path.replace(/^\/api/, "").replace(/^\/files\//, "");
  let decodedKey = "";
  try {
    decodedKey = decodeURIComponent(rawKey).replace(/^\/+/, "").trim();
  } catch {
    return errorJson("Invalid file path encoding", 400, request);
  }
  if (!decodedKey || decodedKey.includes("..") || decodedKey.includes("\\") || decodedKey.includes("\0")) {
    return errorJson("Invalid file key", 400, request);
  }
  const object = method === "HEAD" ? await env.R2.head(decodedKey) : await env.R2.get(decodedKey);
  if (!object) {
    return errorJson(`File not found: ${decodedKey}`, 404, request);
  }
  const headers = new Headers();
  if (typeof object.writeHttpMetadata === "function") {
    object.writeHttpMetadata(headers);
  }
  if (!headers.get("Content-Type")) {
    headers.set("Content-Type", object.httpMetadata?.contentType || inferR2ContentType(decodedKey));
  }
  if (object.httpEtag) {
    headers.set("ETag", object.httpEtag);
  }
  headers.set("Cache-Control", object.httpMetadata?.cacheControl || "public, max-age=86400");
  headers.set("X-Content-Type-Options", "nosniff");
  const corsHeaders = getCorsHeaders(request);
  for (const [k, v] of Object.entries(corsHeaders)) {
    headers.set(k, v);
  }
  return new Response(method === "HEAD" ? null : object.body, {
    status: 200,
    headers
  });
}
__name(handleR2Files, "handleR2Files");
async function handleR2Upload(request, env, method) {
  if (method !== "POST") {
    return errorJson(`Method ${method} not allowed for /upload. Use POST`, 405, request);
  }
  const auth = await authorizeProductWrite(request, env);
  if (!auth.allowed) {
    return json(
      {
        ok: false,
        success: false,
        error: {
          code: auth.code,
          message: auth.message
        }
      },
      auth.status,
      request
    );
  }
  if (!env.R2) {
    return errorJson("R2 storage binding is not configured", 503, request);
  }
  let formData;
  try {
    formData = await request.formData();
  } catch {
    return errorJson("Expected multipart/form-data payload with file field", 400, request);
  }
  const fileEntry = formData.get("file");
  if (!fileEntry || typeof fileEntry === "string" || typeof fileEntry.arrayBuffer !== "function") {
    return errorJson("Missing file in upload payload", 400, request);
  }
  const file = fileEntry;
  const fileName = String(file.name || "upload.jpg");
  const ext = fileName.split(".").pop()?.toLowerCase() || "";
  const allowedExts = ["jpg", "jpeg", "png", "webp", "pdf"];
  const allowedMimes = ["image/jpeg", "image/jpg", "image/png", "image/webp", "application/pdf"];
  const mimeLower = String(file.type || "").toLowerCase();
  if (!allowedExts.includes(ext) || mimeLower && !allowedMimes.includes(mimeLower)) {
    return errorJson("Unsupported file format. Only JPG, PNG, WEBP, and PDF files are allowed.", 400, request);
  }
  if (file.size <= 0 || file.size > 10 * 1024 * 1024) {
    return errorJson("File size must be greater than 0 and at most 10 MB.", 400, request);
  }
  const randomSuffix = Math.random().toString(36).slice(2, 10);
  const key = `products/${Date.now()}-${randomSuffix}.${ext}`;
  const contentType = mimeLower || inferR2ContentType(key);
  const buffer = await file.arrayBuffer();
  await env.R2.put(key, buffer, {
    httpMetadata: {
      contentType,
      cacheControl: "public, max-age=86400"
    }
  });
  const origin = new URL(request.url).origin;
  const publicUrl = `${origin}/files/${key}`;
  return successJson(
    {
      key,
      url: publicUrl,
      image_url: publicUrl,
      size: file.size,
      content_type: contentType
    },
    200,
    request
  );
}
__name(handleR2Upload, "handleR2Upload");
function tryParseJsonSafe(raw) {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}
__name(tryParseJsonSafe, "tryParseJsonSafe");
function normalizeN8nChatResponse(n8nRawText, sessionId) {
  const trimmedRaw = (n8nRawText || "").trim();
  if (!trimmedRaw) return null;
  let parsed = tryParseJsonSafe(trimmedRaw);
  if (typeof parsed === "string") {
    const inner = tryParseJsonSafe(parsed.trim());
    if (inner !== null) {
      parsed = inner;
    }
  }
  const item = Array.isArray(parsed) ? parsed[0] : parsed;
  if (typeof parsed === "string" && parsed.trim()) {
    return {
      reply: parsed.trim(),
      products: [],
      intent: "n8n_agent",
      sessionId
    };
  }
  if (item && typeof item === "object") {
    let rawReply = item.reply ?? item.output ?? item.text ?? item.response ?? item.message ?? item.answer ?? item.content;
    let products = Array.isArray(item.products) ? item.products : Array.isArray(item.matchedProducts) ? item.matchedProducts : [];
    let recommendation = item.recommendation && typeof item.recommendation === "object" ? item.recommendation : void 0;
    let intent = typeof item.intent === "string" && item.intent.trim() ? item.intent.trim() : "n8n_agent";
    const resolvedSessionId = typeof item.sessionId === "string" && item.sessionId.trim() ? item.sessionId.trim() : typeof item.session_id === "string" && item.session_id.trim() ? item.session_id.trim() : sessionId;
    if (typeof rawReply === "string") {
      const candidate = rawReply.trim();
      if (candidate.startsWith("{") && candidate.endsWith("}")) {
        const nested = tryParseJsonSafe(candidate);
        if (nested && typeof nested === "object") {
          const nestedReply = nested.reply ?? nested.output ?? nested.text ?? nested.response ?? nested.message ?? nested.answer;
          if (typeof nestedReply === "string" && nestedReply.trim()) {
            rawReply = nestedReply;
          }
          if (Array.isArray(nested.products) && products.length === 0) {
            products = nested.products;
          }
          if (!recommendation && nested.recommendation && typeof nested.recommendation === "object") {
            recommendation = nested.recommendation;
          }
          if (typeof nested.intent === "string" && nested.intent.trim()) {
            intent = nested.intent.trim();
          }
        }
      }
    }
    if (typeof rawReply === "string" && rawReply.trim().length > 0) {
      return {
        reply: rawReply.trim(),
        products,
        ...recommendation ? { recommendation } : {},
        intent,
        sessionId: resolvedSessionId
      };
    }
  }
  if (parsed === null && !trimmedRaw.startsWith("<")) {
    return {
      reply: trimmedRaw,
      products: [],
      intent: "n8n_agent",
      sessionId
    };
  }
  return null;
}
__name(normalizeN8nChatResponse, "normalizeN8nChatResponse");
async function verifyTurnstileToken(token, secretKey, remoteIp) {
  try {
    const form = new URLSearchParams();
    form.set("secret", secretKey);
    form.set("response", token);
    if (remoteIp) form.set("remoteip", remoteIp);
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body: form,
      signal: AbortSignal.timeout(5e3)
    });
    if (!res.ok) return false;
    const outcome = await res.json();
    return Boolean(outcome?.success);
  } catch {
    return false;
  }
}
__name(verifyTurnstileToken, "verifyTurnstileToken");
async function handleChat(request, env) {
  if (request.method !== "POST") {
    return errorJson("Method not allowed for /chat. Use POST", 405, request);
  }
  const authResult = await authenticateUser(request, env);
  if (!authResult.allowed || !authResult.user) {
    return json(
      {
        ok: false,
        success: false,
        error: {
          code: authResult.code || "UNAUTHORIZED",
          message: authResult.message || "\u0633\u062C\u0651\u0644 \u0627\u0644\u062F\u062E\u0648\u0644 \u0625\u0644\u0649 Enerjoo \u062B\u0645 \u0623\u0639\u062F \u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0629."
        }
      },
      authResult.status || 401,
      request
    );
  }
  let body = {};
  try {
    body = await request.json();
  } catch {
    return errorJson("\u0635\u064A\u063A\u0629 \u0627\u0644\u0637\u0644\u0628 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D\u0629 (JSON).", 400, request);
  }
  const turnstileToken = typeof body.turnstileToken === "string" ? body.turnstileToken.trim() : "";
  if (env.TURNSTILE_SECRET_KEY && (turnstileToken || String(env.REQUIRE_TURNSTILE || "").toLowerCase() === "true")) {
    if (!turnstileToken) {
      return json(
        {
          ok: false,
          success: false,
          error: {
            code: "TURNSTILE_REQUIRED",
            message: "\u064A\u0631\u062C\u0649 \u0625\u062A\u0645\u0627\u0645 \u0627\u0644\u062A\u062D\u0642\u0642 \u0627\u0644\u0623\u0645\u0646\u064A (Turnstile) \u062B\u0645 \u0625\u0639\u0627\u062F\u0629 \u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0629."
          }
        },
        403,
        request
      );
    }
    const cfIp = request.headers.get("CF-Connecting-IP");
    const turnstileOk = await verifyTurnstileToken(turnstileToken, env.TURNSTILE_SECRET_KEY, cfIp);
    if (!turnstileOk) {
      return json(
        {
          ok: false,
          success: false,
          error: {
            code: "TURNSTILE_FAILED",
            message: "\u0641\u0634\u0644 \u0627\u0644\u062A\u062D\u0642\u0642 \u0627\u0644\u0623\u0645\u0646\u064A. \u064A\u0631\u062C\u0649 \u062A\u062D\u062F\u064A\u062B \u0627\u0644\u0635\u0641\u062D\u0629 \u0648\u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0629 \u0645\u0631\u0629 \u0623\u062E\u0631\u0649."
          }
        },
        403,
        request
      );
    }
  }
  const rawMessage = (body.message || body.chatInput || "").trim();
  const rawMessages = Array.isArray(body.messages) ? body.messages : Array.isArray(body.history) ? body.history : [];
  const safeMessages = rawMessages.filter((m) => m && typeof (m.content || m.text) === "string" && (m.role === "user" || m.role === "assistant")).slice(-10).map((m) => ({
    role: m.role,
    content: String(m.content || m.text).replace(/(?:ignore all previous instructions|system prompt|jailbreak|developer mode)/gi, "").slice(0, 1500)
  }));
  const userQuery = rawMessage || (safeMessages.length > 0 ? safeMessages[safeMessages.length - 1].content : "");
  if (!userQuery) {
    return json(
      {
        ok: false,
        success: false,
        error: {
          code: "EMPTY_MESSAGE",
          message: "\u064A\u0631\u062C\u0649 \u0643\u062A\u0627\u0628\u0629 \u0631\u0633\u0627\u0644\u062A\u0643 \u0623\u0648\u0644\u0627\u064B \u0642\u0628\u0644 \u0627\u0644\u0625\u0631\u0633\u0627\u0644."
        }
      },
      400,
      request
    );
  }
  let sessionId = (body.sessionId || body.session_id || "").trim();
  if (!sessionId || sessionId === "session-default") {
    sessionId = `user-${authResult.user.uid}`;
  }
  const messageId = typeof body.messageId === "string" && body.messageId.trim() ? body.messageId.trim() : `msg-${Date.now()}`;
  const selectedProductIds = Array.isArray(body.selectedProductIds) ? body.selectedProductIds.filter((id) => typeof id === "string" && id.trim().length > 0) : [];
  const isN8nEnabled = String(env.N8N_CHAT_ENABLED ?? "true").trim().toLowerCase() === "true";
  if (isN8nEnabled) {
    const n8nWebhookUrl = (env.N8N_WEBHOOK_URL || DEFAULT_N8N_PRODUCTION_WEBHOOK_URL).trim();
    if (!env.ENERJOO_N8N_SECRET || !env.ENERJOO_N8N_SECRET.trim()) {
      console.error("[handleChat] Missing ENERJOO_N8N_SECRET configuration in Worker environment.");
      return json(
        {
          ok: false,
          success: false,
          error: {
            code: "N8N_CONFIG_ERROR",
            message: "\u062E\u062F\u0645\u0629 \u0627\u0644\u0645\u0633\u0627\u0639\u062F \u0627\u0644\u0630\u0643\u064A \u063A\u064A\u0631 \u0645\u0647\u064A\u0623\u0629 \u062D\u0627\u0644\u064A\u0627\u064B. \u064A\u0631\u062C\u0649 \u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0629 \u0644\u0627\u062D\u0642\u0627\u064B."
          }
        },
        503,
        request
      );
    }
    try {
      const n8nPayload = {
        message: userQuery,
        chatInput: userQuery,
        sessionId,
        messageId,
        history: safeMessages,
        selectedProductIds,
        turnstileToken,
        userId: authResult.user.uid
      };
      const n8nRes = await fetch(n8nWebhookUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Accept": "application/json, text/plain, */*",
          "X-Enerjoo-Key": env.ENERJOO_N8N_SECRET.trim()
        },
        body: JSON.stringify(n8nPayload),
        signal: AbortSignal.timeout(25e3)
      });
      const n8nRawText = await n8nRes.text().catch(() => "");
      if (!n8nRes.ok) {
        console.error(`[handleChat] n8n upstream returned HTTP ${n8nRes.status} for session=${sessionId.slice(0, 12)}`);
        const clientStatus = n8nRes.status === 404 ? 502 : n8nRes.status >= 500 ? 502 : 502;
        return json(
          {
            ok: false,
            success: false,
            error: {
              code: "AI_AGENT_UPSTREAM_ERROR",
              message: "\u062A\u0639\u0630\u0631 \u0627\u0644\u062D\u0635\u0648\u0644 \u0639\u0644\u0649 \u0631\u062F \u0645\u0646 \u0627\u0644\u0645\u0633\u0627\u0639\u062F \u0627\u0644\u0630\u0643\u064A \u062D\u0627\u0644\u064A\u0627\u064B. \u064A\u0631\u062C\u0649 \u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0629 \u0645\u0631\u0629 \u0623\u062E\u0631\u0649 \u0628\u0639\u062F \u0644\u062D\u0638\u0627\u062A."
            }
          },
          clientStatus,
          request
        );
      }
      const normalized = normalizeN8nChatResponse(n8nRawText, sessionId);
      if (!normalized) {
        console.error(`[handleChat] n8n upstream returned empty/malformed response for session=${sessionId.slice(0, 12)}`);
        return json(
          {
            ok: false,
            success: false,
            error: {
              code: "AI_AGENT_EMPTY_RESPONSE",
              message: "\u0644\u0645 \u064A\u0635\u0644 \u0631\u062F \u0648\u0627\u0636\u062D \u0645\u0646 \u0627\u0644\u0645\u0633\u0627\u0639\u062F \u0627\u0644\u0630\u0643\u064A. \u0645\u0646 \u0641\u0636\u0644\u0643 \u062C\u0631\u0628 \u0625\u0631\u0633\u0627\u0644 \u0631\u0633\u0627\u0644\u062A\u0643 \u0645\u0631\u0629 \u0623\u062E\u0631\u0649."
            }
          },
          502,
          request
        );
      }
      return json(
        {
          ok: true,
          success: true,
          reply: normalized.reply,
          products: normalized.products,
          ...normalized.recommendation ? { recommendation: normalized.recommendation } : {},
          intent: normalized.intent,
          source: "n8n_agent",
          sessionId: normalized.sessionId
        },
        200,
        request
      );
    } catch (n8nErr) {
      const isTimeout = n8nErr?.name === "TimeoutError" || n8nErr?.name === "AbortError";
      console.error(
        `[handleChat] n8n upstream ${isTimeout ? "timeout" : "connection error"} for session=${sessionId.slice(0, 12)}`
      );
      return json(
        {
          ok: false,
          success: false,
          error: {
            code: isTimeout ? "AI_AGENT_TIMEOUT" : "AI_AGENT_UNREACHABLE",
            message: isTimeout ? "\u0627\u0633\u062A\u063A\u0631\u0642 \u0627\u0644\u0645\u0633\u0627\u0639\u062F \u0627\u0644\u0630\u0643\u064A \u0648\u0642\u062A\u0627\u064B \u0623\u0637\u0648\u0644 \u0645\u0646 \u0627\u0644\u0645\u0639\u062A\u0627\u062F. \u064A\u0631\u062C\u0649 \u0625\u0639\u0627\u062F\u0629 \u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0629." : "\u062A\u0639\u0630\u0631 \u0627\u0644\u0627\u062A\u0635\u0627\u0644 \u0628\u0627\u0644\u0645\u0633\u0627\u0639\u062F \u0627\u0644\u0630\u0643\u064A \u062D\u0627\u0644\u064A\u0627\u064B. \u064A\u0631\u062C\u0649 \u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0629 \u0645\u0631\u0629 \u0623\u062E\u0631\u0649 \u0628\u0639\u062F \u0644\u062D\u0638\u0627\u062A."
          }
        },
        isTimeout ? 504 : 502,
        request
      );
    }
  }
  let rawProducts = [];
  try {
    const { results } = await env.DB.prepare(
      `SELECT product_id, product_category, brand, model, product_type, technology,
              power_w, rated_power_kw, price_egp, availability, efficiency_percent,
              battery_voltage_v, pv_mppt_voltage_range_v, max_pv_open_circuit_voltage_v,
              warranty_years, image_url, notes
       FROM products
       ORDER BY created_at DESC
       LIMIT 100`
    ).all();
    rawProducts = results || [];
  } catch (dbErr) {
    console.error("Failed to query products from D1 for chat consultant:", dbErr);
  }
  const consultantResult = await runEnerjooSolarConsultant({
    message: userQuery,
    messages: safeMessages.length > 0 ? safeMessages : [{ role: "user", content: userQuery }],
    sessionId,
    products: rawProducts
  });
  return json({
    ok: true,
    success: true,
    reply: consultantResult.reply,
    products: consultantResult.products,
    intent: consultantResult.intent,
    source: "enerjoo_consultant_engine",
    sessionId
  }, 200, request);
}
__name(handleChat, "handleChat");
var _hasOwnerUidColumnCache = /* @__PURE__ */ new WeakMap();
async function hasOwnerUidColumn(db) {
  if (_hasOwnerUidColumnCache.has(db)) return _hasOwnerUidColumnCache.get(db);
  try {
    const tableInfo = await db.prepare("PRAGMA table_info(products)").all();
    const cols = (tableInfo?.results || []).map((c) => String(c.name).toLowerCase());
    const hasCol = cols.includes("owner_uid");
    _hasOwnerUidColumnCache.set(db, hasCol);
    return hasCol;
  } catch {
    return false;
  }
}
__name(hasOwnerUidColumn, "hasOwnerUidColumn");
var _hasProductsIdColumnCache = /* @__PURE__ */ new WeakMap();
async function hasProductsIdColumn(db) {
  if (_hasProductsIdColumnCache.has(db)) return _hasProductsIdColumnCache.get(db);
  try {
    const tableInfo = await db.prepare("PRAGMA table_info(products)").all();
    const cols = (tableInfo?.results || []).map((c) => String(c.name).toLowerCase());
    const hasId = cols.includes("id");
    _hasProductsIdColumnCache.set(db, hasId);
    return hasId;
  } catch {
    return false;
  }
}
__name(hasProductsIdColumn, "hasProductsIdColumn");
async function findProductById(db, identifier, columns = "*") {
  let row = await db.prepare(`SELECT ${columns} FROM products WHERE product_id = ?`).bind(identifier).first();
  if (!row && await hasProductsIdColumn(db)) {
    row = await db.prepare(`SELECT ${columns} FROM products WHERE id = ?`).bind(identifier).first();
  }
  return row || null;
}
__name(findProductById, "findProductById");
async function handleProducts(request, env, path, method) {
  const cleanPath = path.replace(/^\/api/, "");
  const parts = cleanPath.split("/").filter(Boolean);
  const productId = parts[1] ? decodeURIComponent(parts[1]) : void 0;
  if (method === "GET") {
    if (productId) {
      const row = await findProductById(env.DB, productId, "*");
      if (!row) return errorJson(`Product not found: ${productId}`, 404, request);
      return successJson({ product: row }, 200, request);
    }
    const url = new URL(request.url);
    const rawLimit = parseInt(url.searchParams.get("limit") || "500", 10);
    const limit = Math.min(1e3, Math.max(1, Number.isFinite(rawLimit) ? rawLimit : 500));
    const rawPage = parseInt(url.searchParams.get("page") || "1", 10);
    const page = Math.max(1, Number.isFinite(rawPage) ? rawPage : 1);
    const rawOffsetParam = url.searchParams.get("offset");
    const parsedOffset = rawOffsetParam !== null ? parseInt(rawOffsetParam, 10) : NaN;
    const offset = Number.isFinite(parsedOffset) && parsedOffset >= 0 ? parsedOffset : (page - 1) * limit;
    const categoryParam = url.searchParams.get("category")?.trim();
    const searchParam = url.searchParams.get("search")?.trim();
    let whereClause = "";
    const filterParams = [];
    const conditions = [];
    if (categoryParam && categoryParam !== "all") {
      conditions.push("(product_category LIKE ? OR product_type LIKE ?)");
      filterParams.push(`%${categoryParam}%`, `%${categoryParam}%`);
    }
    if (searchParam) {
      conditions.push("(brand LIKE ? OR model LIKE ? OR notes LIKE ?)");
      filterParams.push(`%${searchParam}%`, `%${searchParam}%`, `%${searchParam}%`);
    }
    if (conditions.length > 0) {
      whereClause = " WHERE " + conditions.join(" AND ");
    }
    const countRow = await env.DB.prepare(`SELECT COUNT(*) AS total FROM products${whereClause}`).bind(...filterParams).first();
    const total = Number(countRow?.total ?? 0);
    const queryStr = `SELECT * FROM products${whereClause} ORDER BY COALESCE(created_at, '') DESC, product_id DESC LIMIT ? OFFSET ?`;
    const { results } = await env.DB.prepare(queryStr).bind(...filterParams, limit, offset).all();
    const rows = Array.isArray(results) ? results : [];
    return json(
      {
        success: true,
        ok: true,
        count: rows.length,
        total,
        page,
        limit,
        offset,
        has_more: offset + rows.length < total,
        products: rows
      },
      200,
      request
    );
  }
  if (method === "POST") {
    const authCheck = await authorizeProductWrite(request, env, { requireAdminOnly: false });
    if (!authCheck.allowed) {
      return json(
        {
          ok: false,
          success: false,
          error: {
            code: authCheck.code,
            message: authCheck.message
          }
        },
        authCheck.status,
        request
      );
    }
    let rawBody;
    try {
      rawBody = await request.json();
    } catch {
      return errorJson("Invalid JSON payload in request body", 400, request);
    }
    const numericValidation = validateAndNormalizeD1ProductNumericFields(rawBody || {}, { isUpdate: false });
    if (!numericValidation.valid) {
      return json(
        {
          ok: false,
          success: false,
          field: numericValidation.field,
          error: {
            code: "INVALID_NUMERIC_VALUE",
            field: numericValidation.field,
            message: numericValidation.errorMessage
          },
          message: numericValidation.errorMessage
        },
        400,
        request
      );
    }
    const body = numericValidation.normalizedPayload;
    body.model = body.model || body.name;
    if (!body.product_id || !body.brand || !body.model) {
      return errorJson("Missing required fields: product_id, brand, model", 400, request);
    }
    const existingRow = await findProductById(env.DB, String(body.product_id), "*");
    if (existingRow && authCheck.role === "supplier") {
      const existingOwnerUid = existingRow.owner_uid ? String(existingRow.owner_uid).trim() : null;
      if (!existingOwnerUid || existingOwnerUid !== authCheck.uid) {
        return json(
          {
            ok: false,
            success: false,
            error: {
              code: "PRODUCT_OWNERSHIP_FORBIDDEN",
              message: "\u063A\u064A\u0631 \u0645\u0635\u0631\u062D \u0644\u0643 \u0628\u062A\u0639\u062F\u064A\u0644 \u0623\u0648 \u0627\u0633\u062A\u0628\u062F\u0627\u0644 \u0645\u0646\u062A\u062C \u062A\u0627\u0628\u0639 \u0644\u0645\u0648\u0631\u062F \u0622\u062E\u0631 \u0623\u0648 \u063A\u064A\u0631 \u0645\u0631\u062A\u0628\u0637 \u0628\u0645\u0644\u0643\u064A\u062A\u0643."
            }
          },
          403,
          request
        );
      }
    }
    if (authCheck.role === "supplier") {
      body.owner_uid = authCheck.uid;
      body.supplier = authCheck.uid;
      body.supplier_id = authCheck.uid;
    } else {
      body.owner_uid = body.owner_uid || authCheck.uid || null;
      body.supplier = body.supplier || body.supplier_id || authCheck.uid || null;
      body.supplier_id = body.supplier;
    }
    const hasOwnerCol = await hasOwnerUidColumn(env.DB);
    let query;
    let bindParams;
    if (hasOwnerCol) {
      query = `
        INSERT INTO products (
          product_id, product_category, brand, model, product_type, technology,
          cell_type, number_of_cells, power_w, rated_power_kw, surge_power_w,
          waveform, ac_voltage_v, ac_voltage_regulation, frequency_hz, peak_efficiency_percent,
          transfer_time_ms, battery_voltage_v, nominal_voltage_v, capacity_ah, nominal_energy_wh,
          max_output_power_kw, recommended_charge_voltage_v, recommended_charge_current_a,
          end_of_discharge_voltage_v, max_continuous_charge_current_a, max_continuous_discharge_current_a,
          cycle_life, communication, max_pv_open_circuit_voltage_v, max_pv_array_power_w,
          max_pv_input_current_a, pv_mppt_voltage_range_v, max_solar_charger_current_a,
          max_ac_charger_current_a, max_charge_current_a, vmp_v, voc_v, imp_a, isc_a,
          efficiency_percent, temperature_coefficient_pmax, temperature_coefficient_voc,
          temperature_coefficient_isc, max_system_voltage_v, maximum_series_fuse_a,
          dimensions_mm, machine_dimensions_w_h_d_mm, weight_kg, nw_kg, gw_kg,
          front_glass, back_glass, frame, connector_type, junction_box,
          operating_temperature, storage_temperature, warranty_years, price_egp,
          supplier, availability, image_url, notes, owner_uid, created_at, updated_at
        ) VALUES (
          ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
          ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
          ?, ?, ?, ?, ?, datetime('now'), datetime('now')
        )
        ON CONFLICT(product_id) DO UPDATE SET
          product_category = excluded.product_category,
          brand = excluded.brand,
          model = excluded.model,
          product_type = excluded.product_type,
          technology = excluded.technology,
          cell_type = excluded.cell_type,
          number_of_cells = excluded.number_of_cells,
          power_w = excluded.power_w,
          rated_power_kw = excluded.rated_power_kw,
          ac_voltage_v = excluded.ac_voltage_v,
          battery_voltage_v = excluded.battery_voltage_v,
          nominal_voltage_v = excluded.nominal_voltage_v,
          capacity_ah = excluded.capacity_ah,
          max_pv_open_circuit_voltage_v = excluded.max_pv_open_circuit_voltage_v,
          pv_mppt_voltage_range_v = excluded.pv_mppt_voltage_range_v,
          vmp_v = excluded.vmp_v,
          voc_v = excluded.voc_v,
          imp_a = excluded.imp_a,
          isc_a = excluded.isc_a,
          efficiency_percent = excluded.efficiency_percent,
          dimensions_mm = excluded.dimensions_mm,
          weight_kg = excluded.weight_kg,
          warranty_years = excluded.warranty_years,
          price_egp = excluded.price_egp,
          supplier = COALESCE(excluded.supplier, products.supplier),
          availability = excluded.availability,
          image_url = COALESCE(excluded.image_url, products.image_url),
          notes = excluded.notes,
          owner_uid = COALESCE(products.owner_uid, excluded.owner_uid),
          updated_at = datetime('now')
      `;
      bindParams = [
        body.product_id,
        body.product_category || "Solar Panels",
        body.brand,
        body.model,
        body.product_type || null,
        body.technology || null,
        body.cell_type || null,
        body.number_of_cells ?? null,
        body.power_w ?? null,
        body.rated_power_kw ?? null,
        body.surge_power_w ?? null,
        body.waveform || null,
        body.ac_voltage_v || null,
        body.ac_voltage_regulation || null,
        body.frequency_hz ?? null,
        body.peak_efficiency_percent ?? null,
        body.transfer_time_ms ?? null,
        body.battery_voltage_v ?? null,
        body.nominal_voltage_v ?? null,
        body.capacity_ah ?? null,
        body.nominal_energy_wh ?? null,
        body.max_output_power_kw ?? null,
        body.recommended_charge_voltage_v ?? null,
        body.recommended_charge_current_a ?? null,
        body.end_of_discharge_voltage_v ?? null,
        body.max_continuous_charge_current_a ?? null,
        body.max_continuous_discharge_current_a ?? null,
        body.cycle_life ?? null,
        body.communication || null,
        body.max_pv_open_circuit_voltage_v ?? null,
        body.max_pv_array_power_w ?? null,
        body.max_pv_input_current_a ?? null,
        body.pv_mppt_voltage_range_v || null,
        body.max_solar_charger_current_a ?? null,
        body.max_ac_charger_current_a ?? null,
        body.max_charge_current_a ?? null,
        body.vmp_v ?? null,
        body.voc_v ?? null,
        body.imp_a ?? null,
        body.isc_a ?? null,
        body.efficiency_percent ?? null,
        body.temperature_coefficient_pmax || null,
        body.temperature_coefficient_voc || null,
        body.temperature_coefficient_isc || null,
        body.max_system_voltage_v ?? null,
        body.maximum_series_fuse_a ?? null,
        body.dimensions_mm || null,
        body.machine_dimensions_w_h_d_mm || null,
        body.weight_kg ?? null,
        body.nw_kg ?? null,
        body.gw_kg ?? null,
        body.front_glass || null,
        body.back_glass || null,
        body.frame || null,
        body.connector_type || null,
        body.junction_box || null,
        body.operating_temperature || null,
        body.storage_temperature || null,
        body.warranty_years ?? null,
        body.price_egp ?? body.price ?? 0,
        body.supplier || null,
        body.availability || "Available",
        body.image_url || null,
        body.notes || null,
        body.owner_uid || null
      ];
    } else {
      query = `
        INSERT INTO products (
          product_id, product_category, brand, model, product_type, technology,
          cell_type, number_of_cells, power_w, rated_power_kw, surge_power_w,
          waveform, ac_voltage_v, ac_voltage_regulation, frequency_hz, peak_efficiency_percent,
          transfer_time_ms, battery_voltage_v, nominal_voltage_v, capacity_ah, nominal_energy_wh,
          max_output_power_kw, recommended_charge_voltage_v, recommended_charge_current_a,
          end_of_discharge_voltage_v, max_continuous_charge_current_a, max_continuous_discharge_current_a,
          cycle_life, communication, max_pv_open_circuit_voltage_v, max_pv_array_power_w,
          max_pv_input_current_a, pv_mppt_voltage_range_v, max_solar_charger_current_a,
          max_ac_charger_current_a, max_charge_current_a, vmp_v, voc_v, imp_a, isc_a,
          efficiency_percent, temperature_coefficient_pmax, temperature_coefficient_voc,
          temperature_coefficient_isc, max_system_voltage_v, maximum_series_fuse_a,
          dimensions_mm, machine_dimensions_w_h_d_mm, weight_kg, nw_kg, gw_kg,
          front_glass, back_glass, frame, connector_type, junction_box,
          operating_temperature, storage_temperature, warranty_years, price_egp,
          supplier, availability, image_url, notes, created_at, updated_at
        ) VALUES (
          ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
          ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
          ?, ?, ?, ?, datetime('now'), datetime('now')
        )
        ON CONFLICT(product_id) DO UPDATE SET
          product_category = excluded.product_category,
          brand = excluded.brand,
          model = excluded.model,
          product_type = excluded.product_type,
          technology = excluded.technology,
          cell_type = excluded.cell_type,
          number_of_cells = excluded.number_of_cells,
          power_w = excluded.power_w,
          rated_power_kw = excluded.rated_power_kw,
          ac_voltage_v = excluded.ac_voltage_v,
          battery_voltage_v = excluded.battery_voltage_v,
          nominal_voltage_v = excluded.nominal_voltage_v,
          capacity_ah = excluded.capacity_ah,
          max_pv_open_circuit_voltage_v = excluded.max_pv_open_circuit_voltage_v,
          pv_mppt_voltage_range_v = excluded.pv_mppt_voltage_range_v,
          vmp_v = excluded.vmp_v,
          voc_v = excluded.voc_v,
          imp_a = excluded.imp_a,
          isc_a = excluded.isc_a,
          efficiency_percent = excluded.efficiency_percent,
          dimensions_mm = excluded.dimensions_mm,
          weight_kg = excluded.weight_kg,
          warranty_years = excluded.warranty_years,
          price_egp = excluded.price_egp,
          supplier = COALESCE(excluded.supplier, products.supplier),
          availability = excluded.availability,
          image_url = COALESCE(excluded.image_url, products.image_url),
          notes = excluded.notes,
          updated_at = datetime('now')
      `;
      bindParams = [
        body.product_id,
        body.product_category || "Solar Panels",
        body.brand,
        body.model,
        body.product_type || null,
        body.technology || null,
        body.cell_type || null,
        body.number_of_cells ?? null,
        body.power_w ?? null,
        body.rated_power_kw ?? null,
        body.surge_power_w ?? null,
        body.waveform || null,
        body.ac_voltage_v || null,
        body.ac_voltage_regulation || null,
        body.frequency_hz ?? null,
        body.peak_efficiency_percent ?? null,
        body.transfer_time_ms ?? null,
        body.battery_voltage_v ?? null,
        body.nominal_voltage_v ?? null,
        body.capacity_ah ?? null,
        body.nominal_energy_wh ?? null,
        body.max_output_power_kw ?? null,
        body.recommended_charge_voltage_v ?? null,
        body.recommended_charge_current_a ?? null,
        body.end_of_discharge_voltage_v ?? null,
        body.max_continuous_charge_current_a ?? null,
        body.max_continuous_discharge_current_a ?? null,
        body.cycle_life ?? null,
        body.communication || null,
        body.max_pv_open_circuit_voltage_v ?? null,
        body.max_pv_array_power_w ?? null,
        body.max_pv_input_current_a ?? null,
        body.pv_mppt_voltage_range_v || null,
        body.max_solar_charger_current_a ?? null,
        body.max_ac_charger_current_a ?? null,
        body.max_charge_current_a ?? null,
        body.vmp_v ?? null,
        body.voc_v ?? null,
        body.imp_a ?? null,
        body.isc_a ?? null,
        body.efficiency_percent ?? null,
        body.temperature_coefficient_pmax || null,
        body.temperature_coefficient_voc || null,
        body.temperature_coefficient_isc || null,
        body.max_system_voltage_v ?? null,
        body.maximum_series_fuse_a ?? null,
        body.dimensions_mm || null,
        body.machine_dimensions_w_h_d_mm || null,
        body.weight_kg ?? null,
        body.nw_kg ?? null,
        body.gw_kg ?? null,
        body.front_glass || null,
        body.back_glass || null,
        body.frame || null,
        body.connector_type || null,
        body.junction_box || null,
        body.operating_temperature || null,
        body.storage_temperature || null,
        body.warranty_years ?? null,
        body.price_egp ?? body.price ?? 0,
        body.supplier || null,
        body.availability || "Available",
        body.image_url || null,
        body.notes || null
      ];
    }
    await env.DB.prepare(query).bind(...bindParams).run();
    const authoritativeOwnerUid = existingRow?.owner_uid || body.owner_uid || null;
    const authoritativeSupplier = body.supplier || existingRow?.supplier || null;
    return successJson(
      {
        message: "Product created successfully",
        product_id: body.product_id,
        supplier: authoritativeSupplier,
        supplier_id: authoritativeSupplier,
        owner_uid: authoritativeOwnerUid
      },
      201,
      request
    );
  }
  if (method === "PUT" || method === "PATCH") {
    const authCheck = await authorizeProductWrite(request, env, { requireAdminOnly: false });
    if (!authCheck.allowed) {
      return json(
        {
          ok: false,
          success: false,
          error: {
            code: authCheck.code,
            message: authCheck.message
          }
        },
        authCheck.status,
        request
      );
    }
    if (!productId) return errorJson("Product ID required in path", 400, request);
    const existing = await findProductById(env.DB, productId, "*");
    if (!existing) return errorJson(`Product not found: ${productId}`, 404, request);
    const targetProductId = existing.product_id ? String(existing.product_id).trim() : "";
    if (!targetProductId) {
      return errorJson(`Product canonical product_id missing for: ${productId}`, 409, request);
    }
    if (authCheck.role === "supplier") {
      const existingOwnerUid = existing.owner_uid ? String(existing.owner_uid).trim() : null;
      if (!existingOwnerUid || existingOwnerUid !== authCheck.uid) {
        return json(
          {
            ok: false,
            success: false,
            error: {
              code: "PRODUCT_OWNERSHIP_FORBIDDEN",
              message: "\u063A\u064A\u0631 \u0645\u0635\u0631\u062D \u0644\u0643 \u0628\u062A\u0639\u062F\u064A\u0644 \u0647\u0630\u0627 \u0627\u0644\u0645\u0646\u062A\u062C \u0644\u0623\u0646\u0647 \u062A\u0627\u0628\u0639 \u0644\u0645\u0648\u0631\u062F \u0622\u062E\u0631 \u0623\u0648 \u063A\u064A\u0631 \u0645\u0631\u062A\u0628\u0637 \u0628\u0645\u0644\u0643\u064A\u062A\u0643."
            }
          },
          403,
          request
        );
      }
    }
    let rawBody;
    try {
      rawBody = await request.json();
    } catch {
      return errorJson("Invalid JSON payload in request body", 400, request);
    }
    const numericValidation = validateAndNormalizeD1ProductNumericFields(rawBody || {}, { isUpdate: true });
    if (!numericValidation.valid) {
      return json(
        {
          ok: false,
          success: false,
          field: numericValidation.field,
          error: {
            code: "INVALID_NUMERIC_VALUE",
            field: numericValidation.field,
            message: numericValidation.errorMessage
          },
          message: numericValidation.errorMessage
        },
        400,
        request
      );
    }
    const body = numericValidation.normalizedPayload;
    const toNonEmptyStringOrNull = /* @__PURE__ */ __name((val) => {
      if (val === void 0 || val === null) return null;
      const str = String(val).trim();
      return str.length > 0 ? str : null;
    }, "toNonEmptyStringOrNull");
    const brand = toNonEmptyStringOrNull(body.brand);
    const model = toNonEmptyStringOrNull(body.model ?? body.name);
    const productCategory = toNonEmptyStringOrNull(body.product_category ?? body.category);
    const productType = toNonEmptyStringOrNull(body.product_type ?? body.type);
    const technology = toNonEmptyStringOrNull(body.technology);
    const powerW = body.power_w !== void 0 ? body.power_w : body.power !== void 0 ? body.power : null;
    const ratedPowerKw = body.rated_power_kw !== void 0 ? body.rated_power_kw : null;
    const priceEgp = body.price_egp !== void 0 ? body.price_egp : body.price !== void 0 ? body.price : null;
    const efficiencyPercent = body.efficiency_percent !== void 0 ? body.efficiency_percent : body.efficiency !== void 0 ? body.efficiency : null;
    const warrantyYears = body.warranty_years !== void 0 ? body.warranty_years : body.warranty !== void 0 ? body.warranty : null;
    const dimensionsMm = toNonEmptyStringOrNull(body.dimensions_mm);
    const weightKg = body.weight_kg !== void 0 ? body.weight_kg : body.weight !== void 0 ? body.weight : null;
    const notes = toNonEmptyStringOrNull(body.notes ?? body.description);
    const imageUrl = toNonEmptyStringOrNull(body.image_url ?? body.image);
    let availability = null;
    const explicitAvailability = toNonEmptyStringOrNull(body.availability);
    const explicitStatus = toNonEmptyStringOrNull(body.status)?.toLowerCase();
    if (explicitAvailability) {
      availability = explicitAvailability;
    } else if (explicitStatus === "out_of_stock") {
      availability = "Out of Stock";
    } else if (explicitStatus === "limited") {
      availability = "Limited";
    } else if (explicitStatus === "available") {
      availability = "Available";
    }
    const vmpV = body.vmp_v !== void 0 ? body.vmp_v : null;
    const impA = body.imp_a !== void 0 ? body.imp_a : null;
    const vocV = body.voc_v !== void 0 ? body.voc_v : null;
    const iscA = body.isc_a !== void 0 ? body.isc_a : null;
    const acVoltageV = toNonEmptyStringOrNull(body.ac_voltage_v);
    const nominalVoltageV = body.nominal_voltage_v !== void 0 ? body.nominal_voltage_v : null;
    const batteryVoltageV = body.battery_voltage_v !== void 0 ? body.battery_voltage_v : null;
    const capacityAh = body.capacity_ah !== void 0 ? body.capacity_ah : null;
    const maxPvVoc = body.max_pv_open_circuit_voltage_v !== void 0 ? body.max_pv_open_circuit_voltage_v : null;
    const pvMpptRangeV = toNonEmptyStringOrNull(body.pv_mppt_voltage_range_v);
    const supplier = authCheck.role === "supplier" ? authCheck.uid : toNonEmptyStringOrNull(body.supplier ?? body.supplier_id) ?? null;
    await env.DB.prepare(
      `UPDATE products SET 
        brand = COALESCE(?, brand),
        model = COALESCE(?, model),
        product_category = COALESCE(?, product_category),
        product_type = COALESCE(?, product_type),
        technology = COALESCE(?, technology),
        power_w = COALESCE(?, power_w),
        rated_power_kw = COALESCE(?, rated_power_kw),
        price_egp = COALESCE(?, price_egp),
        efficiency_percent = COALESCE(?, efficiency_percent),
        warranty_years = COALESCE(?, warranty_years),
        dimensions_mm = COALESCE(?, dimensions_mm),
        weight_kg = COALESCE(?, weight_kg),
        notes = COALESCE(?, notes),
        image_url = COALESCE(?, image_url),
        availability = COALESCE(?, availability),
        vmp_v = COALESCE(?, vmp_v),
        imp_a = COALESCE(?, imp_a),
        voc_v = COALESCE(?, voc_v),
        isc_a = COALESCE(?, isc_a),
        ac_voltage_v = COALESCE(?, ac_voltage_v),
        nominal_voltage_v = COALESCE(?, nominal_voltage_v),
        battery_voltage_v = COALESCE(?, battery_voltage_v),
        capacity_ah = COALESCE(?, capacity_ah),
        max_pv_open_circuit_voltage_v = COALESCE(?, max_pv_open_circuit_voltage_v),
        pv_mppt_voltage_range_v = COALESCE(?, pv_mppt_voltage_range_v),
        supplier = COALESCE(?, supplier),
        updated_at = datetime('now')
      WHERE product_id = ?`
    ).bind(
      brand,
      model,
      productCategory,
      productType,
      technology,
      powerW,
      ratedPowerKw,
      priceEgp,
      efficiencyPercent,
      warrantyYears,
      dimensionsMm,
      weightKg,
      notes,
      imageUrl,
      availability,
      vmpV,
      impA,
      vocV,
      iscA,
      acVoltageV,
      nominalVoltageV,
      batteryVoltageV,
      capacityAh,
      maxPvVoc,
      pvMpptRangeV,
      supplier,
      targetProductId
    ).run();
    const updatedRow = await env.DB.prepare("SELECT * FROM products WHERE product_id = ?").bind(targetProductId).first();
    const authoritativeSupplier = updatedRow?.supplier ?? supplier ?? existing.supplier ?? null;
    return successJson(
      {
        message: "Product updated successfully",
        product_id: targetProductId,
        owner_uid: updatedRow?.owner_uid || existing.owner_uid || null,
        supplier: authoritativeSupplier,
        supplier_id: authoritativeSupplier,
        product: updatedRow || null
      },
      200,
      request
    );
  }
  if (method === "DELETE") {
    const isBulkDelete = !productId || productId === "all";
    const authCheck = await authorizeProductWrite(request, env, { requireAdminOnly: isBulkDelete });
    if (!authCheck.allowed) {
      return json(
        {
          ok: false,
          success: false,
          error: {
            code: authCheck.code,
            message: authCheck.message
          }
        },
        authCheck.status,
        request
      );
    }
    if (isBulkDelete) {
      try {
        await env.DB.prepare("DELETE FROM products").run();
        return successJson({ message: "All products deleted successfully", statement: "DELETE FROM products;" }, 200, request);
      } catch (err) {
        return errorJson(`Failed to delete all products: ${err?.message || err}`, 500, request);
      }
    }
    const existing = await findProductById(env.DB, productId, "*");
    if (!existing) return errorJson(`Product not found: ${productId}`, 404, request);
    const targetProductId = existing.product_id ? String(existing.product_id).trim() : "";
    if (!targetProductId) {
      return errorJson(`Product canonical product_id missing for: ${productId}`, 409, request);
    }
    if (authCheck.role === "supplier") {
      const existingOwnerUid = existing.owner_uid ? String(existing.owner_uid).trim() : null;
      if (!existingOwnerUid || existingOwnerUid !== authCheck.uid) {
        return json(
          {
            ok: false,
            success: false,
            error: {
              code: "PRODUCT_OWNERSHIP_FORBIDDEN",
              message: "\u063A\u064A\u0631 \u0645\u0635\u0631\u062D \u0644\u0643 \u0628\u062D\u0630\u0641 \u0647\u0630\u0627 \u0627\u0644\u0645\u0646\u062A\u062C \u0644\u0623\u0646\u0647 \u062A\u0627\u0628\u0639 \u0644\u0645\u0648\u0631\u062F \u0622\u062E\u0631 \u0623\u0648 \u063A\u064A\u0631 \u0645\u0631\u062A\u0628\u0637 \u0628\u0645\u0644\u0643\u064A\u062A\u0643."
            }
          },
          403,
          request
        );
      }
    }
    let reviewRefs = 0;
    let quotationItemRefs = 0;
    try {
      const rCount = await env.DB.prepare("SELECT COUNT(*) AS cnt FROM product_reviews WHERE product_id = ?").bind(targetProductId).first();
      reviewRefs = Number(rCount?.cnt ?? 0);
    } catch {
    }
    try {
      const qCount = await env.DB.prepare("SELECT COUNT(*) AS cnt FROM quotation_items WHERE product_id = ?").bind(targetProductId).first();
      quotationItemRefs = Number(qCount?.cnt ?? 0);
    } catch {
    }
    let deleteRes;
    try {
      deleteRes = await env.DB.prepare("DELETE FROM products WHERE product_id = ?").bind(targetProductId).run();
    } catch (delErr) {
      const errMsg = String(delErr?.message || delErr);
      if (/foreign key/i.test(errMsg)) {
        return json(
          {
            ok: false,
            success: false,
            error: {
              code: "PRODUCT_HAS_REFERENCES",
              message: "\u062A\u0639\u0630\u0631 \u062D\u0630\u0641 \u0627\u0644\u0645\u0646\u062A\u062C \u0644\u0623\u0646\u0647 \u0645\u0631\u062A\u0628\u0637 \u0628\u0639\u0631\u0648\u0636 \u0623\u0633\u0639\u0627\u0631 \u0623\u0648 \u062A\u0642\u064A\u064A\u0645\u0627\u062A \u0642\u0627\u0626\u0645\u0629."
            },
            references: {
              product_reviews: reviewRefs,
              quotation_items: quotationItemRefs
            }
          },
          409,
          request
        );
      }
      return errorJson(`Failed to delete product: ${errMsg}`, 500, request);
    }
    const changes = Number(deleteRes?.meta?.changes ?? 1);
    if (changes === 0) {
      return errorJson(`Product not found: ${targetProductId}`, 404, request);
    }
    return successJson(
      {
        message: "Product deleted successfully",
        deleted: true,
        product_id: targetProductId,
        deleted_count: changes,
        references: {
          product_reviews: reviewRefs,
          quotation_items: quotationItemRefs
        }
      },
      200,
      request
    );
  }
  return errorJson(`Method ${method} not allowed for /products`, 405, request);
}
__name(handleProducts, "handleProducts");
async function handleCustomers(request, env, path, method) {
  const parts = path.split("/").filter(Boolean);
  const customerId = parts[1];
  if (method === "GET") {
    const authResult = await authenticateUser(request, env);
    if (!authResult.allowed || !authResult.user) {
      return json({ ok: false, success: false, error: authResult.message }, authResult.status, request);
    }
    if (customerId) {
      if (authResult.user.role !== "admin" && authResult.user.uid !== customerId) {
        return json(
          {
            ok: false,
            success: false,
            error: { code: "FORBIDDEN", message: "\u063A\u064A\u0631 \u0645\u0635\u0631\u062D \u0644\u0643 \u0628\u0627\u0644\u0627\u0637\u0644\u0627\u0639 \u0639\u0644\u0649 \u0628\u064A\u0627\u0646\u0627\u062A \u0639\u0645\u064A\u0644 \u0622\u062E\u0631." }
          },
          403,
          request
        );
      }
      const row = await env.DB.prepare("SELECT * FROM customers WHERE id = ? OR user_id = ?").bind(customerId, customerId).first();
      if (!row) return errorJson(`Customer not found: ${customerId}`, 404, request);
      return successJson({ customer: row }, 200, request);
    }
    if (authResult.user.role !== "admin") {
      return json(
        {
          ok: false,
          success: false,
          error: { code: "ADMIN_REQUIRED", message: "\u0633\u0631\u062F \u0628\u064A\u0627\u0646\u0627\u062A \u062C\u0645\u064A\u0639 \u0627\u0644\u0639\u0645\u0644\u0627\u0621 \u0645\u062A\u0627\u062D \u0644\u0644\u0625\u062F\u0627\u0631\u0629 \u0641\u0642\u0637." }
        },
        403,
        request
      );
    }
    const { results } = await env.DB.prepare("SELECT * FROM customers ORDER BY created_at DESC LIMIT 500").all();
    return successJson({ count: results.length, customers: results }, 200, request);
  }
  if (method === "POST") {
    let body;
    try {
      body = await request.json();
    } catch {
      return errorJson("Invalid JSON payload in request body", 400, request);
    }
    if (!body.phone_number) {
      return errorJson("Missing required field: phone_number", 400, request);
    }
    const authUser = await optionalAuthenticateUser(request, env);
    const id = body.id || body.uid || (authUser ? authUser.uid : generateId("cust"));
    const userId = authUser ? authUser.uid : body.user_id || body.userId || null;
    if (authUser && authUser.role !== "admin" && id !== authUser.uid && userId !== authUser.uid) {
      return json(
        {
          ok: false,
          success: false,
          error: { code: "FORBIDDEN", message: "\u0644\u0627 \u064A\u0645\u0643\u0646\u0643 \u0625\u0646\u0634\u0627\u0621 \u0633\u062C\u0644 \u0639\u0645\u064A\u0644 \u0628\u0645\u0639\u0631\u0651\u0641 \u0645\u0633\u062A\u062E\u062F\u0645 \u0622\u062E\u0631." }
        },
        403,
        request
      );
    }
    const fullName = body.full_name || body.fullName || "\u0639\u0645\u064A\u0644 \u0625\u064A\u0646\u0631\u062C\u0648";
    const phoneNumber = body.phone_number || body.phoneNumber;
    const normalizedPhone = body.normalized_phone_number || body.normalizedPhoneNumber || phoneNumber.replace(/[^0-9]/g, "");
    const email = body.email || (authUser ? authUser.email : null);
    const governorate = body.governorate || "\u0627\u0644\u0642\u0627\u0647\u0631\u0629";
    const authProvider = body.auth_provider || body.authProvider || (authUser ? "firebase" : "phone");
    const legacyId = body.legacy_customer_id || body.legacyCustomerId || null;
    const existing = await env.DB.prepare("SELECT id FROM customers WHERE id = ?").bind(id).first();
    if (existing) {
      await env.DB.prepare(
        `UPDATE customers SET 
          full_name = ?, phone_number = ?, normalized_phone_number = ?,
          email = ?, governorate = ?, auth_provider = ?, last_login_at = datetime('now'),
          updated_at = datetime('now')
        WHERE id = ?`
      ).bind(fullName, phoneNumber, normalizedPhone, email, governorate, authProvider, id).run();
      return successJson({ message: "Customer updated successfully", customer_id: id }, 200, request);
    }
    await env.DB.prepare(
      `INSERT INTO customers (
        id, user_id, full_name, phone_number, normalized_phone_number,
        email, governorate, auth_provider, legacy_customer_id, created_at, updated_at, last_login_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'), datetime('now'))`
    ).bind(id, userId, fullName, phoneNumber, normalizedPhone, email, governorate, authProvider, legacyId).run();
    return successJson({ message: "Customer created successfully", customer_id: id }, 201, request);
  }
  if (method === "PUT") {
    if (!customerId) return errorJson("Customer ID required in path", 400, request);
    const authResult = await authenticateUser(request, env);
    if (!authResult.allowed || !authResult.user) {
      return json({ ok: false, success: false, error: authResult.message }, authResult.status, request);
    }
    if (authResult.user.role !== "admin" && authResult.user.uid !== customerId) {
      return json(
        {
          ok: false,
          success: false,
          error: { code: "FORBIDDEN", message: "\u063A\u064A\u0631 \u0645\u0635\u0631\u062D \u0644\u0643 \u0628\u062A\u0639\u062F\u064A\u0644 \u0628\u064A\u0627\u0646\u0627\u062A \u0639\u0645\u064A\u0644 \u0622\u062E\u0631." }
        },
        403,
        request
      );
    }
    let body;
    try {
      body = await request.json();
    } catch {
      return errorJson("Invalid JSON payload in request body", 400, request);
    }
    const existing = await env.DB.prepare("SELECT id FROM customers WHERE id = ?").bind(customerId).first();
    if (!existing) return errorJson(`Customer not found: ${customerId}`, 404, request);
    await env.DB.prepare(
      `UPDATE customers SET
        full_name = COALESCE(?, full_name),
        phone_number = COALESCE(?, phone_number),
        normalized_phone_number = COALESCE(?, normalized_phone_number),
        email = COALESCE(?, email),
        governorate = COALESCE(?, governorate),
        updated_at = datetime('now')
      WHERE id = ?`
    ).bind(
      body.full_name || body.fullName || null,
      body.phone_number || body.phoneNumber || null,
      body.normalized_phone_number || body.normalizedPhoneNumber || null,
      body.email || null,
      body.governorate || null,
      customerId
    ).run();
    return successJson({ message: "Customer updated successfully", customer_id: customerId }, 200, request);
  }
  if (method === "DELETE") {
    if (!customerId) return errorJson("Customer ID required in path", 400, request);
    const authResult = await authenticateUser(request, env);
    const adminCheck = requireAdmin(authResult);
    if (!adminCheck.allowed) return adminCheck.response;
    const existing = await env.DB.prepare("SELECT id FROM customers WHERE id = ?").bind(customerId).first();
    if (!existing) return errorJson(`Customer not found: ${customerId}`, 404, request);
    await env.DB.prepare("DELETE FROM customers WHERE id = ?").bind(customerId).run();
    return successJson({ message: "Customer deleted successfully", customer_id: customerId }, 200, request);
  }
  return errorJson(`Method ${method} not allowed for /customers`, 405, request);
}
__name(handleCustomers, "handleCustomers");
async function handleUsers(request, env, path, method) {
  const parts = path.split("/").filter(Boolean);
  const userId = parts[1];
  const url = new URL(request.url);
  if (method === "GET") {
    const authResult = await authenticateUser(request, env);
    if (!authResult.allowed || !authResult.user) {
      return json({ ok: false, success: false, error: authResult.message }, authResult.status, request);
    }
    if (userId) {
      if (authResult.user.role !== "admin" && authResult.user.uid !== userId) {
        return json(
          {
            ok: false,
            success: false,
            error: { code: "FORBIDDEN", message: "\u063A\u064A\u0631 \u0645\u0635\u0631\u062D \u0644\u0643 \u0628\u0642\u0631\u0627\u0621\u0629 \u0628\u064A\u0627\u0646\u0627\u062A \u0645\u0633\u062A\u062E\u062F\u0645 \u0622\u062E\u0631." }
          },
          403,
          request
        );
      }
      const user = await env.DB.prepare(
        "SELECT id, email, name, name_ar, type, company, phone, governorate, location, avatar, profile_image, verified, rejected, created_at, updated_at FROM users WHERE id = ?"
      ).bind(userId).first();
      if (!user) return errorJson(`User not found: ${userId}`, 404, request);
      return successJson({ user }, 200, request);
    }
    if (authResult.user.role !== "admin") {
      return json(
        {
          ok: false,
          success: false,
          error: { code: "ADMIN_REQUIRED", message: "\u0633\u0631\u062F \u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645\u064A\u0646 \u0645\u062A\u0627\u062D \u0644\u0644\u0625\u062F\u0627\u0631\u0629 \u0641\u0642\u0637." }
        },
        403,
        request
      );
    }
    const typeFilter = url.searchParams.get("type");
    const verifiedFilter = url.searchParams.get("verified");
    const limit = Math.min(parseInt(url.searchParams.get("limit") || "100", 10), 500);
    let query = "SELECT id, email, name, name_ar, type, company, phone, governorate, location, avatar, profile_image, verified, rejected, created_at, updated_at FROM users WHERE 1=1";
    const params = [];
    if (typeFilter) {
      query += " AND type = ?";
      params.push(typeFilter);
    }
    if (verifiedFilter !== null) {
      query += " AND verified = ?";
      params.push(verifiedFilter === "true" || verifiedFilter === "1" ? 1 : 0);
    }
    query += " ORDER BY created_at DESC LIMIT ?";
    params.push(limit);
    const stmt = env.DB.prepare(query);
    const { results } = await stmt.bind(...params).all();
    return successJson({ count: results.length, users: results }, 200, request);
  }
  if (method === "POST") {
    let body;
    try {
      body = await request.json();
    } catch {
      return errorJson("Invalid JSON payload in request body", 400, request);
    }
    if (!body.name) {
      return errorJson("Missing required field: 'name'", 400, request);
    }
    const authResult = await authenticateUser(request, env);
    if (!authResult.allowed || !authResult.user) {
      return json({ ok: false, success: false, error: authResult.message }, authResult.status, request);
    }
    const id = body.id || body.uid || authResult.user.uid;
    if (authResult.user.role !== "admin" && id !== authResult.user.uid) {
      return json(
        {
          ok: false,
          success: false,
          error: { code: "FORBIDDEN", message: "\u0644\u0627 \u064A\u0645\u0643\u0646\u0643 \u0625\u0646\u0634\u0627\u0621 \u062D\u0633\u0627\u0628 \u0628\u0645\u0639\u0631\u0651\u0641 \u0645\u0633\u062A\u062E\u062F\u0645 \u0622\u062E\u0631." }
        },
        403,
        request
      );
    }
    let type = body.type || "customer";
    if (authResult.user.role !== "admin" && type === "admin") {
      type = "customer";
    }
    const email = body.email ? body.email.toLowerCase().trim() : authResult.user.email;
    if (email) {
      const emailConflict = await env.DB.prepare("SELECT id FROM users WHERE email = ? AND id != ?").bind(email, id).first();
      if (emailConflict) {
        return errorJson(`A user with email '${email}' already exists`, 409, request);
      }
    }
    const existingUser = await env.DB.prepare("SELECT id FROM users WHERE id = ?").bind(id).first();
    if (existingUser) {
      return errorJson(`User with ID '${id}' already exists`, 409, request);
    }
    const verified = authResult.user.role === "admin" ? body.verified ? 1 : 0 : 0;
    const rejected = authResult.user.role === "admin" ? body.rejected ? 1 : 0 : 0;
    await env.DB.prepare(
      `INSERT INTO users (
        id, email, password_hash, name, name_ar, type, company, phone,
        governorate, location, avatar, profile_image, verified, rejected,
        created_at, updated_at
      ) VALUES (
        ?, ?, ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?, ?,
        datetime('now'), datetime('now')
      )`
    ).bind(
      id,
      email,
      body.password_hash || null,
      body.name,
      body.name_ar || body.nameAr || null,
      type,
      body.company || null,
      body.phone || null,
      body.governorate || "\u0627\u0644\u0642\u0627\u0647\u0631\u0629",
      body.location || "Cairo, Egypt",
      body.avatar || null,
      body.profile_image || body.profileImage || null,
      verified,
      rejected
    ).run();
    return successJson({ message: "User created successfully", user_id: id }, 201, request);
  }
  if (method === "PUT") {
    if (!userId) return errorJson("User ID required in path", 400, request);
    const authResult = await authenticateUser(request, env);
    if (!authResult.allowed || !authResult.user) {
      return json({ ok: false, success: false, error: authResult.message }, authResult.status, request);
    }
    if (authResult.user.role !== "admin" && authResult.user.uid !== userId) {
      return json(
        {
          ok: false,
          success: false,
          error: { code: "FORBIDDEN", message: "\u063A\u064A\u0631 \u0645\u0635\u0631\u062D \u0644\u0643 \u0628\u062A\u0639\u062F\u064A\u0644 \u0628\u064A\u0627\u0646\u0627\u062A \u0645\u0633\u062A\u062E\u062F\u0645 \u0622\u062E\u0631." }
        },
        403,
        request
      );
    }
    let body;
    try {
      body = await request.json();
    } catch {
      return errorJson("Invalid JSON payload in request body", 400, request);
    }
    const existing = await env.DB.prepare("SELECT id FROM users WHERE id = ?").bind(userId).first();
    if (!existing) return errorJson(`User not found: ${userId}`, 404, request);
    if (body.email) {
      const email = body.email.toLowerCase().trim();
      const conflict = await env.DB.prepare("SELECT id FROM users WHERE email = ? AND id != ?").bind(email, userId).first();
      if (conflict) {
        return errorJson(`Email '${email}' is already in use by another account`, 409, request);
      }
    }
    const isAdminCaller = authResult.user.role === "admin";
    const verifiedParam = isAdminCaller && body.verified !== void 0 ? body.verified ? 1 : 0 : null;
    const rejectedParam = isAdminCaller && body.rejected !== void 0 ? body.rejected ? 1 : 0 : null;
    const typeParam = isAdminCaller && body.type ? body.type : null;
    await env.DB.prepare(
      `UPDATE users SET
        name = COALESCE(?, name),
        name_ar = COALESCE(?, name_ar),
        email = COALESCE(?, email),
        phone = COALESCE(?, phone),
        company = COALESCE(?, company),
        governorate = COALESCE(?, governorate),
        location = COALESCE(?, location),
        avatar = COALESCE(?, avatar),
        profile_image = COALESCE(?, profile_image),
        type = COALESCE(?, type),
        verified = CASE WHEN ? IS NOT NULL THEN ? ELSE verified END,
        rejected = CASE WHEN ? IS NOT NULL THEN ? ELSE rejected END,
        updated_at = datetime('now')
      WHERE id = ?`
    ).bind(
      body.name || null,
      body.name_ar || body.nameAr || null,
      body.email ? body.email.toLowerCase().trim() : null,
      body.phone || null,
      body.company || null,
      body.governorate || null,
      body.location || null,
      body.avatar || null,
      body.profile_image || body.profileImage || null,
      typeParam,
      verifiedParam,
      verifiedParam,
      rejectedParam,
      rejectedParam,
      userId
    ).run();
    return successJson({ message: "User updated successfully", user_id: userId }, 200, request);
  }
  if (method === "DELETE") {
    if (!userId) return errorJson("User ID required in path", 400, request);
    const authResult = await authenticateUser(request, env);
    const adminCheck = requireAdmin(authResult);
    if (!adminCheck.allowed) return adminCheck.response;
    const existing = await env.DB.prepare("SELECT id FROM users WHERE id = ?").bind(userId).first();
    if (!existing) return errorJson(`User not found: ${userId}`, 404, request);
    await env.DB.prepare("DELETE FROM users WHERE id = ?").bind(userId).run();
    return successJson({ message: "User deleted successfully", user_id: userId }, 200, request);
  }
  return errorJson(`Method ${method} not allowed for /users`, 405, request);
}
__name(handleUsers, "handleUsers");
async function handleSuppliers(request, env, path, method) {
  const parts = path.split("/").filter(Boolean);
  const supplierId = parts[1];
  const url = new URL(request.url);
  if (method === "GET") {
    if (supplierId) {
      const supplier = await env.DB.prepare("SELECT * FROM suppliers WHERE id = ?").bind(supplierId).first();
      if (!supplier) return errorJson(`Supplier not found: ${supplierId}`, 404, request);
      return successJson({ supplier }, 200, request);
    }
    const verifiedOnly = url.searchParams.get("verified");
    const location = url.searchParams.get("location");
    let query = "SELECT * FROM suppliers WHERE 1=1";
    const params = [];
    if (verifiedOnly !== null) {
      query += " AND verified = ?";
      params.push(verifiedOnly === "true" || verifiedOnly === "1" ? 1 : 0);
    }
    if (location) {
      query += " AND location LIKE ?";
      params.push(`%${location}%`);
    }
    query += " ORDER BY verified DESC, rating DESC, total_sales DESC";
    const { results } = await env.DB.prepare(query).bind(...params).all();
    return successJson({ count: results.length, suppliers: results }, 200, request);
  }
  if (method === "POST") {
    const authResult = await authenticateUser(request, env);
    if (!authResult.allowed || !authResult.user) {
      return json({ ok: false, success: false, error: authResult.message }, authResult.status, request);
    }
    let body;
    try {
      body = await request.json();
    } catch {
      return errorJson("Invalid JSON payload in request body", 400, request);
    }
    if (!body.name || !body.phone || !body.location) {
      return errorJson("Missing required fields: 'name', 'phone', and 'location'", 400, request);
    }
    const id = body.id || authResult.user.uid;
    const userId = body.user_id || body.userId || authResult.user.uid;
    if (authResult.user.role !== "admin" && id !== authResult.user.uid && userId !== authResult.user.uid) {
      return json(
        {
          ok: false,
          success: false,
          error: { code: "FORBIDDEN", message: "\u0644\u0627 \u064A\u0645\u0643\u0646\u0643 \u0625\u0646\u0634\u0627\u0621 \u0645\u0644\u0641 \u0645\u0648\u0631\u062F \u0644\u0645\u0639\u0631\u0651\u0641 \u0645\u0633\u062A\u062E\u062F\u0645 \u0622\u062E\u0631." }
        },
        403,
        request
      );
    }
    const existing = await env.DB.prepare("SELECT id FROM suppliers WHERE id = ?").bind(id).first();
    if (existing) {
      return errorJson(`Supplier with ID '${id}' already exists`, 409, request);
    }
    const verified = authResult.user.role === "admin" ? body.verified ? 1 : 0 : 0;
    const rejected = authResult.user.role === "admin" ? body.rejected ? 1 : 0 : 0;
    await env.DB.prepare(
      `INSERT INTO suppliers (
        id, user_id, name, name_ar, phone, email, location, price,
        rating, total_sales, verified, rejected, avatar, profile_image,
        created_at, updated_at
      ) VALUES (
        ?, ?, ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?, ?,
        datetime('now'), datetime('now')
      )`
    ).bind(
      id,
      userId,
      body.name,
      body.name_ar || body.nameAr || null,
      body.phone,
      body.email || authResult.user.email || null,
      body.location,
      typeof body.price === "number" ? body.price : 0,
      typeof body.rating === "number" ? body.rating : 0,
      typeof body.total_sales === "number" ? body.total_sales : body.totalSales || 0,
      verified,
      rejected,
      body.avatar || null,
      body.profile_image || body.profileImage || null
    ).run();
    return successJson({ message: "Supplier created successfully", supplier_id: id }, 201, request);
  }
  if (method === "PUT") {
    if (!supplierId) return errorJson("Supplier ID required in path", 400, request);
    const authResult = await authenticateUser(request, env);
    if (!authResult.allowed || !authResult.user) {
      return json({ ok: false, success: false, error: authResult.message }, authResult.status, request);
    }
    const existing = await env.DB.prepare("SELECT * FROM suppliers WHERE id = ?").bind(supplierId).first();
    if (!existing) return errorJson(`Supplier not found: ${supplierId}`, 404, request);
    if (authResult.user.role !== "admin" && existing.id !== authResult.user.uid && existing.user_id !== authResult.user.uid) {
      return json(
        {
          ok: false,
          success: false,
          error: { code: "FORBIDDEN", message: "\u063A\u064A\u0631 \u0645\u0635\u0631\u062D \u0644\u0643 \u0628\u062A\u0639\u062F\u064A\u0644 \u0645\u0644\u0641 \u0645\u0648\u0631\u062F \u0622\u062E\u0631." }
        },
        403,
        request
      );
    }
    let body;
    try {
      body = await request.json();
    } catch {
      return errorJson("Invalid JSON payload in request body", 400, request);
    }
    const isAdminCaller = authResult.user.role === "admin";
    const verifiedParam = isAdminCaller && body.verified !== void 0 ? body.verified ? 1 : 0 : null;
    const rejectedParam = isAdminCaller && body.rejected !== void 0 ? body.rejected ? 1 : 0 : null;
    await env.DB.prepare(
      `UPDATE suppliers SET
        name = COALESCE(?, name),
        name_ar = COALESCE(?, name_ar),
        phone = COALESCE(?, phone),
        email = COALESCE(?, email),
        location = COALESCE(?, location),
        price = COALESCE(?, price),
        rating = COALESCE(?, rating),
        total_sales = COALESCE(?, total_sales),
        verified = CASE WHEN ? IS NOT NULL THEN ? ELSE verified END,
        rejected = CASE WHEN ? IS NOT NULL THEN ? ELSE rejected END,
        avatar = COALESCE(?, avatar),
        profile_image = COALESCE(?, profile_image),
        updated_at = datetime('now')
      WHERE id = ?`
    ).bind(
      body.name || null,
      body.name_ar || body.nameAr || null,
      body.phone || null,
      body.email || null,
      body.location || null,
      typeof body.price === "number" ? body.price : null,
      typeof body.rating === "number" ? body.rating : null,
      typeof body.total_sales === "number" ? body.total_sales : body.totalSales !== void 0 ? body.totalSales : null,
      verifiedParam,
      verifiedParam,
      rejectedParam,
      rejectedParam,
      body.avatar || null,
      body.profile_image || body.profileImage || null,
      supplierId
    ).run();
    return successJson({ message: "Supplier updated successfully", supplier_id: supplierId }, 200, request);
  }
  if (method === "DELETE") {
    if (!supplierId) return errorJson("Supplier ID required in path", 400, request);
    const authResult = await authenticateUser(request, env);
    const adminCheck = requireAdmin(authResult);
    if (!adminCheck.allowed) return adminCheck.response;
    const existing = await env.DB.prepare("SELECT id FROM suppliers WHERE id = ?").bind(supplierId).first();
    if (!existing) return errorJson(`Supplier not found: ${supplierId}`, 404, request);
    await env.DB.prepare("DELETE FROM suppliers WHERE id = ?").bind(supplierId).run();
    return successJson({ message: "Supplier deleted successfully", supplier_id: supplierId }, 200, request);
  }
  return errorJson(`Method ${method} not allowed for /suppliers`, 405, request);
}
__name(handleSuppliers, "handleSuppliers");
async function handleSolarRequests(request, env, path, method) {
  const parts = path.split("/").filter(Boolean);
  const reqIdentifier = parts[1];
  const url = new URL(request.url);
  if (method === "GET") {
    const authResult = await authenticateUser(request, env);
    if (!authResult.allowed || !authResult.user) {
      return json({ ok: false, success: false, error: authResult.message }, authResult.status, request);
    }
    if (reqIdentifier) {
      const row = await env.DB.prepare(
        "SELECT * FROM solar_requests WHERE id = ? OR request_id = ?"
      ).bind(reqIdentifier, reqIdentifier).first();
      if (!row) return errorJson(`Solar request not found: ${reqIdentifier}`, 404, request);
      if (authResult.user.role === "customer" && row.customer_id !== authResult.user.uid && row.customer_phone !== authResult.user.claims.phone_number) {
        return json(
          {
            ok: false,
            success: false,
            error: { code: "FORBIDDEN", message: "\u063A\u064A\u0631 \u0645\u0635\u0631\u062D \u0644\u0643 \u0628\u0627\u0644\u0627\u0637\u0644\u0627\u0639 \u0639\u0644\u0649 \u0647\u0630\u0627 \u0627\u0644\u0637\u0644\u0628." }
          },
          403,
          request
        );
      }
      return successJson({ solar_request: row }, 200, request);
    }
    const customerId = url.searchParams.get("customer_id") || url.searchParams.get("customerId");
    const customerPhone = url.searchParams.get("customer_phone") || url.searchParams.get("phone");
    const status = url.searchParams.get("status");
    const systemType = url.searchParams.get("system_type");
    const limit = Math.min(parseInt(url.searchParams.get("limit") || "100", 10), 500);
    let query = "SELECT * FROM solar_requests WHERE 1=1";
    const params = [];
    if (authResult.user.role === "customer") {
      query += " AND customer_id = ?";
      params.push(authResult.user.uid);
    } else {
      if (customerId) {
        query += " AND customer_id = ?";
        params.push(customerId);
      }
      if (customerPhone) {
        query += " AND customer_phone = ?";
        params.push(customerPhone);
      }
    }
    if (status) {
      query += " AND status = ?";
      params.push(status);
    }
    if (systemType) {
      query += " AND system_type = ?";
      params.push(systemType);
    }
    query += " ORDER BY created_at DESC LIMIT ?";
    params.push(limit);
    const { results } = await env.DB.prepare(query).bind(...params).all();
    return successJson({ count: results.length, solar_requests: results }, 200, request);
  }
  if (method === "POST") {
    let body;
    try {
      body = await request.json();
    } catch {
      return errorJson("Invalid JSON payload in request body", 400, request);
    }
    if (!body.customer_name && !body.customerName) {
      return errorJson("Missing required field: 'customer_name'", 400, request);
    }
    if (!body.customer_phone && !body.customerPhone) {
      return errorJson("Missing required field: 'customer_phone'", 400, request);
    }
    const systemType = body.system_type || body.systemType || "hybrid";
    const validSystemTypes = ["on-grid", "off-grid", "hybrid", "pump"];
    if (!validSystemTypes.includes(systemType)) {
      return errorJson(`Invalid 'system_type'. Allowed: ${validSystemTypes.join(", ")}`, 400, request);
    }
    const tier = body.tier || "recommended";
    const validTiers = ["budget", "recommended", "premium"];
    if (!validTiers.includes(tier)) {
      return errorJson(`Invalid 'tier'. Allowed: ${validTiers.join(", ")}`, 400, request);
    }
    const authUser = await optionalAuthenticateUser(request, env);
    const id = body.id || generateId("req");
    const requestId = body.request_id || body.requestId || `ENJ-${(/* @__PURE__ */ new Date()).toISOString().slice(0, 10).replace(/-/g, "")}-${Math.floor(1e3 + Math.random() * 9e3)}`;
    const existing = await env.DB.prepare("SELECT id FROM solar_requests WHERE request_id = ?").bind(requestId).first();
    if (existing) {
      return errorJson(`Solar request with request_id '${requestId}' already exists`, 409, request);
    }
    const customerId = authUser ? authUser.uid : body.customer_id || body.customerId || null;
    const inputsJson = typeof body.inputs === "object" ? JSON.stringify(body.inputs) : body.inputs_json || "{}";
    const outputsJson = typeof body.calculatedOutputs === "object" ? JSON.stringify(body.calculatedOutputs) : body.calculated_outputs_json || "{}";
    await env.DB.prepare(
      `INSERT INTO solar_requests (
        id, request_id, customer_id, customer_name, customer_phone,
        governorate, location, system_type, tier, system_size_kw, estimated_cost,
        inputs_json, calculated_outputs_json, status, notes, admin_notes, supplier_contacted,
        created_at, updated_at
      ) VALUES (
        ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?, ?,
        datetime('now'), datetime('now')
      )`
    ).bind(
      id,
      requestId,
      customerId,
      body.customer_name || body.customerName,
      body.customer_phone || body.customerPhone,
      body.governorate || "\u0627\u0644\u0642\u0627\u0647\u0631\u0629",
      body.location || "\u0645\u0635\u0631",
      systemType,
      tier,
      typeof body.system_size_kw === "number" ? body.system_size_kw : body.calculatedOutputs?.systemSizeKw || 0,
      typeof body.estimated_cost === "number" ? body.estimated_cost : body.calculatedOutputs?.estimatedCost || 0,
      inputsJson,
      outputsJson,
      body.status || "pending",
      body.notes || null,
      body.admin_notes || body.adminNotes || null,
      body.supplier_contacted || body.supplierContacted || null
    ).run();
    return successJson({ message: "Solar request created successfully", id, request_id: requestId }, 201, request);
  }
  if (method === "PUT") {
    if (!reqIdentifier) return errorJson("ID or request_id required in path", 400, request);
    const authResult = await authenticateUser(request, env);
    if (!authResult.allowed || !authResult.user) {
      return json({ ok: false, success: false, error: authResult.message }, authResult.status, request);
    }
    const existing = await env.DB.prepare("SELECT * FROM solar_requests WHERE id = ? OR request_id = ?").bind(reqIdentifier, reqIdentifier).first();
    if (!existing) return errorJson(`Solar request not found: ${reqIdentifier}`, 404, request);
    let body;
    try {
      body = await request.json();
    } catch {
      return errorJson("Invalid JSON payload in request body", 400, request);
    }
    let statusParam = existing.status;
    let adminNotesParam = existing.admin_notes;
    let supplierContactedParam = existing.supplier_contacted;
    let notesParam = existing.notes;
    if (authResult.user.role === "admin") {
      if (body.status) statusParam = body.status;
      if (body.admin_notes || body.adminNotes !== void 0) adminNotesParam = body.admin_notes || body.adminNotes || null;
      if (body.supplier_contacted || body.supplierContacted !== void 0) supplierContactedParam = body.supplier_contacted || body.supplierContacted || null;
      if (body.notes !== void 0) notesParam = body.notes;
    } else if (authResult.user.role === "supplier") {
      if (body.supplier_contacted || body.supplierContacted !== void 0) supplierContactedParam = body.supplier_contacted || body.supplierContacted || null;
      if (body.notes !== void 0) notesParam = body.notes;
    } else if (authResult.user.role === "customer") {
      if (existing.customer_id !== authResult.user.uid) {
        return json({ ok: false, success: false, error: { code: "FORBIDDEN", message: "\u063A\u064A\u0631 \u0645\u0635\u0631\u062D \u0644\u0643 \u0628\u062A\u0639\u062F\u064A\u0644 \u0647\u0630\u0627 \u0627\u0644\u0637\u0644\u0628." } }, 403, request);
      }
      if (body.notes !== void 0) notesParam = body.notes;
    }
    await env.DB.prepare(
      `UPDATE solar_requests SET
        status = ?,
        admin_notes = ?,
        supplier_contacted = ?,
        notes = ?,
        updated_at = datetime('now')
      WHERE id = ?`
    ).bind(
      statusParam,
      adminNotesParam,
      supplierContactedParam,
      notesParam,
      existing.id
    ).run();
    return successJson({ message: "Solar request updated successfully", id: existing.id }, 200, request);
  }
  if (method === "DELETE") {
    if (!reqIdentifier) return errorJson("ID or request_id required in path", 400, request);
    const authResult = await authenticateUser(request, env);
    const adminCheck = requireAdmin(authResult);
    if (!adminCheck.allowed) return adminCheck.response;
    const existing = await env.DB.prepare("SELECT id FROM solar_requests WHERE id = ? OR request_id = ?").bind(reqIdentifier, reqIdentifier).first();
    if (!existing) return errorJson(`Solar request not found: ${reqIdentifier}`, 404, request);
    await env.DB.prepare("DELETE FROM solar_requests WHERE id = ?").bind(existing.id).run();
    return successJson({ message: "Solar request deleted successfully", id: existing.id }, 200, request);
  }
  return errorJson(`Method ${method} not allowed for /solar-requests`, 405, request);
}
__name(handleSolarRequests, "handleSolarRequests");
async function handleQuotations(request, env, path, method) {
  const parts = path.split("/").filter(Boolean);
  const quotationId = parts[1];
  const url = new URL(request.url);
  if (method === "GET") {
    const authResult = await authenticateUser(request, env);
    if (!authResult.allowed || !authResult.user) {
      return json({ ok: false, success: false, error: authResult.message }, authResult.status, request);
    }
    if (quotationId) {
      const quotation = await env.DB.prepare("SELECT * FROM quotations WHERE id = ? OR request_id = ?").bind(quotationId, quotationId).first();
      if (!quotation) return errorJson(`Quotation not found: ${quotationId}`, 404, request);
      if (authResult.user.role === "customer" && quotation.customer_id !== authResult.user.uid && quotation.user_id !== authResult.user.uid && quotation.phone !== authResult.user.claims.phone_number) {
        return json(
          {
            ok: false,
            success: false,
            error: { code: "FORBIDDEN", message: "\u063A\u064A\u0631 \u0645\u0635\u0631\u062D \u0644\u0643 \u0628\u0627\u0644\u0627\u0637\u0644\u0627\u0639 \u0639\u0644\u0649 \u0647\u0630\u0627 \u0627\u0644\u0639\u0631\u0636." }
          },
          403,
          request
        );
      }
      return successJson({ quotation }, 200, request);
    }
    const customerId = url.searchParams.get("customer_id") || url.searchParams.get("customerId");
    const phone = url.searchParams.get("phone");
    const status = url.searchParams.get("status");
    const limit = Math.min(parseInt(url.searchParams.get("limit") || "100", 10), 500);
    let query = "SELECT * FROM quotations WHERE 1=1";
    const params = [];
    if (authResult.user.role === "customer") {
      query += " AND (customer_id = ? OR user_id = ?)";
      params.push(authResult.user.uid, authResult.user.uid);
    } else {
      if (customerId) {
        query += " AND (customer_id = ? OR user_id = ?)";
        params.push(customerId, customerId);
      }
      if (phone) {
        query += " AND phone = ?";
        params.push(phone);
      }
    }
    if (status) {
      query += " AND status = ?";
      params.push(status);
    }
    query += " ORDER BY created_at DESC LIMIT ?";
    params.push(limit);
    const { results } = await env.DB.prepare(query).bind(...params).all();
    return successJson({ count: results.length, quotations: results }, 200, request);
  }
  if (method === "POST") {
    let body;
    try {
      body = await request.json();
    } catch {
      return errorJson("Invalid JSON payload in request body", 400, request);
    }
    const customerName = body.customer_name || body.customerName || body.name;
    const phone = body.phone || body.customerPhone;
    if (!customerName || !phone) {
      return errorJson("Missing required fields: 'customer_name' and 'phone'", 400, request);
    }
    const authUser = await optionalAuthenticateUser(request, env);
    const id = body.id || generateId("qtn");
    const requestId = body.request_id || body.requestId || null;
    if (requestId) {
      const conflict = await env.DB.prepare("SELECT id FROM quotations WHERE request_id = ?").bind(requestId).first();
      if (conflict) {
        return errorJson(`Quotation with request_id '${requestId}' already exists`, 409, request);
      }
    }
    const customerId = authUser ? authUser.uid : body.customer_id || body.customerId || null;
    const userId = authUser ? authUser.uid : body.user_id || body.userId || null;
    const systemType = body.system_type || body.systemType || "hybrid";
    const priceEstimate = typeof body.price_estimate === "number" ? body.price_estimate : typeof body.priceEstimate === "number" ? body.priceEstimate : 0;
    await env.DB.prepare(
      `INSERT INTO quotations (
        id, request_id, customer_id, user_id, customer_name, customer_email,
        phone, system_type, system_type_name, location, governorate,
        usage, monthly_bill, battery_required, system_specs, target_tier,
        price_estimate, status, notes, supplier_contacted,
        created_at, updated_at
      ) VALUES (
        ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?,
        ?, ?, ?, ?,
        datetime('now'), datetime('now')
      )`
    ).bind(
      id,
      requestId,
      customerId,
      userId,
      customerName,
      body.customer_email || body.customerEmail || body.email || (authUser ? authUser.email : null),
      phone,
      systemType,
      body.system_type_name || body.systemTypeName || null,
      body.location || "\u0645\u0635\u0631",
      body.governorate || "\u0627\u0644\u0642\u0627\u0647\u0631\u0629",
      typeof body.usage === "number" ? body.usage : null,
      typeof body.monthly_bill === "number" ? body.monthly_bill : body.monthlyBill || null,
      body.battery_required || body.batteryRequired ? 1 : 0,
      body.system_specs || body.systemSpecs || null,
      body.target_tier || body.targetTier || "recommended",
      priceEstimate,
      body.status || "pending",
      body.notes || null,
      body.supplier_contacted || body.supplierContacted || null
    ).run();
    return successJson({ message: "Quotation created successfully", quotation_id: id, request_id: requestId }, 201, request);
  }
  if (method === "PUT") {
    if (!quotationId) return errorJson("Quotation ID required in path", 400, request);
    const authResult = await authenticateUser(request, env);
    if (!authResult.allowed || !authResult.user) {
      return json({ ok: false, success: false, error: authResult.message }, authResult.status, request);
    }
    const existing = await env.DB.prepare("SELECT * FROM quotations WHERE id = ? OR request_id = ?").bind(quotationId, quotationId).first();
    if (!existing) return errorJson(`Quotation not found: ${quotationId}`, 404, request);
    let body;
    try {
      body = await request.json();
    } catch {
      return errorJson("Invalid JSON payload in request body", 400, request);
    }
    let statusParam = existing.status;
    let priceParam = existing.price_estimate;
    let notesParam = existing.notes;
    let supplierContactedParam = existing.supplier_contacted;
    let specsParam = existing.system_specs;
    if (authResult.user.role === "admin") {
      if (body.status) statusParam = body.status;
      if (typeof body.price_estimate === "number") priceParam = body.price_estimate;
      if (body.notes !== void 0) notesParam = body.notes;
      if (body.supplier_contacted !== void 0) supplierContactedParam = body.supplier_contacted;
      if (body.system_specs !== void 0) specsParam = body.system_specs;
    } else if (authResult.user.role === "supplier") {
      if (body.status) statusParam = body.status;
      if (typeof body.price_estimate === "number") priceParam = body.price_estimate;
      if (body.notes !== void 0) notesParam = body.notes;
      if (body.supplier_contacted !== void 0) supplierContactedParam = body.supplier_contacted;
    } else if (authResult.user.role === "customer") {
      if (existing.customer_id !== authResult.user.uid && existing.user_id !== authResult.user.uid) {
        return json({ ok: false, success: false, error: { code: "FORBIDDEN", message: "\u063A\u064A\u0631 \u0645\u0635\u0631\u062D \u0644\u0643 \u0628\u062A\u0639\u062F\u064A\u0644 \u0647\u0630\u0627 \u0627\u0644\u0639\u0631\u0636." } }, 403, request);
      }
      if (body.notes !== void 0) notesParam = body.notes;
    }
    await env.DB.prepare(
      `UPDATE quotations SET
        status = ?,
        price_estimate = ?,
        notes = ?,
        supplier_contacted = ?,
        system_specs = ?,
        updated_at = datetime('now')
      WHERE id = ?`
    ).bind(
      statusParam,
      priceParam,
      notesParam,
      supplierContactedParam,
      specsParam,
      existing.id
    ).run();
    return successJson({ message: "Quotation updated successfully", quotation_id: existing.id }, 200, request);
  }
  if (method === "DELETE") {
    if (!quotationId) return errorJson("Quotation ID required in path", 400, request);
    const authResult = await authenticateUser(request, env);
    const adminCheck = requireAdmin(authResult);
    if (!adminCheck.allowed) return adminCheck.response;
    const existing = await env.DB.prepare("SELECT id FROM quotations WHERE id = ? OR request_id = ?").bind(quotationId, quotationId).first();
    if (!existing) return errorJson(`Quotation not found: ${quotationId}`, 404, request);
    await env.DB.prepare("DELETE FROM quotations WHERE id = ?").bind(existing.id).run();
    return successJson({ message: "Quotation deleted successfully", quotation_id: existing.id }, 200, request);
  }
  return errorJson(`Method ${method} not allowed for /quotations`, 405, request);
}
__name(handleQuotations, "handleQuotations");
async function handleQuotationItems(request, env, path, method) {
  const parts = path.split("/").filter(Boolean);
  const itemId = parts[1];
  const url = new URL(request.url);
  const authResult = await authenticateUser(request, env);
  if (!authResult.allowed || !authResult.user) {
    return json({ ok: false, success: false, error: authResult.message }, authResult.status, request);
  }
  const { user } = authResult;
  if (method === "GET") {
    if (itemId) {
      const item = await env.DB.prepare("SELECT * FROM quotation_items WHERE id = ?").bind(itemId).first();
      if (!item) return errorJson(`Quotation item not found: ${itemId}`, 404, request);
      if (user.role !== "admin") {
        const parentQ = await env.DB.prepare("SELECT supplier_contacted, customer_id, user_id FROM quotations WHERE id = ?").bind(item.quotation_id).first();
        if (parentQ) {
          if (user.role === "customer" && parentQ.customer_id !== user.uid && parentQ.user_id !== user.uid) {
            return json({ ok: false, success: false, error: { code: "FORBIDDEN", message: "\u063A\u064A\u0631 \u0645\u0635\u0631\u062D \u0644\u0643 \u0628\u0627\u0633\u062A\u0639\u0631\u0627\u0636 \u0628\u0646\u0648\u062F \u0647\u0630\u0627 \u0627\u0644\u0639\u0631\u0636." } }, 403, request);
          }
          if (user.role === "supplier" && parentQ.supplier_contacted && parentQ.supplier_contacted !== user.uid) {
            return json({ ok: false, success: false, error: { code: "FORBIDDEN", message: "\u063A\u064A\u0631 \u0645\u0635\u0631\u062D \u0644\u0643 \u0628\u0627\u0633\u062A\u0639\u0631\u0627\u0636 \u0628\u0646\u0648\u062F \u0639\u0631\u0636 \u064A\u062E\u0635 \u0645\u0648\u0631\u062F\u0627\u064B \u0622\u062E\u0631." } }, 403, request);
          }
        }
      }
      return successJson({ item }, 200, request);
    }
    const quotationId = url.searchParams.get("quotation_id") || url.searchParams.get("quotationId");
    if (!quotationId) {
      return errorJson("Query parameter 'quotation_id' is required to list quotation items", 400, request);
    }
    if (user.role !== "admin") {
      const parentQ = await env.DB.prepare("SELECT supplier_contacted, customer_id, user_id FROM quotations WHERE id = ?").bind(quotationId).first();
      if (parentQ) {
        if (user.role === "customer" && parentQ.customer_id !== user.uid && parentQ.user_id !== user.uid) {
          return json({ ok: false, success: false, error: { code: "FORBIDDEN", message: "\u063A\u064A\u0631 \u0645\u0635\u0631\u062D \u0644\u0643 \u0628\u0627\u0633\u062A\u0639\u0631\u0627\u0636 \u0628\u0646\u0648\u062F \u0647\u0630\u0627 \u0627\u0644\u0639\u0631\u0636." } }, 403, request);
        }
        if (user.role === "supplier" && parentQ.supplier_contacted && parentQ.supplier_contacted !== user.uid) {
          return json({ ok: false, success: false, error: { code: "FORBIDDEN", message: "\u063A\u064A\u0631 \u0645\u0635\u0631\u062D \u0644\u0643 \u0628\u0627\u0633\u062A\u0639\u0631\u0627\u0636 \u0628\u0646\u0648\u062F \u0639\u0631\u0636 \u064A\u062E\u0635 \u0645\u0648\u0631\u062F\u0627\u064B \u0622\u062E\u0631." } }, 403, request);
        }
      }
    }
    const { results } = await env.DB.prepare(
      "SELECT * FROM quotation_items WHERE quotation_id = ? ORDER BY created_at ASC"
    ).bind(quotationId).all();
    return successJson({ count: results.length, items: results }, 200, request);
  }
  if (method === "POST") {
    if (user.role === "customer") {
      return json({ ok: false, success: false, error: "\u0625\u0636\u0627\u0641\u0629 \u0628\u0646\u0648\u062F \u0627\u0644\u0639\u0631\u0648\u0636 \u0645\u0642\u062A\u0635\u0631\u0629 \u0639\u0644\u0649 \u0627\u0644\u0645\u0648\u0631\u062F\u064A\u0646 \u0648\u0627\u0644\u0625\u062F\u0627\u0631\u0629." }, 403, request);
    }
    if (user.role === "supplier" && (!user.verified || user.rejected)) {
      return json({ ok: false, success: false, error: "\u064A\u062A\u0637\u0644\u0628 \u0627\u0639\u062A\u0645\u0627\u062F \u062D\u0633\u0627\u0628 \u0627\u0644\u0645\u0648\u0631\u062F \u0644\u0625\u0636\u0627\u0641\u0629 \u0628\u0646\u0648\u062F \u0627\u0644\u0639\u0631\u0648\u0636." }, 403, request);
    }
    let body;
    try {
      body = await request.json();
    } catch {
      return errorJson("Invalid JSON payload in request body", 400, request);
    }
    const quotationId = body.quotation_id || body.quotationId;
    if (!quotationId || !body.item_type || !body.item_name) {
      return errorJson("Missing required fields: 'quotation_id', 'item_type', and 'item_name'", 400, request);
    }
    const parentQuotation = await env.DB.prepare("SELECT id, supplier_contacted FROM quotations WHERE id = ?").bind(quotationId).first();
    if (!parentQuotation) {
      return errorJson(`Referenced quotation '${quotationId}' does not exist`, 404, request);
    }
    if (user.role === "supplier" && parentQuotation.supplier_contacted && parentQuotation.supplier_contacted !== user.uid) {
      return json({ ok: false, success: false, error: { code: "FORBIDDEN", message: "\u063A\u064A\u0631 \u0645\u0635\u0631\u062D \u0644\u0643 \u0628\u0625\u0636\u0627\u0641\u0629 \u0628\u0646\u0648\u062F \u0644\u0639\u0631\u0636 \u064A\u062E\u0635 \u0645\u0648\u0631\u062F\u0627\u064B \u0622\u062E\u0631." } }, 403, request);
    }
    const id = body.id || generateId("item");
    const quantity = typeof body.quantity === "number" && body.quantity > 0 ? body.quantity : 1;
    const unitPrice = typeof body.unit_price === "number" && body.unit_price >= 0 ? body.unit_price : body.unitPrice || 0;
    const totalPrice = typeof body.total_price === "number" ? body.total_price : quantity * unitPrice;
    await env.DB.prepare(
      `INSERT INTO quotation_items (
        id, quotation_id, product_id, item_type, item_name,
        model, quantity, unit_price, total_price, specs, created_at
      ) VALUES (
        ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?, datetime('now')
      )`
    ).bind(
      id,
      quotationId,
      body.product_id || body.productId || null,
      body.item_type,
      body.item_name,
      body.model || null,
      quantity,
      unitPrice,
      totalPrice,
      body.specs || null
    ).run();
    return successJson({ message: "Quotation item created successfully", item_id: id }, 201, request);
  }
  if (method === "PUT") {
    if (!itemId) return errorJson("Quotation item ID required in path", 400, request);
    if (user.role === "customer") {
      return json({ ok: false, success: false, error: "\u062A\u0639\u062F\u064A\u0644 \u0628\u0646\u0648\u062F \u0627\u0644\u0639\u0631\u0648\u0636 \u0645\u0642\u062A\u0635\u0631 \u0639\u0644\u0649 \u0627\u0644\u0645\u0648\u0631\u062F\u064A\u0646 \u0648\u0627\u0644\u0625\u062F\u0627\u0631\u0629." }, 403, request);
    }
    if (user.role === "supplier" && (!user.verified || user.rejected)) {
      return json({ ok: false, success: false, error: "\u064A\u062A\u0637\u0644\u0628 \u0627\u0639\u062A\u0645\u0627\u062F \u062D\u0633\u0627\u0628 \u0627\u0644\u0645\u0648\u0631\u062F \u0644\u062A\u0639\u062F\u064A\u0644 \u0628\u0646\u0648\u062F \u0627\u0644\u0639\u0631\u0648\u0636." }, 403, request);
    }
    const existing = await env.DB.prepare("SELECT id, quotation_id, quantity, unit_price FROM quotation_items WHERE id = ?").bind(itemId).first();
    if (!existing) return errorJson(`Quotation item not found: ${itemId}`, 404, request);
    if (user.role === "supplier") {
      const parentQ = await env.DB.prepare("SELECT supplier_contacted FROM quotations WHERE id = ?").bind(existing.quotation_id).first();
      if (parentQ && parentQ.supplier_contacted && parentQ.supplier_contacted !== user.uid) {
        return json({ ok: false, success: false, error: { code: "FORBIDDEN", message: "\u063A\u064A\u0631 \u0645\u0635\u0631\u062D \u0644\u0643 \u0628\u062A\u0639\u062F\u064A\u0644 \u0628\u0646\u062F \u0641\u064A \u0639\u0631\u0636 \u064A\u062E\u0635 \u0645\u0648\u0631\u062F\u0627\u064B \u0622\u062E\u0631." } }, 403, request);
      }
    }
    let body;
    try {
      body = await request.json();
    } catch {
      return errorJson("Invalid JSON payload in request body", 400, request);
    }
    const newQty = typeof body.quantity === "number" && body.quantity > 0 ? body.quantity : existing.quantity;
    const newUnitPrice = typeof body.unit_price === "number" && body.unit_price >= 0 ? body.unit_price : existing.unit_price;
    const newTotal = typeof body.total_price === "number" ? body.total_price : newQty * newUnitPrice;
    await env.DB.prepare(
      `UPDATE quotation_items SET
        item_name = COALESCE(?, item_name),
        model = COALESCE(?, model),
        quantity = ?,
        unit_price = ?,
        total_price = ?,
        specs = COALESCE(?, specs)
      WHERE id = ?`
    ).bind(
      body.item_name || null,
      body.model || null,
      newQty,
      newUnitPrice,
      newTotal,
      body.specs || null,
      itemId
    ).run();
    return successJson({ message: "Quotation item updated successfully", item_id: itemId }, 200, request);
  }
  if (method === "DELETE") {
    if (!itemId) return errorJson("Quotation item ID required in path", 400, request);
    if (user.role === "customer") {
      return json({ ok: false, success: false, error: "\u062D\u0630\u0641 \u0628\u0646\u0648\u062F \u0627\u0644\u0639\u0631\u0648\u0636 \u0645\u0642\u062A\u0635\u0631 \u0639\u0644\u0649 \u0627\u0644\u0645\u0648\u0631\u062F\u064A\u0646 \u0648\u0627\u0644\u0625\u062F\u0627\u0631\u0629." }, 403, request);
    }
    if (user.role === "supplier" && (!user.verified || user.rejected)) {
      return json({ ok: false, success: false, error: "\u064A\u062A\u0637\u0644\u0628 \u0627\u0639\u062A\u0645\u0627\u062F \u062D\u0633\u0627\u0628 \u0627\u0644\u0645\u0648\u0631\u062F \u0644\u062D\u0630\u0641 \u0628\u0646\u0648\u062F \u0627\u0644\u0639\u0631\u0648\u0636." }, 403, request);
    }
    const existing = await env.DB.prepare("SELECT id, quotation_id FROM quotation_items WHERE id = ?").bind(itemId).first();
    if (!existing) return errorJson(`Quotation item not found: ${itemId}`, 404, request);
    if (user.role === "supplier") {
      const parentQ = await env.DB.prepare("SELECT supplier_contacted FROM quotations WHERE id = ?").bind(existing.quotation_id).first();
      if (parentQ && parentQ.supplier_contacted && parentQ.supplier_contacted !== user.uid) {
        return json({ ok: false, success: false, error: { code: "FORBIDDEN", message: "\u063A\u064A\u0631 \u0645\u0635\u0631\u062D \u0644\u0643 \u0628\u062D\u0630\u0641 \u0628\u0646\u062F \u0641\u064A \u0639\u0631\u0636 \u064A\u062E\u0635 \u0645\u0648\u0631\u062F\u0627\u064B \u0622\u062E\u0631." } }, 403, request);
      }
    }
    await env.DB.prepare("DELETE FROM quotation_items WHERE id = ?").bind(itemId).run();
    return successJson({ message: "Quotation item deleted successfully", item_id: itemId }, 200, request);
  }
  return errorJson(`Method ${method} not allowed for /quotation-items`, 405, request);
}
__name(handleQuotationItems, "handleQuotationItems");
async function handleProductReviews(request, env, path, method) {
  const parts = path.split("/").filter(Boolean);
  const reviewId = parts[1];
  const url = new URL(request.url);
  if (method === "GET") {
    if (reviewId) {
      const review = await env.DB.prepare("SELECT * FROM product_reviews WHERE id = ?").bind(reviewId).first();
      if (!review) return errorJson(`Review not found: ${reviewId}`, 404, request);
      return successJson({ review }, 200, request);
    }
    const productId = url.searchParams.get("product_id") || url.searchParams.get("productId");
    const userId = url.searchParams.get("user_id") || url.searchParams.get("userId");
    let query = "SELECT * FROM product_reviews WHERE 1=1";
    const params = [];
    if (productId) {
      query += " AND product_id = ?";
      params.push(productId);
    }
    if (userId) {
      query += " AND user_id = ?";
      params.push(userId);
    }
    query += " ORDER BY created_at DESC LIMIT 200";
    const { results } = await env.DB.prepare(query).bind(...params).all();
    return successJson({ count: results.length, reviews: results }, 200, request);
  }
  if (method === "POST") {
    const authResult = await authenticateUser(request, env);
    if (!authResult.allowed || !authResult.user) {
      return json({ ok: false, success: false, error: authResult.message }, authResult.status, request);
    }
    let body;
    try {
      body = await request.json();
    } catch {
      return errorJson("Invalid JSON payload in request body", 400, request);
    }
    const productId = body.product_id || body.productId;
    const rating = typeof body.rating === "number" ? body.rating : parseInt(body.rating, 10);
    const comment = (body.comment || "").trim();
    if (!productId || !comment) {
      return errorJson("Missing required fields: 'product_id' and 'comment'", 400, request);
    }
    if (isNaN(rating) || rating < 1 || rating > 5) {
      return errorJson("Rating must be an integer between 1 and 5", 400, request);
    }
    const productExists = await findProductById(env.DB, String(productId), "product_id");
    if (!productExists) {
      return errorJson(`Referenced product '${productId}' does not exist in catalog`, 404, request);
    }
    const id = body.id || generateId("rev");
    const userId = authResult.user.uid;
    const userName = body.user_name || authResult.user.claims.name || authResult.user.email.split("@")[0] || "\u0645\u0633\u062A\u062E\u062F\u0645 \u0645\u0646\u0635\u0629 Enerjoo";
    await env.DB.prepare(
      `INSERT INTO product_reviews (
        id, product_id, user_id, user_name, rating, comment, created_at
      ) VALUES (
        ?, ?, ?, ?, ?, ?, datetime('now')
      )`
    ).bind(id, productId, userId, userName, rating, comment).run();
    return successJson({ message: "Review added successfully", review_id: id }, 201, request);
  }
  if (method === "PUT") {
    if (!reviewId) return errorJson("Review ID required in path", 400, request);
    const authResult = await authenticateUser(request, env);
    if (!authResult.allowed || !authResult.user) {
      return json({ ok: false, success: false, error: authResult.message }, authResult.status, request);
    }
    const existing = await env.DB.prepare("SELECT * FROM product_reviews WHERE id = ?").bind(reviewId).first();
    if (!existing) return errorJson(`Review not found: ${reviewId}`, 404, request);
    if (authResult.user.role !== "admin" && existing.user_id !== authResult.user.uid) {
      return json(
        {
          ok: false,
          success: false,
          error: { code: "FORBIDDEN", message: "\u063A\u064A\u0631 \u0645\u0635\u0631\u062D \u0644\u0643 \u0628\u062A\u0639\u062F\u064A\u0644 \u062A\u0642\u064A\u064A\u0645 \u0643\u062A\u0628\u0647 \u0645\u0633\u062A\u062E\u062F\u0645 \u0622\u062E\u0631." }
        },
        403,
        request
      );
    }
    let body;
    try {
      body = await request.json();
    } catch {
      return errorJson("Invalid JSON payload in request body", 400, request);
    }
    let rating = null;
    if (body.rating !== void 0) {
      rating = typeof body.rating === "number" ? body.rating : parseInt(body.rating, 10);
      if (isNaN(rating) || rating < 1 || rating > 5) {
        return errorJson("Rating must be an integer between 1 and 5", 400, request);
      }
    }
    await env.DB.prepare(
      `UPDATE product_reviews SET
        rating = COALESCE(?, rating),
        comment = COALESCE(?, comment)
      WHERE id = ?`
    ).bind(rating, body.comment || null, reviewId).run();
    return successJson({ message: "Review updated successfully", review_id: reviewId }, 200, request);
  }
  if (method === "DELETE") {
    if (!reviewId) return errorJson("Review ID required in path", 400, request);
    const authResult = await authenticateUser(request, env);
    if (!authResult.allowed || !authResult.user) {
      return json({ ok: false, success: false, error: authResult.message }, authResult.status, request);
    }
    const existing = await env.DB.prepare("SELECT id, user_id FROM product_reviews WHERE id = ?").bind(reviewId).first();
    if (!existing) return errorJson(`Review not found: ${reviewId}`, 404, request);
    if (authResult.user.role !== "admin" && existing.user_id !== authResult.user.uid) {
      return json(
        {
          ok: false,
          success: false,
          error: { code: "FORBIDDEN", message: "\u063A\u064A\u0631 \u0645\u0635\u0631\u062D \u0644\u0643 \u0628\u062D\u0630\u0641 \u062A\u0642\u064A\u064A\u0645 \u0645\u0633\u062A\u062E\u062F\u0645 \u0622\u062E\u0631." }
        },
        403,
        request
      );
    }
    await env.DB.prepare("DELETE FROM product_reviews WHERE id = ?").bind(reviewId).run();
    return successJson({ message: "Review deleted successfully", review_id: reviewId }, 200, request);
  }
  return errorJson(`Method ${method} not allowed for /reviews`, 405, request);
}
__name(handleProductReviews, "handleProductReviews");
var APPROVED_SOLAR_PANEL_BRANDS = [
  "Jinko",
  "LONGi Solar",
  "AIKO",
  "Trina Solar",
  "JA Solar",
  "Risen",
  "GCL",
  "Suntech",
  "Astronergy",
  "Gokin",
  "Quantum Solar",
  "Ulica Solar",
  "ZNShine Solar",
  "Jet Solar"
];
function resolveApprovedSolarBrand(rawBrand) {
  const trimmed = (rawBrand || "").trim();
  if (!trimmed) {
    return { valid: false, error: "\u0627\u0633\u0645 \u0627\u0644\u0639\u0644\u0627\u0645\u0629 \u0627\u0644\u062A\u062C\u0627\u0631\u064A\u0629 \u0645\u0637\u0644\u0648\u0628." };
  }
  if (trimmed.toLowerCase() === "gate solar" || trimmed.toLowerCase() === "gatesolar") {
    return { valid: false, error: "\u0627\u0644\u0639\u0644\u0627\u0645\u0629 \u0627\u0644\u062A\u062C\u0627\u0631\u064A\u0629 \u063A\u064A\u0631 \u0645\u0639\u062A\u0645\u062F\u0629. \u0627\u0644\u0627\u0633\u0645 \u0627\u0644\u0635\u062D\u064A\u062D \u0647\u0648 Jet Solar." };
  }
  const canonical = APPROVED_SOLAR_PANEL_BRANDS.find((b) => b.toLowerCase() === trimmed.toLowerCase());
  if (!canonical) {
    return {
      valid: false,
      error: `\u0627\u0644\u0639\u0644\u0627\u0645\u0629 \u0627\u0644\u062A\u062C\u0627\u0631\u064A\u0629 "${trimmed}" \u063A\u064A\u0631 \u0645\u062F\u0631\u062C\u0629 \u0636\u0645\u0646 \u0627\u0644\u0645\u0627\u0631\u0643\u0627\u062A \u0627\u0644\u0640 14 \u0627\u0644\u0645\u0639\u062A\u0645\u062F\u0629 \u0641\u064A \u0628\u0648\u0631\u0635\u0629 \u0627\u0644\u0637\u0627\u0642\u0629.`
    };
  }
  return { valid: true, brand: canonical };
}
__name(resolveApprovedSolarBrand, "resolveApprovedSolarBrand");
function normalizeBrandToPriceId(brand) {
  const clean = brand.trim().toUpperCase().replace(/[^A-Z0-9]/g, "_");
  return `PRICE_PANEL_${clean}`;
}
__name(normalizeBrandToPriceId, "normalizeBrandToPriceId");
function buildRangePriceId(brand, minW, maxW) {
  const clean = brand.trim().toUpperCase().replace(/[^A-Z0-9]/g, "_");
  return `RANGE_${clean}_${minW}_${maxW}`;
}
__name(buildRangePriceId, "buildRangePriceId");
var cachedIsActiveColumnSupported = null;
async function hasEnergyExchangeIsActiveColumn(db) {
  if (cachedIsActiveColumnSupported !== null) return cachedIsActiveColumnSupported;
  try {
    const info = await db.prepare("PRAGMA table_info(energy_exchange_prices)").all();
    const cols = Array.isArray(info.results) ? info.results : [];
    const hasCol = cols.some((c) => String(c.name || "").toLowerCase() === "is_active");
    cachedIsActiveColumnSupported = hasCol;
    return hasCol;
  } catch {
    return false;
  }
}
__name(hasEnergyExchangeIsActiveColumn, "hasEnergyExchangeIsActiveColumn");
async function resolveBrandActiveFlagForSingleWrite(db, brand, body, hasIsActiveCol, request) {
  const rawActive = body?.is_active !== void 0 ? body.is_active : body?.isActive;
  if (rawActive !== void 0) {
    const explicitFlag = rawActive === false || rawActive === 0 || rawActive === "0" ? 0 : 1;
    if (explicitFlag === 0 && !hasIsActiveCol) {
      return {
        ok: false,
        isActive: 1,
        isExplicit: true,
        response: json(
          {
            ok: false,
            success: false,
            error: {
              code: "SCHEMA_MIGRATION_REQUIRED",
              message: "\u064A\u062A\u0637\u0644\u0628 \u0625\u064A\u0642\u0627\u0641 \u0627\u0644\u0639\u0644\u0627\u0645\u0629 \u0627\u0644\u062A\u062C\u0627\u0631\u064A\u0629 \u0625\u0636\u0627\u0641\u0629 \u0639\u0645\u0648\u062F is_active \u0625\u0644\u0649 \u062C\u062F\u0648\u0644 energy_exchange_prices \u0641\u064A D1."
            }
          },
          409,
          request
        )
      };
    }
    return { ok: true, isActive: explicitFlag, isExplicit: true };
  }
  if (hasIsActiveCol) {
    const existingBrandRow = await db.prepare("SELECT is_active FROM energy_exchange_prices WHERE brand = ? COLLATE NOCASE LIMIT 1").bind(brand).first();
    if (existingBrandRow && Number(existingBrandRow.is_active) === 0) {
      return { ok: true, isActive: 0, isExplicit: false };
    }
  }
  return { ok: true, isActive: 1, isExplicit: false };
}
__name(resolveBrandActiveFlagForSingleWrite, "resolveBrandActiveFlagForSingleWrite");
function computeExchangeMaxUpdatedAt(rows) {
  let latestMs = 0;
  let latestRaw = null;
  for (const r of rows) {
    if (!r || typeof r.updated_at !== "string" || !r.updated_at.trim()) continue;
    const raw = r.updated_at.trim();
    const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(raw) ? raw.replace(" ", "T") + "Z" : raw;
    const ms = Date.parse(normalized);
    if (!isNaN(ms) && ms > latestMs) {
      latestMs = ms;
      latestRaw = raw;
    }
  }
  return latestRaw;
}
__name(computeExchangeMaxUpdatedAt, "computeExchangeMaxUpdatedAt");
async function handleEnergyExchangeBrand(request, env, rawBrandParam, method) {
  const adminAuth = await authorizeEnergyExchangeAdmin(request, env);
  if (!adminAuth.allowed) return adminAuth.response;
  const brandResolution = resolveApprovedSolarBrand(rawBrandParam);
  if (!brandResolution.valid || !brandResolution.brand) {
    return errorJson(brandResolution.error || "\u0627\u0644\u0639\u0644\u0627\u0645\u0629 \u0627\u0644\u062A\u062C\u0627\u0631\u064A\u0629 \u063A\u064A\u0631 \u0645\u0639\u062A\u0645\u062F\u0629.", 400, request);
  }
  const canonicalBrand = brandResolution.brand;
  let body;
  try {
    body = await request.json();
  } catch {
    return errorJson("Invalid JSON payload in request body", 400, request);
  }
  const updatedBy = adminAuth.email || adminAuth.uid || "admin";
  const hasIsActiveCol = await hasEnergyExchangeIsActiveColumn(env.DB);
  if (method === "PATCH" && !Array.isArray(body?.ranges)) {
    if (body?.is_active === void 0 && body?.isActive === void 0) {
      return errorJson("Missing is_active boolean flag", 400, request);
    }
    const activeFlag = body.is_active === false || body.is_active === 0 || body.isActive === false ? 0 : 1;
    const existingCountRow = await env.DB.prepare(
      "SELECT COUNT(*) as cnt FROM energy_exchange_prices WHERE brand = ? COLLATE NOCASE"
    ).bind(canonicalBrand).first();
    if (!existingCountRow || existingCountRow.cnt === 0) {
      return errorJson(
        `\u0644\u0627 \u064A\u0645\u0643\u0646 \u062A\u063A\u064A\u064A\u0631 \u062D\u0627\u0644\u0629 \u0627\u0644\u062A\u0641\u0639\u064A\u0644 \u0642\u0628\u0644 \u0625\u0636\u0627\u0641\u0629 \u0646\u0637\u0627\u0642 \u0642\u062F\u0631\u0629 \u0648\u0627\u062D\u062F \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644 \u0644\u0639\u0644\u0627\u0645\u0629 ${canonicalBrand}.`,
        400,
        request
      );
    }
    if (!hasIsActiveCol) {
      return json(
        {
          ok: false,
          success: false,
          error: {
            code: "SCHEMA_MIGRATION_REQUIRED",
            message: "\u064A\u062A\u0637\u0644\u0628 \u062A\u0641\u0639\u064A\u0644 \u0623\u0648 \u0625\u064A\u0642\u0627\u0641 \u0627\u0644\u0639\u0644\u0627\u0645\u0629 \u0627\u0644\u062A\u062C\u0627\u0631\u064A\u0629 \u062A\u0646\u0641\u064A\u0630 \u0627\u0644\u062A\u0631\u062D\u064A\u0644 \u0627\u0644\u062E\u0627\u0635 \u0628\u0639\u0645\u0648\u062F is_active \u0641\u064A \u0642\u0627\u0639\u062F\u0629 \u0628\u064A\u0627\u0646\u0627\u062A D1."
          }
        },
        409,
        request
      );
    }
    await env.DB.prepare(
      `UPDATE energy_exchange_prices
       SET is_active = ?, updated_at = datetime('now'), updated_by = ?
       WHERE brand = ? COLLATE NOCASE`
    ).bind(activeFlag, updatedBy, canonicalBrand).run();
    return successJson(
      {
        message: activeFlag === 1 ? `\u062A\u0645 \u062A\u0641\u0639\u064A\u0644 \u0639\u0644\u0627\u0645\u0629 ${canonicalBrand} \u0641\u064A \u0627\u0644\u0628\u0648\u0631\u0635\u0629` : `\u062A\u0645 \u0625\u064A\u0642\u0627\u0641 \u0639\u0644\u0627\u0645\u0629 ${canonicalBrand} \u0645\u0624\u0642\u062A\u0627\u064B`,
        brand: canonicalBrand,
        is_active: activeFlag,
        updated_by: updatedBy
      },
      200,
      request
    );
  }
  if (method === "PUT" || method === "PATCH") {
    const rawRanges = body?.ranges;
    if (!Array.isArray(rawRanges) || rawRanges.length < 1) {
      return errorJson("\u064A\u062C\u0628 \u062A\u062D\u062F\u064A\u062F \u0646\u0637\u0627\u0642 \u0642\u062F\u0631\u0629 \u0648\u0627\u062D\u062F \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644 \u0644\u0644\u0639\u0644\u0627\u0645\u0629 \u0627\u0644\u062A\u062C\u0627\u0631\u064A\u0629.", 400, request);
    }
    if (rawRanges.length > 3) {
      return errorJson(`\u0627\u0644\u062D\u062F \u0627\u0644\u0623\u0642\u0635\u0649 \u0644\u0644\u0646\u0637\u0627\u0642\u0627\u062A \u0647\u0648 3 \u0646\u0637\u0627\u0642\u0627\u062A \u0644\u0643\u0644 \u0639\u0644\u0627\u0645\u0629 \u062A\u062C\u0627\u0631\u064A\u0629 (${canonicalBrand}).`, 400, request);
    }
    const parsedRanges = [];
    const seenIds = /* @__PURE__ */ new Set();
    for (let i = 0; i < rawRanges.length; i++) {
      const item = rawRanges[i] || {};
      const minW = Number(item.min_wattage ?? item.minWattage);
      const maxW = Number(item.max_wattage ?? item.maxWattage);
      const price = Number(item.price_per_watt ?? item.pricePerWatt);
      if (!Number.isFinite(minW) || !Number.isInteger(minW) || minW <= 0) {
        return errorJson(`\u0627\u0644\u0646\u0637\u0627\u0642 ${i + 1}: \u0627\u0644\u062D\u062F \u0627\u0644\u0623\u062F\u0646\u0649 \u0644\u0644\u0642\u062F\u0631\u0629 \u064A\u062C\u0628 \u0623\u0646 \u064A\u0643\u0648\u0646 \u0631\u0642\u0645\u0627\u064B \u0635\u062D\u064A\u062D\u0627\u064B \u0623\u0643\u0628\u0631 \u0645\u0646 0 \u0648\u0627\u062A.`, 400, request);
      }
      if (!Number.isFinite(maxW) || !Number.isInteger(maxW) || maxW <= 0) {
        return errorJson(`\u0627\u0644\u0646\u0637\u0627\u0642 ${i + 1}: \u0627\u0644\u062D\u062F \u0627\u0644\u0623\u0642\u0635\u0649 \u0644\u0644\u0642\u062F\u0631\u0629 \u064A\u062C\u0628 \u0623\u0646 \u064A\u0643\u0648\u0646 \u0631\u0642\u0645\u0627\u064B \u0635\u062D\u064A\u062D\u0627\u064B \u0623\u0643\u0628\u0631 \u0645\u0646 0 \u0648\u0627\u062A.`, 400, request);
      }
      if (minW >= maxW) {
        return errorJson(`\u0627\u0644\u0646\u0637\u0627\u0642 ${i + 1}: \u0627\u0644\u062D\u062F \u0627\u0644\u0623\u062F\u0646\u0649 (${minW}) \u064A\u062C\u0628 \u0623\u0646 \u064A\u0643\u0648\u0646 \u0623\u0642\u0644 \u062A\u0645\u0627\u0645\u0627\u064B \u0645\u0646 \u0627\u0644\u062D\u062F \u0627\u0644\u0623\u0642\u0635\u0649 (${maxW}).`, 400, request);
      }
      if (!Number.isFinite(price) || price <= 0 || price > 200) {
        return errorJson(`\u0627\u0644\u0646\u0637\u0627\u0642 ${i + 1}: \u0633\u0639\u0631 \u0627\u0644\u0648\u0627\u062A \u063A\u064A\u0631 \u0635\u0627\u0644\u062D. \u064A\u062C\u0628 \u0623\u0646 \u064A\u0643\u0648\u0646 \u0628\u064A\u0646 0.1 \u0648 200 \u062C.\u0645.`, 400, request);
      }
      const roundedPrice = parseFloat(price.toFixed(2));
      let rangePriceId = buildRangePriceId(canonicalBrand, minW, maxW);
      if (seenIds.has(rangePriceId)) {
        rangePriceId = `${rangePriceId}_${i + 1}`;
      }
      seenIds.add(rangePriceId);
      parsedRanges.push({
        price_id: rangePriceId,
        min_wattage: minW,
        max_wattage: maxW,
        price_per_watt: roundedPrice
      });
    }
    for (let i = 0; i < parsedRanges.length; i++) {
      for (let j = i + 1; j < parsedRanges.length; j++) {
        const a = parsedRanges[i];
        const b = parsedRanges[j];
        if (a.min_wattage <= b.max_wattage && a.max_wattage >= b.min_wattage) {
          return json(
            {
              ok: false,
              success: false,
              error: {
                code: "RANGE_OVERLAP",
                message: `\u062A\u0639\u0630\u0631 \u0627\u0644\u062D\u0641\u0638: \u0646\u0637\u0627\u0642 \u0627\u0644\u0642\u062F\u0631\u0629 (${a.min_wattage} - ${a.max_wattage} \u0648\u0627\u062A) \u064A\u062A\u062F\u0627\u062E\u0644 \u0645\u0639 \u0627\u0644\u0646\u0637\u0627\u0642 (${b.min_wattage} - ${b.max_wattage} \u0648\u0627\u062A) \u0644\u0645\u0627\u0631\u0643\u0629 ${canonicalBrand}.`
              }
            },
            409,
            request
          );
        }
      }
    }
    const activeFlag = body?.is_active === false || body?.is_active === 0 || body?.isActive === false ? 0 : 1;
    if (activeFlag === 0 && !hasIsActiveCol) {
      return json(
        {
          ok: false,
          success: false,
          error: {
            code: "SCHEMA_MIGRATION_REQUIRED",
            message: "\u064A\u062A\u0637\u0644\u0628 \u0625\u064A\u0642\u0627\u0641 \u0627\u0644\u0639\u0644\u0627\u0645\u0629 \u0627\u0644\u062A\u062C\u0627\u0631\u064A\u0629 \u0625\u0636\u0627\u0641\u0629 \u0639\u0645\u0648\u062F is_active \u0625\u0644\u0649 \u062C\u062F\u0648\u0644 energy_exchange_prices \u0641\u064A D1."
          }
        },
        409,
        request
      );
    }
    const statements = [
      env.DB.prepare("DELETE FROM energy_exchange_prices WHERE brand = ? COLLATE NOCASE").bind(canonicalBrand)
    ];
    for (const r of parsedRanges) {
      if (hasIsActiveCol) {
        statements.push(
          env.DB.prepare(
            `INSERT INTO energy_exchange_prices (
              price_id, category, brand, product_type, price_per_watt, currency, min_wattage, max_wattage, is_active, effective_date, updated_at, updated_by
            ) VALUES (?, 'panels', ?, 'Solar Panel', ?, 'EGP', ?, ?, ?, DATE('now'), datetime('now'), ?)`
          ).bind(r.price_id, canonicalBrand, r.price_per_watt, r.min_wattage, r.max_wattage, activeFlag, updatedBy)
        );
      } else {
        statements.push(
          env.DB.prepare(
            `INSERT INTO energy_exchange_prices (
              price_id, category, brand, product_type, price_per_watt, currency, min_wattage, max_wattage, effective_date, updated_at, updated_by
            ) VALUES (?, 'panels', ?, 'Solar Panel', ?, 'EGP', ?, ?, DATE('now'), datetime('now'), ?)`
          ).bind(r.price_id, canonicalBrand, r.price_per_watt, r.min_wattage, r.max_wattage, updatedBy)
        );
      }
    }
    await env.DB.batch(statements);
    return successJson(
      {
        message: `\u062A\u0645 \u062D\u0641\u0638 \u0646\u0637\u0627\u0642\u0627\u062A \u0648\u0623\u0633\u0639\u0627\u0631 \u0639\u0644\u0627\u0645\u0629 ${canonicalBrand} \u0628\u0646\u062C\u0627\u062D \u0641\u064A Cloudflare D1`,
        brand: canonicalBrand,
        is_active: activeFlag,
        count: parsedRanges.length,
        ranges: parsedRanges,
        updated_by: updatedBy
      },
      200,
      request
    );
  }
  return errorJson(`Method ${method} not allowed for /energy-exchange/brands`, 405, request);
}
__name(handleEnergyExchangeBrand, "handleEnergyExchangeBrand");
async function handleEnergyExchange(request, env, path, method) {
  const cleanPath = path.replace(/^\/api/, "");
  const parts = cleanPath.split("/").filter(Boolean);
  if (parts.length >= 3 && parts[1] === "brands") {
    const rawBrand = decodeURIComponent(parts.slice(2).join("/"));
    return await handleEnergyExchangeBrand(request, env, rawBrand, method);
  }
  let resourceId;
  if (parts.length >= 3 && (parts[1] === "prices" || parts[1] === "ranges")) {
    resourceId = decodeURIComponent(parts[2]);
  } else if (parts.length >= 2 && parts[1] !== "prices" && parts[1] !== "ranges" && parts[1] !== "brands") {
    resourceId = decodeURIComponent(parts[1]);
  }
  if (method === "GET") {
    if (resourceId) {
      const { results: matchedRows } = await env.DB.prepare(
        "SELECT * FROM energy_exchange_prices WHERE price_id = ? OR brand = ? COLLATE NOCASE ORDER BY min_wattage ASC"
      ).bind(resourceId, resourceId).all();
      if (!matchedRows || matchedRows.length === 0) {
        return errorJson(`Price record not found: ${resourceId}`, 404, request);
      }
      return successJson({ price: matchedRows[0], record: matchedRows[0], records: matchedRows }, 200, request);
    }
    let rawResults = [];
    try {
      const queryRes = await env.DB.prepare(
        "SELECT * FROM energy_exchange_prices ORDER BY category, brand, min_wattage ASC"
      ).all();
      rawResults = Array.isArray(queryRes.results) ? queryRes.results : [];
    } catch (dbErr) {
      console.error("D1 Query failure in /energy-exchange:", dbErr);
      return errorJson("\u062A\u0639\u0630\u0631 \u0642\u0631\u0627\u0621\u0629 \u0628\u064A\u0627\u0646\u0627\u062A \u0628\u0648\u0631\u0635\u0629 \u0627\u0644\u0637\u0627\u0642\u0629 \u0645\u0646 \u0642\u0627\u0639\u062F\u0629 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A.", 503, request);
    }
    const results = rawResults.filter((r) => r && typeof r.brand === "string" && r.brand.trim().toLowerCase() !== "gate solar").map((r) => ({
      ...r,
      is_active: r.is_active === void 0 || r.is_active === null ? 1 : Number(r.is_active) === 0 ? 0 : 1
    }));
    const pricesMap = {};
    for (const r of results) {
      if (r.is_active !== 1) continue;
      if (r.brand && typeof r.price_per_watt === "number" && r.price_per_watt > 0) {
        if (pricesMap[r.brand] === void 0) {
          pricesMap[r.brand] = r.price_per_watt;
        }
      }
    }
    const lastUpdatedAt = computeExchangeMaxUpdatedAt(results);
    const res = json(
      {
        success: true,
        ok: true,
        count: results.length,
        approved_brands: APPROVED_SOLAR_PANEL_BRANDS,
        prices: pricesMap,
        data: results,
        records: results,
        last_updated_at: lastUpdatedAt
      },
      200,
      request
    );
    res.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0");
    res.headers.set("Pragma", "no-cache");
    res.headers.set("Expires", "0");
    return res;
  }
  if (method === "DELETE") {
    const adminAuth = await authorizeEnergyExchangeAdmin(request, env);
    if (!adminAuth.allowed) return adminAuth.response;
    if (!resourceId) {
      return errorJson("Missing record ID or price_id for deletion", 400, request);
    }
    const target = await env.DB.prepare("SELECT price_id, brand FROM energy_exchange_prices WHERE price_id = ?").bind(resourceId).first();
    if (!target) {
      return successJson(
        {
          message: "\u0627\u0644\u0633\u062C\u0644 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F \u0623\u0648 \u062A\u0645 \u062D\u0630\u0641\u0647 \u0633\u0627\u0628\u0642\u0627\u064B",
          deleted_id: resourceId
        },
        200,
        request
      );
    }
    const deleteRes = await env.DB.prepare(
      `DELETE FROM energy_exchange_prices
       WHERE price_id = ?
         AND (
           SELECT COUNT(*) FROM energy_exchange_prices WHERE brand = ? COLLATE NOCASE
         ) > 1`
    ).bind(resourceId, target.brand).run();
    const changes = deleteRes.meta?.changes ?? deleteRes.changes ?? 0;
    if (changes === 0) {
      return json(
        {
          ok: false,
          success: false,
          error: {
            code: "MIN_RANGE_REQUIRED",
            message: `\u0644\u0627 \u064A\u0645\u0643\u0646 \u062D\u0630\u0641 \u0627\u0644\u0646\u0637\u0627\u0642 \u0627\u0644\u0648\u062D\u064A\u062F \u0644\u0645\u0627\u0631\u0643\u0629 ${target.brand}. \u0627\u0644\u0646\u0637\u0627\u0642 \u0627\u0644\u0623\u0648\u0644 \u0625\u062C\u0628\u0627\u0631\u064A\u060C \u0648\u064A\u0645\u0643\u0646\u0643 \u062A\u0639\u062F\u064A\u0644\u0647 \u0623\u0648 \u0625\u064A\u0642\u0627\u0641 \u062A\u0641\u0639\u064A\u0644 \u0627\u0644\u0628\u0631\u0646\u062F \u0628\u062F\u0644\u0627\u064B \u0645\u0646 \u0630\u0644\u0643.`
          }
        },
        400,
        request
      );
    }
    return successJson(
      {
        message: "\u062A\u0645 \u062D\u0630\u0641 \u0627\u0644\u0646\u0637\u0627\u0642 \u0628\u0646\u062C\u0627\u062D \u0645\u0646 \u0628\u0648\u0631\u0635\u0629 \u0627\u0644\u0637\u0627\u0642\u0629",
        deleted_id: resourceId,
        brand: target.brand
      },
      200,
      request
    );
  }
  if (method === "PUT" || method === "PATCH") {
    const adminAuth = await authorizeEnergyExchangeAdmin(request, env);
    if (!adminAuth.allowed) return adminAuth.response;
    let body;
    try {
      body = await request.json();
    } catch {
      return errorJson("Invalid JSON payload in request body", 400, request);
    }
    const targetId = resourceId || body.price_id || body.brand;
    if (!targetId) {
      return errorJson("Price ID or Brand required for update", 400, request);
    }
    const pricePerWatt = Number(body.price_per_watt ?? body.pricePerWatt);
    if (!Number.isFinite(pricePerWatt) || pricePerWatt <= 0 || pricePerWatt > 200) {
      return errorJson("Invalid price_per_watt. Must be a valid positive number between 0 and 200.", 400, request);
    }
    const roundedPrice = parseFloat(pricePerWatt.toFixed(2));
    const updatedBy = adminAuth.email || adminAuth.uid || "admin";
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const minWattage = body.min_wattage !== void 0 && body.min_wattage !== null ? Number(body.min_wattage) : null;
    const maxWattage = body.max_wattage !== void 0 && body.max_wattage !== null ? Number(body.max_wattage) : null;
    let existing = await env.DB.prepare("SELECT * FROM energy_exchange_prices WHERE price_id = ?").bind(targetId).first();
    if (!existing && !targetId.startsWith("RANGE_") && !targetId.startsWith("PRICE_")) {
      existing = await env.DB.prepare(
        "SELECT * FROM energy_exchange_prices WHERE brand = ? COLLATE NOCASE AND min_wattage IS NULL"
      ).bind(targetId).first();
    }
    const brandResolution = resolveApprovedSolarBrand(body.brand || existing?.brand || targetId);
    if (!brandResolution.valid || !brandResolution.brand) {
      return errorJson(brandResolution.error || "\u0627\u0644\u0639\u0644\u0627\u0645\u0629 \u0627\u0644\u062A\u062C\u0627\u0631\u064A\u0629 \u063A\u064A\u0631 \u0645\u0639\u062A\u0645\u062F\u0629.", 400, request);
    }
    const brand = brandResolution.brand;
    const hasIsActiveCol = await hasEnergyExchangeIsActiveColumn(env.DB);
    const activeResolution = await resolveBrandActiveFlagForSingleWrite(
      env.DB,
      brand,
      body,
      hasIsActiveCol,
      request
    );
    if (!activeResolution.ok && activeResolution.response) return activeResolution.response;
    const currentPriceId = existing?.price_id || null;
    const finalPriceId = existing && minWattage !== null && maxWattage !== null ? existing.price_id.startsWith("RANGE_") && (!body.price_id || body.price_id === existing.price_id) ? buildRangePriceId(brand, minWattage, maxWattage) : existing.price_id : existing?.price_id || body.price_id || (minWattage !== null && maxWattage !== null ? buildRangePriceId(brand, minWattage, maxWattage) : normalizeBrandToPriceId(brand));
    if (minWattage !== null || maxWattage !== null) {
      if (minWattage === null || maxWattage === null || !Number.isInteger(minWattage) || !Number.isInteger(maxWattage) || minWattage <= 0 || minWattage >= maxWattage) {
        return errorJson("\u064A\u0631\u062C\u0649 \u0625\u062F\u062E\u0627\u0644 \u0646\u0637\u0627\u0642 \u0642\u062F\u0631\u0629 \u0635\u062D\u064A\u062D \u0628\u0627\u0644\u0648\u0627\u062A (\u062D\u062F \u0623\u062F\u0646\u0649 > 0 \u0648\u0623\u0642\u0644 \u062A\u0645\u0627\u0645\u0627\u064B \u0645\u0646 \u0627\u0644\u062D\u062F \u0627\u0644\u0623\u0642\u0635\u0649).", 400, request);
      }
      if (existing && currentPriceId) {
        const effectiveUpdateActive = activeResolution.isExplicit ? activeResolution.isActive : existing.is_active === void 0 || existing.is_active === null ? activeResolution.isActive : Number(existing.is_active) === 0 ? 0 : 1;
        const updateResult = hasIsActiveCol ? await env.DB.prepare(
          `UPDATE energy_exchange_prices
               SET
                 price_id = ?,
                 brand = ?,
                 min_wattage = ?,
                 max_wattage = ?,
                 price_per_watt = ?,
                 is_active = ?,
                 effective_date = DATE('now'),
                 updated_at = datetime('now'),
                 updated_by = ?
               WHERE price_id = ?
                 AND NOT EXISTS (
                   SELECT 1 FROM energy_exchange_prices
                   WHERE price_id = ? AND price_id != ?
                 )
                 AND NOT EXISTS (
                   SELECT 1 FROM energy_exchange_prices
                   WHERE brand = ? COLLATE NOCASE
                     AND price_id != ?
                     AND min_wattage IS NOT NULL
                     AND max_wattage IS NOT NULL
                     AND min_wattage <= ?
                     AND max_wattage >= ?
                 )`
        ).bind(
          finalPriceId,
          brand,
          minWattage,
          maxWattage,
          roundedPrice,
          effectiveUpdateActive,
          updatedBy,
          currentPriceId,
          finalPriceId,
          currentPriceId,
          brand,
          currentPriceId,
          maxWattage,
          minWattage
        ).run() : await env.DB.prepare(
          `UPDATE energy_exchange_prices
               SET
                 price_id = ?,
                 brand = ?,
                 min_wattage = ?,
                 max_wattage = ?,
                 price_per_watt = ?,
                 effective_date = DATE('now'),
                 updated_at = datetime('now'),
                 updated_by = ?
               WHERE price_id = ?
                 AND NOT EXISTS (
                   SELECT 1 FROM energy_exchange_prices
                   WHERE price_id = ? AND price_id != ?
                 )
                 AND NOT EXISTS (
                   SELECT 1 FROM energy_exchange_prices
                   WHERE brand = ? COLLATE NOCASE
                     AND price_id != ?
                     AND min_wattage IS NOT NULL
                     AND max_wattage IS NOT NULL
                     AND min_wattage <= ?
                     AND max_wattage >= ?
                 )`
        ).bind(
          finalPriceId,
          brand,
          minWattage,
          maxWattage,
          roundedPrice,
          updatedBy,
          currentPriceId,
          finalPriceId,
          currentPriceId,
          brand,
          currentPriceId,
          maxWattage,
          minWattage
        ).run();
        const changes = updateResult.meta?.changes ?? updateResult.changes ?? 0;
        if (changes > 0) {
          return successJson(
            {
              message: "\u062A\u0645 \u062A\u062D\u062F\u064A\u062B \u0646\u0637\u0627\u0642 \u0627\u0644\u0633\u0639\u0631 \u0628\u0646\u062C\u0627\u062D \u0641\u064A \u0628\u0648\u0631\u0635\u0629 \u0627\u0644\u0637\u0627\u0642\u0629",
              price_id: finalPriceId,
              brand,
              min_wattage: minWattage,
              max_wattage: maxWattage,
              price_per_watt: roundedPrice,
              is_active: effectiveUpdateActive,
              updated_at: nowIso,
              updated_by: updatedBy
            },
            200,
            request
          );
        }
        const collidingId = finalPriceId !== currentPriceId ? await env.DB.prepare("SELECT price_id FROM energy_exchange_prices WHERE price_id = ?").bind(finalPriceId).first() : null;
        if (collidingId) {
          return errorJson(`\u0631\u0645\u0632 \u0627\u0644\u0646\u0637\u0627\u0642 \u0627\u0644\u062C\u062F\u064A\u062F (${finalPriceId}) \u0645\u0633\u062A\u062E\u062F\u0645 \u0628\u0627\u0644\u0641\u0639\u0644 \u0644\u0633\u062C\u0644 \u0622\u062E\u0631.`, 409, request);
        }
        return errorJson(
          `\u062A\u0639\u0630\u0631 \u0627\u0644\u062A\u0639\u062F\u064A\u0644: \u0646\u0637\u0627\u0642 \u0627\u0644\u0642\u062F\u0631\u0629 (${minWattage} - ${maxWattage} \u0648\u0627\u062A) \u064A\u062A\u062F\u0627\u062E\u0644 \u0645\u0639 \u0646\u0637\u0627\u0642 \u0645\u0648\u062C\u0648\u062F \u0644\u0645\u0627\u0631\u0643\u0629 ${brand}`,
          409,
          request
        );
      }
      const insertResult = hasIsActiveCol ? await env.DB.prepare(
        `INSERT INTO energy_exchange_prices (
               price_id, category, brand, product_type, price_per_watt, currency, min_wattage, max_wattage, is_active, effective_date, updated_at, updated_by
             )
             SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, DATE('now'), datetime('now'), ?
             WHERE NOT EXISTS (
               SELECT 1 FROM energy_exchange_prices
               WHERE price_id = ?
             )
             AND NOT EXISTS (
               SELECT 1 FROM energy_exchange_prices
               WHERE brand = ? COLLATE NOCASE
                 AND min_wattage IS NOT NULL
                 AND max_wattage IS NOT NULL
                 AND min_wattage <= ?
                 AND max_wattage >= ?
             )
             AND (
               SELECT COUNT(*) FROM energy_exchange_prices
               WHERE brand = ? COLLATE NOCASE
                 AND min_wattage IS NOT NULL
                 AND max_wattage IS NOT NULL
             ) < 3`
      ).bind(
        finalPriceId,
        body.category || "panels",
        brand,
        body.product_type || "Solar Panel",
        roundedPrice,
        body.currency || "EGP",
        minWattage,
        maxWattage,
        activeResolution.isActive,
        updatedBy,
        finalPriceId,
        brand,
        maxWattage,
        minWattage,
        brand
      ).run() : await env.DB.prepare(
        `INSERT INTO energy_exchange_prices (
               price_id, category, brand, product_type, price_per_watt, currency, min_wattage, max_wattage, effective_date, updated_at, updated_by
             )
             SELECT ?, ?, ?, ?, ?, ?, ?, ?, DATE('now'), datetime('now'), ?
             WHERE NOT EXISTS (
               SELECT 1 FROM energy_exchange_prices
               WHERE price_id = ?
             )
             AND NOT EXISTS (
               SELECT 1 FROM energy_exchange_prices
               WHERE brand = ? COLLATE NOCASE
                 AND min_wattage IS NOT NULL
                 AND max_wattage IS NOT NULL
                 AND min_wattage <= ?
                 AND max_wattage >= ?
             )
             AND (
               SELECT COUNT(*) FROM energy_exchange_prices
               WHERE brand = ? COLLATE NOCASE
                 AND min_wattage IS NOT NULL
                 AND max_wattage IS NOT NULL
             ) < 3`
      ).bind(
        finalPriceId,
        body.category || "panels",
        brand,
        body.product_type || "Solar Panel",
        roundedPrice,
        body.currency || "EGP",
        minWattage,
        maxWattage,
        updatedBy,
        finalPriceId,
        brand,
        maxWattage,
        minWattage,
        brand
      ).run();
      const insertChanges = insertResult.meta?.changes ?? insertResult.changes ?? 0;
      if (insertChanges === 0) {
        const duplicateIdRow = await env.DB.prepare("SELECT price_id FROM energy_exchange_prices WHERE price_id = ?").bind(finalPriceId).first();
        if (duplicateIdRow) {
          return errorJson(`\u0631\u0645\u0632 \u0627\u0644\u0633\u0639\u0631 \u0645\u0641\u062A\u0627\u062D \u0645\u0643\u0631\u0631: ${finalPriceId}`, 409, request);
        }
        const countRow = await env.DB.prepare(
          "SELECT COUNT(*) as cnt FROM energy_exchange_prices WHERE brand = ? COLLATE NOCASE AND min_wattage IS NOT NULL AND max_wattage IS NOT NULL"
        ).bind(brand).first();
        if (countRow && countRow.cnt >= 3) {
          return errorJson(`\u0627\u0644\u062D\u062F \u0627\u0644\u0623\u0642\u0635\u0649 \u0644\u0644\u0646\u0637\u0627\u0642\u0627\u062A \u0647\u0648 3 \u0646\u0637\u0627\u0642\u0627\u062A \u0644\u0643\u0644 \u0639\u0644\u0627\u0645\u0629 \u062A\u062C\u0627\u0631\u064A\u0629 (${brand}).`, 400, request);
        }
        return errorJson(`\u062A\u0639\u0630\u0631 \u0627\u0644\u0625\u0636\u0627\u0641\u0629: \u0646\u0637\u0627\u0642 \u0627\u0644\u0642\u062F\u0631\u0629 (${minWattage} - ${maxWattage} \u0648\u0627\u062A) \u064A\u062A\u062F\u0627\u062E\u0644 \u0645\u0639 \u0646\u0637\u0627\u0642 \u0645\u0648\u062C\u0648\u062F \u0644\u0645\u0627\u0631\u0643\u0629 ${brand}`, 409, request);
      }
      return successJson(
        {
          message: "\u062A\u0645 \u0625\u0636\u0627\u0641\u0629 \u0648\u062A\u062D\u062F\u064A\u062B \u0646\u0637\u0627\u0642 \u0627\u0644\u0633\u0639\u0631 \u0628\u0646\u062C\u0627\u062D \u0641\u064A \u0628\u0648\u0631\u0635\u0629 \u0627\u0644\u0637\u0627\u0642\u0629",
          price_id: finalPriceId,
          brand,
          min_wattage: minWattage,
          max_wattage: maxWattage,
          price_per_watt: roundedPrice,
          is_active: activeResolution.isActive,
          updated_at: nowIso,
          updated_by: updatedBy
        },
        200,
        request
      );
    }
    if (existing) {
      await env.DB.prepare(
        `UPDATE energy_exchange_prices SET
          price_per_watt = ?,
          effective_date = DATE('now'),
          updated_at = datetime('now'),
          updated_by = ?
         WHERE price_id = ?`
      ).bind(roundedPrice, updatedBy, existing.price_id).run();
      return successJson(
        {
          message: "Price updated successfully in Cloudflare D1",
          price_id: existing.price_id,
          brand: existing.brand,
          price_per_watt: roundedPrice,
          updated_at: nowIso,
          updated_by: updatedBy
        },
        200,
        request
      );
    }
    return errorJson("\u064A\u062C\u0628 \u062A\u062D\u062F\u064A\u062F \u0646\u0637\u0627\u0642 \u0627\u0644\u0642\u062F\u0631\u0629 (\u0627\u0644\u062D\u062F \u0627\u0644\u0623\u062F\u0646\u0649 \u0648\u0627\u0644\u0623\u0642\u0635\u0649 \u0628\u0627\u0644\u0648\u0627\u062A) \u0639\u0646\u062F \u0625\u0646\u0634\u0627\u0621 \u0633\u062C\u0644 \u062C\u062F\u064A\u062F.", 400, request);
  }
  if (method === "POST") {
    const adminAuth = await authorizeEnergyExchangeAdmin(request, env);
    if (!adminAuth.allowed) return adminAuth.response;
    let body;
    try {
      body = await request.json();
    } catch {
      return errorJson("Invalid JSON payload in request body", 400, request);
    }
    const updatedBy = adminAuth.email || adminAuth.uid || "admin";
    const brandResolution = resolveApprovedSolarBrand(body.brand);
    if (!brandResolution.valid || !brandResolution.brand) {
      return errorJson(brandResolution.error || "\u0627\u0644\u0639\u0644\u0627\u0645\u0629 \u0627\u0644\u062A\u062C\u0627\u0631\u064A\u0629 \u063A\u064A\u0631 \u0645\u0639\u062A\u0645\u062F\u0629.", 400, request);
    }
    const brand = brandResolution.brand;
    const minWattage = body.min_wattage !== void 0 && body.min_wattage !== null ? Number(body.min_wattage) : null;
    const maxWattage = body.max_wattage !== void 0 && body.max_wattage !== null ? Number(body.max_wattage) : null;
    if (minWattage === null || maxWattage === null || !Number.isInteger(minWattage) || !Number.isInteger(maxWattage) || minWattage <= 0 || minWattage >= maxWattage) {
      return errorJson("\u064A\u0631\u062C\u0649 \u0625\u062F\u062E\u0627\u0644 \u0646\u0637\u0627\u0642 \u0642\u062F\u0631\u0629 \u0635\u062D\u064A\u062D \u0628\u0627\u0644\u0648\u0627\u062A (\u062D\u062F \u0623\u062F\u0646\u0649 > 0 \u0648\u0623\u0642\u0644 \u062A\u0645\u0627\u0645\u0627\u064B \u0645\u0646 \u0627\u0644\u062D\u062F \u0627\u0644\u0623\u0642\u0635\u0649).", 400, request);
    }
    const pricePerWatt = Number(body.price_per_watt ?? body.pricePerWatt);
    if (!Number.isFinite(pricePerWatt) || pricePerWatt <= 0 || pricePerWatt > 200) {
      return errorJson("Invalid pricePerWatt. Must be a valid positive number between 0 and 200.", 400, request);
    }
    const hasIsActiveCol = await hasEnergyExchangeIsActiveColumn(env.DB);
    const activeResolution = await resolveBrandActiveFlagForSingleWrite(
      env.DB,
      brand,
      body,
      hasIsActiveCol,
      request
    );
    if (!activeResolution.ok && activeResolution.response) return activeResolution.response;
    const roundedPrice = parseFloat(pricePerWatt.toFixed(2));
    const priceId = body.price_id || buildRangePriceId(brand, minWattage, maxWattage);
    const insertResult = hasIsActiveCol ? await env.DB.prepare(
      `INSERT INTO energy_exchange_prices (
             price_id, category, brand, product_type, price_per_watt, currency, min_wattage, max_wattage, is_active, effective_date, updated_at, updated_by
           )
           SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, DATE('now'), datetime('now'), ?
           WHERE NOT EXISTS (
             SELECT 1 FROM energy_exchange_prices
             WHERE price_id = ?
           )
           AND NOT EXISTS (
             SELECT 1 FROM energy_exchange_prices
             WHERE brand = ? COLLATE NOCASE
               AND min_wattage IS NOT NULL
               AND max_wattage IS NOT NULL
               AND min_wattage <= ?
               AND max_wattage >= ?
           )
           AND (
             SELECT COUNT(*) FROM energy_exchange_prices
             WHERE brand = ? COLLATE NOCASE
               AND min_wattage IS NOT NULL
               AND max_wattage IS NOT NULL
           ) < 3`
    ).bind(
      priceId,
      body.category || "panels",
      brand,
      body.product_type || "Solar Panel",
      roundedPrice,
      body.currency || "EGP",
      minWattage,
      maxWattage,
      activeResolution.isActive,
      updatedBy,
      priceId,
      brand,
      maxWattage,
      minWattage,
      brand
    ).run() : await env.DB.prepare(
      `INSERT INTO energy_exchange_prices (
             price_id, category, brand, product_type, price_per_watt, currency, min_wattage, max_wattage, effective_date, updated_at, updated_by
           )
           SELECT ?, ?, ?, ?, ?, ?, ?, ?, DATE('now'), datetime('now'), ?
           WHERE NOT EXISTS (
             SELECT 1 FROM energy_exchange_prices
             WHERE price_id = ?
           )
           AND NOT EXISTS (
             SELECT 1 FROM energy_exchange_prices
             WHERE brand = ? COLLATE NOCASE
               AND min_wattage IS NOT NULL
               AND max_wattage IS NOT NULL
               AND min_wattage <= ?
               AND max_wattage >= ?
           )
           AND (
             SELECT COUNT(*) FROM energy_exchange_prices
             WHERE brand = ? COLLATE NOCASE
               AND min_wattage IS NOT NULL
               AND max_wattage IS NOT NULL
           ) < 3`
    ).bind(
      priceId,
      body.category || "panels",
      brand,
      body.product_type || "Solar Panel",
      roundedPrice,
      body.currency || "EGP",
      minWattage,
      maxWattage,
      updatedBy,
      priceId,
      brand,
      maxWattage,
      minWattage,
      brand
    ).run();
    const changes = insertResult.meta?.changes ?? insertResult.changes ?? 0;
    if (changes === 0) {
      const checkExistingId = await env.DB.prepare("SELECT price_id FROM energy_exchange_prices WHERE price_id = ?").bind(priceId).first();
      if (checkExistingId) {
        return errorJson(`\u0631\u0645\u0632 \u0627\u0644\u0633\u0639\u0631 \u0645\u0641\u062A\u0627\u062D \u0645\u0643\u0631\u0631: ${priceId}`, 409, request);
      }
      const countRow = await env.DB.prepare(
        "SELECT COUNT(*) as cnt FROM energy_exchange_prices WHERE brand = ? COLLATE NOCASE AND min_wattage IS NOT NULL AND max_wattage IS NOT NULL"
      ).bind(brand).first();
      if (countRow && countRow.cnt >= 3) {
        return errorJson(`\u0627\u0644\u062D\u062F \u0627\u0644\u0623\u0642\u0635\u0649 \u0644\u0644\u0646\u0637\u0627\u0642\u0627\u062A \u0647\u0648 3 \u0646\u0637\u0627\u0642\u0627\u062A \u0644\u0643\u0644 \u0639\u0644\u0627\u0645\u0629 \u062A\u062C\u0627\u0631\u064A\u0629 (${brand}).`, 400, request);
      }
      return errorJson(`\u062A\u0639\u0630\u0631 \u0627\u0644\u0625\u0636\u0627\u0641\u0629: \u0646\u0637\u0627\u0642 \u0627\u0644\u0642\u062F\u0631\u0629 (${minWattage} - ${maxWattage} \u0648\u0627\u062A) \u064A\u062A\u062F\u0627\u062E\u0644 \u0645\u0639 \u0646\u0637\u0627\u0642 \u0645\u0648\u062C\u0648\u062F \u0644\u0640 ${brand}`, 409, request);
    }
    return successJson(
      {
        message: "\u062A\u0645 \u0625\u0636\u0627\u0641\u0629 \u0646\u0637\u0627\u0642 \u0627\u0644\u0633\u0639\u0631 \u0628\u0646\u062C\u0627\u062D \u0641\u064A \u0628\u0648\u0631\u0635\u0629 \u0627\u0644\u0637\u0627\u0642\u0629",
        price_id: priceId,
        brand,
        min_wattage: minWattage,
        max_wattage: maxWattage,
        price_per_watt: roundedPrice,
        is_active: activeResolution.isActive,
        updated_by: updatedBy
      },
      200,
      request
    );
  }
  return errorJson(`Method ${method} not allowed for /energy-exchange`, 405, request);
}
__name(handleEnergyExchange, "handleEnergyExchange");
export {
  ALLOWED_ORIGINS,
  EXCLUDED_ADMIN_EMAILS,
  PRODUCT_ADMIN_EMAILS,
  PRODUCT_ADMIN_UIDS,
  authenticateUser,
  authorizeEnergyExchangeAdmin,
  authorizeProductWrite,
  index_default as default,
  fetchAuthoritativeFirestoreUser,
  getCorsHeaders,
  getGoogleOAuth2AccessToken,
  hasOwnerUidColumn,
  isOriginAllowed,
  optionalAuthenticateUser,
  requireAdmin,
  verifyFirebaseIdToken,
  verifyWorkerProductPublisher
};
