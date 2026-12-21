"use client";

import { useEffect, useRef } from "react";
import { useIdentity } from "@/components/IdentityGate";
import { startRankedRound, type RankedRound } from "@/utils/resultsClient";

/** Start a round for a dated puzzle as soon as the player identity is ready. */
export function useRankedRound(
  gameKey: string,
  puzzleDate?: string | null,
  groupId?: string | null,
  mode: "daily" | "unlimited" = "daily",
  revision = 0,
) {
  const player = useIdentity() as { identity: { id: string } | null } | null;
  const identityId = player?.identity?.id;
  const round = useRef<Promise<RankedRound | null>>(Promise.resolve(null));

  useEffect(() => {
    if (!identityId || !puzzleDate) return;
    function start() {
      round.current = startRankedRound({ gameKey, puzzleDate, groupId, mode });
    }
    start();
    window.addEventListener("online", start);
    return () => {
      window.removeEventListener("online", start);
      round.current = Promise.resolve(null);
    };
  }, [identityId, gameKey, puzzleDate, groupId, mode, revision]);

  return round;
}
