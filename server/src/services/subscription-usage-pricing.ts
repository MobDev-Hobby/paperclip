import type { AdapterUsageCheckpoint, UsageSummary } from "@paperclipai/adapter-utils";
import { addCents, unitsToCents, usdToUnits } from "@paperclipai/shared";
import { priceAnthropicReceipt } from "./anthropic-pricing.js";
import { priceCodexReceipt } from "./codex-pricing.js";

export function estimateSubscriptionUsageCents(
  provider: string | null | undefined,
  model: string | null | undefined,
  usage: UsageSummary,
): string | null {
  if (provider !== "openai" && provider !== "anthropic") return null;
  const modelName = model?.startsWith(`${provider}/`) ? model.slice(provider.length + 1) : model;
  const estimate = priceAnthropicReceipt(priceCodexReceipt({
    complete: true,
    provider,
    biller: provider,
    model: modelName,
    billingType: "metered_api",
    usageBasis: "per_run",
    usage: {
      ...usage,
      cachedInputTokens: usage.cachedInputTokens ?? 0,
      cacheWriteTokens: usage.cacheWriteTokens ?? 0,
    },
  }));
  return estimate.costUsdExact == null ? null : unitsToCents(usdToUnits(estimate.costUsdExact));
}

export function estimateSubscriptionReceiptCents(
  receipt: Pick<AdapterUsageCheckpoint, "provider" | "model" | "usage" | "usageBasis" | "usageByModel">
    & { billingType?: string | null },
): string | null {
  if (!["subscription_included", "subscription"].includes(receipt.billingType ?? "")
    || receipt.usageBasis !== "per_run" || !receipt.usage) return null;
  const parts = receipt.usageByModel?.length ? receipt.usageByModel : [{ model: receipt.model, usage: receipt.usage }];
  const usage = receipt.usage;
  if (receipt.usageByModel?.length && !(["inputTokens", "cachedInputTokens", "cacheWriteTokens", "outputTokens"] as const)
    .every(key => parts.reduce((sum, part) => sum + (part.usage[key] ?? 0), 0) === (usage[key] ?? 0))) return null;
  if ([usage.inputTokens, usage.cachedInputTokens, usage.cacheWriteTokens, usage.outputTokens].every(tokens => !tokens)) return addCents();
  const estimates: string[] = [];
  for (const part of parts) {
    const amount = estimateSubscriptionUsageCents(receipt.provider, part.model, part.usage);
    if (amount === null) return null;
    estimates.push(amount);
  }
  return addCents(...estimates);
}
