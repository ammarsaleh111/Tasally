import { getCairoDateKey } from '@/data/all-data/utils/date';
import WordleGame from './Wordle';

export default function Page() {
  return <WordleGame dailyDate={getCairoDateKey()} />;
}
