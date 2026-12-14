import type { UserLocation } from "../types";

let cachedLocation: { loc: UserLocation; ts: number } | null = null;
const CACHE_TTL_MS = 5 * 60 * 1000;

export function getCachedUserLocation(): UserLocation | null {
  if (!cachedLocation) return null;
  if (Date.now() - cachedLocation.ts > CACHE_TTL_MS) {
    return null;
  }
  return cachedLocation.loc;
}

export async function getGeoPermissionState(): Promise<"granted" | "prompt" | "denied" | "unsupported"> {
  if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
    return "unsupported";
  }
  try {
    if (navigator.permissions?.query) {
      const status = await navigator.permissions.query({ name: "geolocation" });
      return status.state;
    }
  } catch {
    // Permissions API may not support geolocation query in some browsers
  }
  return "prompt";
}

export function requestBrowserLocation(timeoutMs = 7000): Promise<UserLocation | null> {
  const existing = getCachedUserLocation();
  if (existing) {
    return Promise.resolve(existing);
  }

  if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const loc: UserLocation = {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
          accuracy: Math.round(pos.coords.accuracy),
        };
        cachedLocation = { loc, ts: Date.now() };
        resolve(loc);
      },
      () => {
        resolve(null);
      },
      {
        enableHighAccuracy: false,
        timeout: timeoutMs,
        maximumAge: CACHE_TTL_MS,
      }
    );
  });
}
