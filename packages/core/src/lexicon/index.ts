import type { Extractor } from "../contracts";

export const ruleExtractor: Extractor = {
  name: "rules",
  extract: async (request) => ({ intent: "unclear", heard: request.transcript, reason: "rule extractor not implemented" }),
};
