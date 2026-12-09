import { parseCamelotKey } from "./camelot";
import type { CamelotKey, ParsedTrackName } from "./types";

export const AUDIO_EXTENSIONS = [".mp3", ".wav", ".flac", ".m4a", ".ogg"] as const;
export const AUDIO_ACCEPT = AUDIO_EXTENSIONS.join(",");

export interface FileLike {
  name: string;
  size: number;
  lastModified: number;
  webkitRelativePath?: string;
}

export function fileExtension(name: string): string {
  const index = name.lastIndexOf(".");
  return index >= 0 ? name.slice(index).toLowerCase() : "";
}

export function isSupportedAudioFile(name: string): boolean {
  return (AUDIO_EXTENSIONS as readonly string[]).includes(fileExtension(name));
}

export function filterAudioFiles<T extends FileLike>(files: T[]): T[] {
  return files.filter((file) => isSupportedAudioFile(file.name));
}

/** Stable cache key: path + name + size + modified time. */
export function fileFingerprint(file: FileLike): string {
  const path = file.webkitRelativePath && file.webkitRelativePath.length > 0
    ? file.webkitRelativePath
    : file.name;
  return `${path}::${file.size}::${file.lastModified}`;
}

/** Short, deterministic, storage-safe id derived from the fingerprint. */
export function hashString(value: string): string {
  let hash = 5381;
  for (let index = 0; index < value.length; index += 1) {
    hash = ((hash << 5) + hash + value.charCodeAt(index)) >>> 0;
  }
  return hash.toString(36).padStart(7, "0");
}

export function trackIdForFingerprint(fingerprint: string): string {
  return `local-${hashString(fingerprint)}`;
}

function stripExtension(name: string): string {
  const index = name.lastIndexOf(".");
  return index > 0 ? name.slice(0, index) : name;
}

function cleanName(value: string): string {
  return value
    .replace(/[_]+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^[\s\-–—.|]+|[\s\-–—.|]+$/g, "")
    .trim();
}

const BPM_LABEL_PATTERN =
  /(?:^|[\s._\-([{])(\d{2,3}(?:\.\d)?)\s*bpm(?=$|[\s._\-\])}])/i;
const BPM_BRACKET_PATTERN = /[[(]\s*(\d{2,3}(?:\.\d)?)\s*[\])]/;
const CAMELOT_PATTERN =
  /(?:^|[\s._\-([{])((?:1[0-2]|[1-9])[AB])(?=$|[\s._\-\])}])/i;

function extractBpm(raw: string): { value: number | null; match: string | null } {
  const labelled = raw.match(BPM_LABEL_PATTERN);
  if (labelled) {
    const value = Number(labelled[1]);
    if (Number.isFinite(value) && value >= 40 && value <= 250) {
      return { value, match: labelled[0] };
    }
  }
  const bracketed = raw.match(BPM_BRACKET_PATTERN);
  if (bracketed) {
    const value = Number(bracketed[1]);
    if (Number.isFinite(value) && value >= 60 && value <= 220) {
      return { value, match: bracketed[0] };
    }
  }
  return { value: null, match: null };
}

function extractKey(raw: string): { value: CamelotKey | null; match: string | null } {
  const labelled = raw.match(CAMELOT_PATTERN);
  if (labelled) {
    const key = parseCamelotKey(labelled[1]);
    if (key) return { value: key, match: labelled[0] };
  }
  return { value: null, match: null };
}

/**
 * Best-effort filename parser.
 *
 * Handles "Artist - Title (128 BPM) 8A", "Artist_Title_124.5_11B",
 * "[128] Artist - Title", and plain filenames. Never throws.
 */
export function parseTrackFileName(fileName: string): ParsedTrackName {
  const raw = stripExtension(fileName).replace(/\u00a0/g, " ").trim();

  const bpmResult = extractBpm(raw);
  const keyResult = extractKey(raw);

  let working = raw;
  if (bpmResult.match) working = working.replace(bpmResult.match, " ");
  if (keyResult.match) working = working.replace(keyResult.match, " ");
  working = working
    .replace(/\(\s*\)|\[\s*\]/g, " ")
    .replace(/\s+[)\]]/g, " ")
    .replace(/[([]\s+/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();

  const cleaned = cleanName(working).replace(
    /^(?:\d{1,3}\s*[.)\-–—]\s*|\d{1,3}\s+)(?=[A-Za-z])/,
    "",
  );
  const split = cleaned.split(/\s+[-–—]\s+/);
  let artist = "Unknown Artist";
  let title = cleaned;

  if (split.length >= 2) {
    const first = cleanName(split[0] ?? "");
    const rest = cleanName(split.slice(1).join(" - "));
    if (first && rest) {
      artist = first;
      title = rest;
    }
  }

  if (!title) title = cleanName(stripExtension(fileName)) || "Untitled track";

  return {
    title,
    artist,
    bpm: bpmResult.value,
    key: keyResult.value,
  };
}
