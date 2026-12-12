import { useEffect, useState } from "react";
import { supabase } from "./supabase";

export const INSTANTO_DELAY_SETTING = "instanto_delay_hours";
export function instantoDelayHours(value: unknown): 0 | 1 | 3 {
  return value === 1 || value === "1" ? 1 : value === 3 || value === "3" ? 3 : 0;
}
export function instantoBenefit(value: unknown): string {
  const hours = instantoDelayHours(value);
  return hours === 0 ? "instant approval and wallet credit" : `approval and wallet credit in about ${hours} ${hours === 1 ? "hour" : "hours"}`;
}
export function useInstantoDelay(enabled = true) {
  const [hours, setHours] = useState<0 | 1 | 3>(0);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    supabase.from("settings").select("value").eq("key", INSTANTO_DELAY_SETTING).maybeSingle().then(({ data }) => {
      if (active) setHours(instantoDelayHours(data?.value));
    });
    return () => { active = false; };
  }, [enabled]);
  return hours;
}
