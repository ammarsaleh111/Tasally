import { getUserStorageKey } from '@/utils/storageKeys';
import { getCairoDateKey } from '@/data/all-data/utils/date';

/**
 * Load game state from localStorage
 */
export const loadGameState = (mode = 'daily', length = 5) => {
  if (typeof window === 'undefined') return null;

  try {
    const key = getUserStorageKey(`wordle_${mode}_${length}_state`);
    const saved = localStorage.getItem(key);
    if (!saved) return null;

    const parsed = JSON.parse(saved);

    // For daily mode, check date
    if (mode === 'daily') {
        const today = getCairoDateKey();
        if (parsed.date !== today) {
            return null; // Reset for new day
        }
    }

    return parsed;
  } catch (e) {
    console.error("Failed to load game state", e);
    return null;
  }
};

/**
 * Save game state to localStorage
 */
export const saveGameState = (guesses, status, solution, mode = 'daily', length = 5, elapsedMs = null, startedAt = null, date = getCairoDateKey()) => {
  if (typeof window === 'undefined') return;

  const state = {
    date,
    elapsedMs,
    startedAt,
    guesses,
    status, // 'playing', 'won', 'lost'
    solution: mode === 'unlimited' ? solution : undefined // Persist solution for unlimited
  };

  const key = getUserStorageKey(`wordle_${mode}_${length}_state`);
  localStorage.setItem(key, JSON.stringify(state));
};
