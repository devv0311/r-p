"use client";

import { useCallback, useSyncExternalStore } from "react";

const noopSubscribe = () => () => {};

/**
 * Matches a media query.
 *
 * `useSyncExternalStore` rather than state-in-an-effect: the server
 * snapshot is always `false`, so hydration matches, and the real value
 * arrives on the first client read instead of one render late.
 *
 * Callers must treat `false` as the safe baseline and use `true` only
 * to *upgrade* behaviour — never to gate content.
 */
export function useMediaQuery(query: string) {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", onChange);
      return () => media.removeEventListener("change", onChange);
    },
    [query],
  );

  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/**
 * Reads a client-only value (navigator flags and the like) without
 * tripping hydration. Returns `server` until the client reads it.
 * `getClient` must return a primitive, or a stable reference.
 */
export function useClientValue<T>(getClient: () => T, server: T): T {
  return useSyncExternalStore(noopSubscribe, getClient, () => server);
}

/**
 * Hydration-safe `prefers-reduced-motion`.
 *
 * Motion's own `useReducedMotion` reads matchMedia during the first
 * client render, so a visitor with the preference on gets a client
 * tree that doesn't match the server's — React throws a hydration
 * mismatch and regenerates the whole tree. Several components here
 * branch *structurally* on this value (the strip becomes a grid, the
 * hero video isn't rendered at all), which makes that mismatch
 * expensive rather than cosmetic.
 *
 * Going through useSyncExternalStore means the server snapshot is
 * always `false`, hydration matches, and the preference is applied on
 * the very next render — the sanctioned way to read a client-only
 * value. CSS in globals.css covers the same preference for anything
 * that doesn't need JS at all.
 */
export function usePrefersReducedMotion() {
  return useMediaQuery("(prefers-reduced-motion: reduce)");
}
