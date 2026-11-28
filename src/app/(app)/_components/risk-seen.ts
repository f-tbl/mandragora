/** When the user last opened /riesgo, to tell which alerts are new. */
export const RISK_SEEN_KEY = "mandragora:risk-seen";
export const RISK_SEEN_EVENT = "mandragora:risk-seen";

export function unseenCount(alertDates: string[]) {
  let seen = "";
  try {
    seen = localStorage.getItem(RISK_SEEN_KEY) ?? "";
  } catch {}
  return alertDates.filter((d) => d > seen).length;
}
