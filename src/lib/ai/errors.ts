export type AiErrorCode = "missing-key" | "upstream" | "format";

export class AiError extends Error {
  readonly code: AiErrorCode;

  constructor(message: string, code: AiErrorCode) {
    super(message);
    this.name = "AiError";
    this.code = code;
  }
}
