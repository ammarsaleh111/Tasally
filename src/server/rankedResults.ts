import { z } from "zod";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { getDailyGameData, DailyPuzzleUnavailableError } from "@/data/all-data";
import { getCairoDateKey, isDateKey } from "@/data/all-data/utils/date";
import { GAME_KEYS } from "@/data/all-data/keys";
import { evaluateGuess, getDailyWord, getRandomWord, isValidWord, MAX_GUESSES } from "@/app/games/wordle/wordleLogic";
import { calculate, generateRandomPuzzle } from "@/app/games/numbers/numbersLogic";
import { checkAnswer, generateRandomTrivia, getDailyTrivia } from "@/app/games/trivia/triviaLogic";
import { checkGroup, MAX_MISTAKES } from "@/app/games/connections/connectionsLogic";
import { initializeGame as initWaffle, performSwap } from "@/app/games/waffle/waffleLogic";
import { initializeGame as initCombinations, submitWord } from "@/app/games/combinations/combinationsLogic";
import { calculateMaxScore, calculateWordPoints, isPangram } from "@/app/games/spelling/spellingLogic";
import { isAdjacent, normalizePuzzle, validateSelection } from "@/app/games/strands/strandsLogic";
import { STRANDS_2026_01 } from "@/app/games/strands/puzzles/strands-2026-01";
import { STRANDS_PUZZLES_FEB_2026 } from "@/app/games/strands/puzzles/strands-2026-02";

export const rankedStart = z.object({
  gameKey: z.enum(GAME_KEYS),
  mode: z.enum(["daily", "unlimited"]),
  groupId: z.uuid().optional(),
  puzzleDate: z.string().refine(isDateKey).optional(),
  wordLength: z.union([z.literal(4), z.literal(5), z.literal(6)]).optional(),
});

export const rankedSubmission = z.object({
  roundId: z.uuid(),
  evidence: z.unknown(),
});
export const rankedResultBody = rankedSubmission.extend({ gameKey: z.enum(GAME_KEYS) });

export type RankedStart = z.infer<typeof rankedStart>;
type GameKey = RankedStart["gameKey"];
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const coordinates = z.tuple([z.number().int().min(0).max(30), z.number().int().min(0).max(30)]);
const waffleCell = z.object({ row: z.number().int().min(0).max(4), col: z.number().int().min(0).max(4) });
const text = z.string().min(1).max(256);
const words = z.array(text);

export async function startRound(identityId: string, input: RankedStart) {
  const { gameKey, mode, groupId } = input;
  const today = getCairoDateKey();
  const date = input.puzzleDate ?? today;
  if (date > today || (mode === "daily" && !groupId && date !== today)) return null;

  const scope = groupId ? `group:${groupId}` : mode === "daily" ? "daily" : "global";
  const fixedDay = mode === "daily" || (gameKey !== "wordle" && gameKey !== "numbers" && gameKey !== "trivia");
  let puzzle: unknown;
  let clientPuzzle: unknown;

  if (!fixedDay && gameKey === "wordle") {
    puzzle = { answer: getRandomWord(input.wordLength ?? 5) };
  } else if (!fixedDay && gameKey === "numbers") {
    clientPuzzle = puzzle = generateRandomPuzzle();
  } else if (!fixedDay && gameKey === "trivia") {
    const trivia = generateRandomTrivia();
    puzzle = trivia.questions;
    clientPuzzle = {
      ...trivia,
      questions: trivia.questions.map(({ question, options, category }: {
        question: string; options: string[]; category: string;
      }) => ({ question, options, category })),
    };
  } else {
    try {
      if (gameKey === "wordle") puzzle = { answer: getDailyWord(new Date(date + "T12:00:00Z")) };
      else if (gameKey === "trivia") puzzle = getDailyTrivia(date).questions;
      else puzzle = getDailyGameData(gameKey, date);
    } catch (error) {
      if (!(error instanceof DailyPuzzleUnavailableError)) throw error;
      if (gameKey === "strands") {
        puzzle = [...STRANDS_2026_01, ...STRANDS_PUZZLES_FEB_2026].find(entry => entry.date === date);
      }
      if (!puzzle) return null;
    }
  }

  const [round] = await db.execute(sql`
    WITH expired AS (
      DELETE FROM ranked_rounds WHERE id IN (
        SELECT id FROM ranked_rounds WHERE started_at < now() - interval '2 days' LIMIT 100 FOR UPDATE SKIP LOCKED
      )
    )
    INSERT INTO ranked_rounds (identity_id, game_key, scope, day_key, fixed_day, puzzle)
    VALUES (${identityId}, ${gameKey}, ${scope}, ${date}::date, ${fixedDay}, ${JSON.stringify(puzzle)}::jsonb)
    ON CONFLICT (identity_id, scope, game_key, day_key) WHERE fixed_day
      DO UPDATE SET day_key = excluded.day_key
    RETURNING id
  `);
  return { roundId: String(round.id), puzzle: clientPuzzle };
}

export type VerifiedResult = {
  won: boolean;
  moves: number;
  metadata: Record<string, unknown>;
};

// Puzzle shapes come from the game loaders and generators. Evidence is untrusted
// and parsed separately for each game before any replay.
export function verifyEvidence(gameKey: GameKey, puzzle: any, evidence: unknown): VerifiedResult | null {
  switch (gameKey) {
    case "wordle": {
      const guesses = z.array(z.string().regex(/^[a-zA-Z]{4,6}$/)).min(1).max(MAX_GUESSES).safeParse(evidence);
      if (!guesses.success || guesses.data.some(guess => guess.length !== puzzle.answer.length)) return null;
      const solution = puzzle.answer.toUpperCase();
      const normalized = guesses.data.map(guess => guess.toUpperCase());
      if (normalized.some(guess => guess !== solution && !isValidWord(guess))) return null;
      const winningGuess = normalized.indexOf(solution);
      const won = winningGuess >= 0;
      if (won ? winningGuess !== guesses.data.length - 1 : guesses.data.length !== MAX_GUESSES) return null;
      return { won, moves: guesses.data.length, metadata: { wordLength: solution.length } };
    }
    case "numbers": {
      const steps = z.array(z.object({
        num1: z.number().int().safe(), num2: z.number().int().safe(), operator: z.enum(["+", "-", "×", "÷"]),
      })).min(1).max(5).safeParse(evidence);
      if (!steps.success) return null;
      const available = [...puzzle.numbers];
      let value = 0;
      for (const [i, step] of steps.data.entries()) {
        const first = available.indexOf(step.num1);
        if (first < 0) return null;
        available.splice(first, 1);
        const second = available.indexOf(step.num2);
        if (second < 0) return null;
        available.splice(second, 1);
        const next = calculate(step.num1, step.num2, step.operator);
        if (next === null || !Number.isSafeInteger(next)) return null;
        value = next;
        if (value === puzzle.target && i !== steps.data.length - 1) return null;
        available.push(value);
      }
      const won = value === puzzle.target;
      if (!won && available.length !== 1) return null;
      const moves = steps.data.length;
      return { won, moves, metadata: { exact: won, offset: Math.abs(value - puzzle.target), moves } };
    }
    case "trivia": {
      const answers = words.max(30).safeParse(evidence);
      if (!answers.success || answers.data.length !== puzzle.length) return null;
      const correct = answers.data.filter((answer, i) => checkAnswer(answer, puzzle[i].answer)).length;
      return { won: correct / puzzle.length >= 0.7, moves: correct, metadata: { correct, total: puzzle.length } };
    }
    case "connections": {
      const guesses = z.array(words.length(4)).min(1).max(8).safeParse(evidence);
      if (!guesses.success) return null;
      const solved = new Set();
      const allWords = puzzle.groups.flatMap((group: { words: string[] }) => group.words.map(word => word.toUpperCase()));
      let mistakes = 0;
      for (const raw of guesses.data) {
        const guess = raw.map(word => word.toUpperCase());
        if (mistakes >= MAX_MISTAKES || solved.size === puzzle.groups.length ||
            new Set(guess).size !== 4 || guess.some(word => !allWords.includes(word))) return null;
        const group = checkGroup(guess, puzzle);
        if (!group) mistakes++;
        else if (solved.has(group)) return null;
        else solved.add(group);
      }
      const won = solved.size === puzzle.groups.length;
      if (!won && mistakes < MAX_MISTAKES) return null;
      return { won, moves: mistakes, metadata: { mistakes } };
    }
    case "waffle": {
      const swaps = z.array(z.object({ cell1: waffleCell, cell2: waffleCell })).min(1).max(30).safeParse(evidence);
      if (!swaps.success) return null;
      let state = initWaffle(puzzle);
      for (const { cell1, cell2 } of swaps.data) {
        if (state.gameStatus !== "playing") return null;
        const next = performSwap(state, cell1, cell2);
        if (next.movesUsed === state.movesUsed) return null;
        state = next;
      }
      if (state.gameStatus === "playing") return null;
      return { won: state.gameStatus === "won", moves: state.movesUsed, metadata: { swaps: state.movesUsed } };
    }
    case "combinations": {
      const words = z.array(z.array(z.number().int().min(0)).min(1).max(32)).min(1).max(100).safeParse(evidence);
      if (!words.success) return null;
      let state = initCombinations(puzzle);
      for (const selection of words.data) {
        if (state.gameStatus !== "playing" || new Set(selection).size !== selection.length ||
            selection.some(i => i >= puzzle.fragments.length)) return null;
        const next = submitWord({ ...state, currentSelection: selection }, puzzle);
        if (next.error) return null;
        state = next;
      }
      if (state.gameStatus !== "won") return null;
      return { won: true, moves: state.wordsFound.length, metadata: { moves: state.wordsFound.length, score: state.score } };
    }
    case "spelling": {
      const guesses = words.max(500).safeParse(evidence);
      if (!guesses.success) return null;
      const valid = new Set<string>(puzzle.validWords.map((word: string) => word.toUpperCase()));
      const found = new Set(guesses.data.map(word => word.toUpperCase()));
      if (found.size !== valid.size || [...found].some(word => !valid.has(word))) return null;
      const letters = [puzzle.center, ...puzzle.letters];
      const pangrams = [...found].filter(word => isPangram(word, letters)).length;
      const points = [...found].reduce((total, word) => total + calculateWordPoints(word, isPangram(word, letters)), 0);
      return { won: true, moves: found.size, metadata: { points, pangrams, wordsFound: found.size, maxScore: calculateMaxScore(puzzle.validWords, letters) } };
    }
    case "strands": {
      const paths = z.array(z.array(coordinates).min(2).max(64)).min(1).max(32).safeParse(evidence);
      if (!paths.success) return null;
      const normalized = normalizePuzzle(puzzle);
      if (!normalized) return null;
      const found = new Set<string>();
      const locked = new Set<string>();
      let spangram = false;
      for (const path of paths.data) {
        if (path.some(([row, col], i) => !normalized.grid[row]?.[col] || locked.has(`${row},${col}`) ||
          (i > 0 && !isAdjacent(path[i - 1], [row, col])))) return null;
        const result = validateSelection(normalized.grid, path, normalized, found, spangram);
        if (result.type === "word" && result.word) found.add(result.word);
        else if (result.type === "spangram") spangram = true;
        else return null;
        path.forEach(([row, col]) => locked.add(`${row},${col}`));
      }
      if (!spangram || found.size !== normalized.words.length) return null;
      return { won: true, moves: paths.data.length, metadata: {} };
    }
    case "crossword": {
      const grid = z.array(z.array(z.string().max(1)).max(30)).max(30).safeParse(evidence);
      if (!grid.success) return null;
      const solved = puzzle.grid.every((row: string[], i: number) => row.every(
        (answer, j) => !answer || answer === "#" || grid.data[i]?.[j]?.toUpperCase() === answer.toUpperCase(),
      ));
      return solved ? { won: true, moves: 0, metadata: {} } : null;
    }
  }
}

export async function finishRound(tx: Tx, identityId: string, scope: string, gameKey: GameKey, roundId: string, evidence: unknown) {
  const [round] = await tx.execute(sql`
    SELECT puzzle, answers, fixed_day, day_key::text AS day_key,
      LEAST(172800000, GREATEST(0, floor(extract(epoch FROM (clock_timestamp() - started_at)) * 1000)))::int AS elapsed_ms
    FROM ranked_rounds
    WHERE id = ${roundId} AND identity_id = ${identityId} AND scope = ${scope} AND game_key = ${gameKey}
      AND used_at IS NULL AND started_at >= now() - interval '1 day'
    FOR UPDATE
  `);
  if (!round) return null;
  const onlineAnswers = !round.fixed_day && (gameKey === "wordle" || gameKey === "trivia");
  const verified = verifyEvidence(gameKey, round.puzzle, onlineAnswers ? round.answers : evidence);
  if (!verified) return null;

  await tx.execute(sql`UPDATE ranked_rounds SET used_at = now() WHERE id = ${roundId}`);
  return { ...verified, dayKey: String(round.day_key), timeMs: Number(round.elapsed_ms) };
}

export function activeMembership(identityId: string, groupId: string) {
  return sql`SELECT 1 FROM group_members WHERE group_id = ${groupId} AND identity_id = ${identityId} AND status = 'active'`;
}

export const rankedAnswer = z.object({
  roundId: z.uuid(), index: z.number().int().min(0).max(29), answer: text,
});

export async function recordRankedAnswer(identityId: string, input: z.infer<typeof rankedAnswer>) {
  return db.transaction(async tx => {
    const [round] = await tx.execute(sql`
      SELECT game_key, puzzle, answers, scope FROM ranked_rounds
      WHERE id = ${input.roundId} AND identity_id = ${identityId} AND NOT fixed_day
        AND game_key IN ('trivia', 'wordle') AND used_at IS NULL AND started_at >= now() - interval '1 day'
      FOR UPDATE`);
    if (!round) return null;

    const scope = String(round.scope);
    if (scope.startsWith("group:") && !(await tx.execute(activeMembership(identityId, scope.slice(6)))).length) {
      return null;
    }

    const previous = z.array(text).parse(round.answers);
    const { index } = input;
    const answer = round.game_key === "wordle" ? input.answer.toUpperCase() : input.answer;
    // An identical retry returns the same feedback if the client lost the response.
    if (index > previous.length || (index < previous.length && previous[index] !== answer)) return null;

    let feedback;
    if (round.game_key === "wordle") {
      const { answer: solution } = z.object({ answer: text }).parse(round.puzzle);
      if (index >= MAX_GUESSES || previous.slice(0, index).includes(solution) ||
          answer.length !== solution.length || !/^[A-Z]+$/.test(answer) ||
          (answer !== solution && !isValidWord(answer))) return null;
      const won = answer === solution;
      feedback = { evaluation: evaluateGuess(answer, solution), won, solution: won || index === MAX_GUESSES - 1 ? solution : undefined };
    } else {
      const questions = z.array(z.object({ answer: text, options: words })).parse(round.puzzle);
      const question = questions[index];
      if (!question?.options.includes(answer)) return null;
      feedback = { correct: checkAnswer(answer, question.answer), answer: question.answer };
    }

    if (index === previous.length) {
      await tx.execute(sql`UPDATE ranked_rounds SET answers = ${JSON.stringify([...previous, answer])}::jsonb WHERE id = ${input.roundId}`);
    }
    return feedback;
  });
}
