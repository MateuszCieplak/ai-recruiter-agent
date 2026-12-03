// Publiczne API modułu bezpieczeństwa (kontrakt: docs/contracts.md).
export type { Principal } from "./auth";
export type { GuardResult } from "./guard";
export { guardRequest } from "./guard";
export { validateQuestion } from "./input";
export { recordUsage } from "./budget";
export { filterOutput, getCanary, BLOCKED_MESSAGE } from "./output";

// Pomocnicze (poza kontraktem, do użycia przez route handlery):
export { errorResponse, logError, type ErrorCode } from "./errors";
export { getClientIp, isJsonContentType, isSameOrigin } from "./request";
