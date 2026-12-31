import { ALLOWED_WORDS } from './wordLists/allowedWords';
import { WORDS_4 as RAW_WORDS_4 } from './wordLists/words4';
import { WORDS_6 as RAW_WORDS_6 } from './wordLists/words6';
import { isWordInLocalDictionary } from '@/utils/localDictionary';

export { DEFAULT_WORD_LENGTH, MAX_GUESSES, LETTER_STATUS, evaluateGuess } from './wordleRules';
export { getDailyWord } from './wordlePuzzle';
export { loadGameState, saveGameState } from './wordleStorage';

/**
 * Word pools filtered and validated by length.
 * This ensures we ONLY use words of the correct length.
 */
const WORDS_BY_LENGTH = {
  4: RAW_WORDS_4.map(w => w.toUpperCase()).filter(w => w.length === 4),
  5: ALLOWED_WORDS.map(w => w.toUpperCase()).filter(w => w.length === 5),
  6: RAW_WORDS_6.map(w => w.toUpperCase()).filter(w => w.length === 6),
};

/**
 * Selects a random word for Unlimited mode.
 * Strict validation ensures word length always matches request.
 * @param {number} length - The word length (4, 5, or 6)
 * @returns {string} A random word of the specified length
 */
export const getRandomWord = (length = 5) => {
  // Get the word pool for the requested length
  const pool = WORDS_BY_LENGTH[length];
  
  if (!pool || pool.length === 0) {
    console.error(`[Wordle] No words available for length ${length}, falling back to 5-letter`);
    const fallbackPool = WORDS_BY_LENGTH[5];
    const index = Math.floor(Math.random() * fallbackPool.length);
    return fallbackPool[index];
  }

  const index = Math.floor(Math.random() * pool.length);
  const word = pool[index];
  
  // Runtime validation - CRITICAL: Ensure word length matches
  if (word.length !== length) {
    console.warn(`[Wordle] Word "${word}" has wrong length (${word.length} vs ${length}). Picking another.`);
    // Try to find a valid word
    for (let i = 0; i < pool.length; i++) {
      if (pool[i].length === length) {
        return pool[i];
      }
    }
    // Fallback to 5-letter if no valid word found
    console.error(`[Wordle] No valid ${length}-letter words found, using 5-letter word`);
    return getRandomWord(5);
  }
  
  return word;
};

/**
 * Validates a word exists in our dictionary
 */
export const isValidWord = (word) => {
  if (!word || typeof word !== 'string') return false;
  const normalized = word.trim().toUpperCase();
  const pool = WORDS_BY_LENGTH[normalized.length];
  if (pool && pool.includes(normalized)) return true;
  return isWordInLocalDictionary(normalized);
};
