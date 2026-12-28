import { getResultsEndpoint } from "@/lib/gameContext";

type RoundOptions = {
  gameKey: string;
  mode: "daily" | "unlimited";
  groupId?: string | null;
  wordLength?: number;
  puzzleDate?: string | null;
};

export type RankedRound<Puzzle = unknown> = { roundId: string; puzzle?: Puzzle; endpoint: string };

export async function startRankedRound<Puzzle = unknown>(options: RoundOptions): Promise<RankedRound<Puzzle> | null> {
  try {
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
    return { ...data, endpoint };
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
  const response = await fetch(round.endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ gameKey, roundId: round.roundId, evidence }),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(data?.error?.message ?? data?.error ?? "Could not submit this result.");
  }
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
