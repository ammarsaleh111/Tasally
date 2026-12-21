ALTER TABLE group_game_results DROP CONSTRAINT IF EXISTS group_game_results_game_key_check;
--> statement-breakpoint
ALTER TABLE group_game_results ADD CONSTRAINT group_game_results_game_key_check
  CHECK (game_key IN ('wordle', 'numbers', 'trivia', 'waffle', 'combinations', 'spelling', 'connections', 'strands'));
