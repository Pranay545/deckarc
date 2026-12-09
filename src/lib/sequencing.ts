import { arcLabelForSlot, energyFitScore, energyTargetForSlot } from "./energy";
import { evaluateTransition } from "./scoring";
import type {
  AutoArrangeResult,
  ScoringSettings,
  ScoredCandidate,
  Setlist,
  Track,
  TransitionEvaluation,
} from "./types";

interface BeamState {
  ids: string[];
  used: Set<string>;
  score: number;
}

function resolveTracks(
  trackIds: string[],
  tracksById: ReadonlyMap<string, Track>,
): Track[] {
  return trackIds
    .map((id) => tracksById.get(id))
    .filter((track): track is Track => track !== undefined);
}

function slotScore(
  previous: Track | null,
  current: Track,
  index: number,
  total: number,
  setlist: Setlist,
  settings: ScoringSettings,
): number {
  const target = energyTargetForSlot(
    setlist.curve,
    index,
    total,
    setlist.customTargets,
  );
  const fit = energyFitScore(current.energy, target);
  if (!previous) return fit;
  const previousTarget = energyTargetForSlot(
    setlist.curve,
    index - 1,
    total,
    setlist.customTargets,
  );
  const transition = evaluateTransition(previous, current, {
    settings,
    targetEnergy: target,
    previousTargetEnergy: previousTarget,
    arcLabel: arcLabelForSlot(setlist.curve, index, total),
  });
  return (fit + transition.total) / 2;
}

/**
 * Beam-search Auto-Arrange.
 *
 * - Only tracks already in the setlist are re-ordered (no surprise additions).
 * - Locked tracks stay at their exact current positions.
 * - Optimises average of per-slot energy fit and transition quality.
 * - Deterministic: equal scores fall back to lexical track-id order.
 */
export function autoArrangeSetlist(
  setlist: Setlist,
  tracksById: ReadonlyMap<string, Track>,
  settings: ScoringSettings,
  beamWidth = 220,
): AutoArrangeResult {
  const original = resolveTracks(setlist.trackIds, tracksById);
  const total = original.length;
  const lockedCount = original.filter((track) => track.locked).length;

  if (total <= 1) {
    return {
      trackIds: original.map((track) => track.id),
      score: total === 1 ? energyFitScore(original[0]?.energy ?? 5, 6) : 0,
      movedCount: 0,
      lockedCount,
    };
  }

  const lockedPositionById = new Map<string, number>();
  original.forEach((track, index) => {
    if (track.locked) lockedPositionById.set(track.id, index);
  });
  const candidates = original.filter((track) => !track.locked);
  const width = Math.max(10, Math.min(500, Math.floor(beamWidth)));

  let beam: BeamState[] = [
    {
      ids: new Array<string>(total).fill(""),
      used: new Set<string>(),
      score: 0,
    },
  ];

  for (let index = 0; index < total; index += 1) {
    const lockedTrack = original.find(
      (track) => track.locked && lockedPositionById.get(track.id) === index,
    );
    const nextBeam: BeamState[] = [];

    for (const state of beam) {
      const options: Track[] = lockedTrack
        ? state.used.has(lockedTrack.id)
          ? []
          : [lockedTrack]
        : candidates.filter((track) => !state.used.has(track.id));

      for (const track of options) {
        const previousId = index > 0 ? state.ids[index - 1] : undefined;
        const previous = previousId ? tracksById.get(previousId) ?? null : null;
        const increment = slotScore(previous, track, index, total, setlist, settings);
        const ids = state.ids.slice();
        ids[index] = track.id;
        const used = new Set(state.used);
        used.add(track.id);
        nextBeam.push({ ids, used, score: state.score + increment });
      }
    }

    if (nextBeam.length === 0) break;

    nextBeam.sort((a, b) => {
      if (Math.abs(a.score - b.score) > 1e-9) return b.score - a.score;
      return a.ids.join("|").localeCompare(b.ids.join("|"));
    });
    beam = nextBeam.slice(0, width);
  }

  const best = beam[0];
  if (!best) {
    return {
      trackIds: original.map((track) => track.id),
      score: 0,
      movedCount: 0,
      lockedCount,
    };
  }

  const originalIds = original.map((track) => track.id);
  const movedCount = best.ids.reduce(
    (sum, id, index) => sum + (id !== originalIds[index] ? 1 : 0),
    0,
  );

  return {
    trackIds: best.ids,
    score: Math.round((best.score / total) * 10) / 10,
    movedCount,
    lockedCount,
  };
}

export function suggestNextTracks(
  setlist: Setlist,
  tracksById: ReadonlyMap<string, Track>,
  candidateTracks: Track[],
  settings: ScoringSettings,
  limit = 5,
): ScoredCandidate[] {
  const currentTracks = resolveTracks(setlist.trackIds, tracksById);
  const inSetlist = new Set(currentTracks.map((track) => track.id));
  const index = currentTracks.length;
  const totalIfAdded = index + 1;
  const target = energyTargetForSlot(
    setlist.curve,
    index,
    totalIfAdded,
    setlist.customTargets,
  );
  const previous = currentTracks[index - 1] ?? null;
  const previousTarget =
    index > 0
      ? energyTargetForSlot(
          setlist.curve,
          index - 1,
          totalIfAdded,
          setlist.customTargets,
        )
      : target;

  const ranked: ScoredCandidate[] = candidateTracks
    .filter((track) => !inSetlist.has(track.id))
    .map((track) => {
      const fit = energyFitScore(track.energy, target);
      let transition: TransitionEvaluation | null = null;
      let rankScore = fit;
      if (previous) {
        transition = evaluateTransition(previous, track, {
          settings,
          targetEnergy: target,
          previousTargetEnergy: previousTarget,
          arcLabel: arcLabelForSlot(setlist.curve, index, totalIfAdded),
        });
        rankScore = Math.round((transition.total * 0.82 + fit * 0.18) * 10) / 10;
      }
      return { track, transition, rankScore };
    });

  ranked.sort((a, b) => {
    if (Math.abs(a.rankScore - b.rankScore) > 1e-9) return b.rankScore - a.rankScore;
    if (Math.abs(a.track.bpm - b.track.bpm) > 1e-9) return a.track.bpm - b.track.bpm;
    return a.track.id.localeCompare(b.track.id);
  });

  return ranked.slice(0, Math.max(1, Math.min(limit, 20)));
}
