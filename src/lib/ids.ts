import { sanitiseTrack } from "./tracks";
import type { Track } from "./types";

export function createId(prefix: string): string {
  const cryptoObject = globalThis.crypto;
  if (cryptoObject && typeof cryptoObject.randomUUID === "function") {
    return `${prefix}-${cryptoObject.randomUUID()}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 10)}`;
}

export function cloneTrack(track: Track): Track {
  return sanitiseTrack({ ...track });
}
