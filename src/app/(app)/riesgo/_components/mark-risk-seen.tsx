"use client";

import { useEffect } from "react";
import { RISK_SEEN_EVENT, RISK_SEEN_KEY } from "../../_components/risk-seen";

/** Visiting /riesgo clears the menu badge: the alerts shown here are no longer new. */
export function MarkRiskSeen() {
  useEffect(() => {
    try {
      localStorage.setItem(RISK_SEEN_KEY, new Date().toISOString());
    } catch {}
    window.dispatchEvent(new Event(RISK_SEEN_EVENT));
  }, []);
  return null;
}
