"use client";

import { useCallback, useSyncExternalStore } from "react";

const subscribeReady = () => () => {};
const clientReady = () => true;
const serverReady = () => false;

/** O primeiro render do cliente coincide com o HTML entregue pelo servidor. */
export function useClientReady() {
  return useSyncExternalStore(subscribeReady, clientReady, serverReady);
}

export function useMediaQuery(query: string, serverValue = false) {
  const subscribe = useCallback((notify: () => void) => {
    const media = window.matchMedia(query);
    media.addEventListener("change", notify);
    return () => media.removeEventListener("change", notify);
  }, [query]);
  const snapshot = useCallback(() => window.matchMedia(query).matches, [query]);
  const serverSnapshot = useCallback(() => serverValue, [serverValue]);
  return useSyncExternalStore(subscribe, snapshot, serverSnapshot);
}
