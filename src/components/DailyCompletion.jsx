export default function DailyCompletion({ completion }) {
  if (!completion) return null;
  return (
    <p className="mt-2 text-sm font-medium text-foreground">
      {completion.win === false ? 'Daily puzzle finished' : 'Daily puzzle completed'}
      {Number.isFinite(completion.attempts) && ` · ${completion.attempts} attempts`}
      {Number.isFinite(completion.score) && ` · ${completion.score} points`}
      {completion.streak > 0 && ` · ${completion.streak} day streak`}
    </p>
  );
}
