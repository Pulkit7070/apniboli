import type { FormEngine } from "../contracts";

const notImplemented = (): never => {
  throw new Error("engine not implemented");
};

export const engine: FormEngine = {
  start: notImplemented,
  visibleFields: notImplemented,
  apply: notImplemented,
  isComplete: notImplemented,
  summary: notImplemented,
  toRecord: notImplemented,
};
