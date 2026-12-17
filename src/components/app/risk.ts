/** The dot of each risk level. Plain module: the server screen and the client list both read it. */
export const RISK_DOT = {
  high: "danger",
  medium: "warning",
  low: "info",
  none: "success",
} as const;
export type Risk = keyof typeof RISK_DOT;
