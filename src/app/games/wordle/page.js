import { getCairoDateKey } from '@/data/all-data/utils/date';
import WordleGame from '@/games/wordle/Wordle';

export default function Page() {
  return <WordleGame dailyDate={getCairoDateKey()} />;
}
