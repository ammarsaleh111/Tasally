import { getResultsEndpoint } from "@/lib/gameContext";
import { fetchOrQueue } from "./fetchOrQueue";
import { getResultIdentity } from "./resultIdentity";

type RoundOptions = {
  gameKey: string;
  mode: "daily" | "unlimited";
  groupId?: string | null;
  wordLength?: number;
  puzzleDate?: string | null;
};

export type RankedRound<Puzzle = unknown> = { roundId: string; puzzle?: Puzzle; endpoint: string; ownerId?: string | null };

export async function startRankedRound<Puzzle = unknown>(options: RoundOptions): Promise<RankedRound<Puzzle> | null> {
  try {
    const ownerId = getResultIdentity();
    const { groupId, puzzleDate, ...input } = options;
    const response = await fetch("/api/games/ranked/start", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...input, groupId: groupId || undefined, puzzleDate: puzzleDate || undefined }),
    });
    if (!response.ok) return null;
    const { data } = await response.json();
    const endpoint = groupId ? getResultsEndpoint({ type: "group", groupId })
      : options.mode === "daily" ? "/api/results" : getResultsEndpoint({ type: "global" });
    return { ...data, endpoint, ownerId };
  } catch {
    return null;
  }
}

export async function submitResult(
  gameKey: string,
  round: RankedRound | null,
  evidence: unknown,
): Promise<boolean> {
  if (!round) return false;
  const ownerId = getResultIdentity();
  if (!ownerId || (round.ownerId !== undefined && round.ownerId !== ownerId)) {
    throw new Error("Player identity changed or is unavailable.");
  }
  const result = await fetchOrQueue(round.endpoint, "POST", { gameKey, roundId: round.roundId, evidence });
  if (result.queued) return false; // Durable pending result, not a confirmed score.
  if (!result.ok) throw new Error(result.error ?? "Could not submit this result.");
  return true;
}

export async function submitRankedAnswer(round: RankedRound, index: number, answer: string) {
  const response = await fetch("/api/games/ranked/answer", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ roundId: round.roundId, index, answer }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data?.error?.message ?? "Could not submit your answer.");
  return data.data;
}
