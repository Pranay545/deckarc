import { describe, expect, it } from "vitest";
import {
  fileFingerprint,
  filterAudioFiles,
  hashString,
  isSupportedAudioFile,
  parseTrackFileName,
  trackIdForFingerprint,
} from "../file-metadata";

describe("audio file detection", () => {
  it("accepts supported extensions case-insensitively", () => {
    expect(isSupportedAudioFile("track.mp3")).toBe(true);
    expect(isSupportedAudioFile("track.FLAC")).toBe(true);
    expect(isSupportedAudioFile("track.m4a")).toBe(true);
    expect(isSupportedAudioFile("cover.jpg")).toBe(false);
    expect(isSupportedAudioFile("notes.txt")).toBe(false);
  });

  it("filters unsupported files", () => {
    const files = [
      { name: "a.mp3", size: 1, lastModified: 1 },
      { name: "b.png", size: 2, lastModified: 2 },
      { name: "c.ogg", size: 3, lastModified: 3 },
    ];
    expect(filterAudioFiles(files).map((file) => file.name)).toEqual(["a.mp3", "c.ogg"]);
  });
});

describe("fingerprints", () => {
  it("is stable for the same file metadata", () => {
    const file = {
      name: "Track.mp3",
      size: 1234,
      lastModified: 1700000000000,
      webkitRelativePath: "DJ-Crate/Track.mp3",
    };
    expect(fileFingerprint(file)).toBe(
      "DJ-Crate/Track.mp3::1234::1700000000000",
    );
    expect(trackIdForFingerprint(fileFingerprint(file))).toBe(
      trackIdForFingerprint(fileFingerprint(file)),
    );
  });

  it("hashes deterministically and differently", () => {
    expect(hashString("abc")).toBe(hashString("abc"));
    expect(hashString("abc")).not.toBe(hashString("abd"));
  });
});

describe("filename parsing", () => {
  it("parses artist, title, BPM, and Camelot key", () => {
    expect(parseTrackFileName("Artist Name - Track Title (128 BPM) 8A.mp3")).toEqual({
      artist: "Artist Name",
      title: "Track Title",
      bpm: 128,
      key: "8A",
    });
  });

  it("parses underscores, decimals, and leading track numbers", () => {
    expect(parseTrackFileName("04_Mara_Voss_-_Basement_Warmup_122.5bpm_9B.wav")).toEqual({
      artist: "Mara Voss",
      title: "Basement Warmup",
      bpm: 122.5,
      key: "9B",
    });
  });

  it("parses bracketed BPM and lowercase keys", () => {
    expect(parseTrackFileName("Lune Arcade - Velvet Hours [124] 12b.flac")).toEqual({
      artist: "Lune Arcade",
      title: "Velvet Hours",
      bpm: 124,
      key: "12B",
    });
  });

  it("degrades gracefully without metadata", () => {
    expect(parseTrackFileName("Unknown Groove.ogg")).toEqual({
      artist: "Unknown Artist",
      title: "Unknown Groove",
      bpm: null,
      key: null,
    });
  });

  it("keeps remix parentheses that are not metadata", () => {
    const parsed = parseTrackFileName("DJ Test - Song (Extended Mix) (126 BPM) 11A.mp3");
    expect(parsed.title).toBe("Song (Extended Mix)");
    expect(parsed.bpm).toBe(126);
    expect(parsed.key).toBe("11A");
  });
});
