import { describe, expect, it } from "vitest";
import { estimateSubscriptionReceiptCents, estimateSubscriptionUsageCents } from "./subscription-usage-pricing.js";

describe("subscription usage pricing", () => {
  it("prices ordinary input, cache reads, cache writes, and output separately", () => {
    expect(estimateSubscriptionUsageCents("anthropic", "anthropic/claude-sonnet-5", {
      inputTokens: 2000, cachedInputTokens: 1000, cacheWriteTokens: 1000, outputTokens: 1000,
    })).toBe("1.6200000");
  });

  it("combines different model prices and keeps unsupported models unknown", () => {
    const receipt = {
      provider: "anthropic", billingType: "subscription_included", usageBasis: "per_run" as const,
      usage: { inputTokens: 0, outputTokens: 2000 },
      usageByModel: [
        { model: "claude-sonnet-5", usage: { inputTokens: 0, outputTokens: 1000 }, costUsd: 0 },
        { model: "claude-opus-5-5", usage: { inputTokens: 0, outputTokens: 1000 }, costUsd: 0 },
      ],
    };
    expect(estimateSubscriptionReceiptCents(receipt)).toBe("3.0000000");
    expect(estimateSubscriptionReceiptCents({ ...receipt, billingType: "subscription_overage" })).toBeNull();
    expect(estimateSubscriptionReceiptCents({ ...receipt, usageBasis: "session_cumulative" })).toBeNull();
    expect(estimateSubscriptionReceiptCents({ ...receipt, usage: { ...receipt.usage, cacheWriteTokens: 1 } })).toBeNull();
    expect(estimateSubscriptionReceiptCents({ ...receipt, usage: { inputTokens: 0, outputTokens: 0 }, usageByModel: [] })).toBe("0.0000000");
    expect(estimateSubscriptionUsageCents("anthropic", "fixture-unpriced-model", receipt.usage)).toBeNull();
  });
});
