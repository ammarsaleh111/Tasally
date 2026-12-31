// Constants
export const DEFAULT_WORD_LENGTH = 5;
export const MAX_GUESSES = 6;

// Evaluation Status
export const LETTER_STATUS = {
  CORRECT: 'correct',   // Green
  PRESENT: 'present',   // Yellow
  ABSENT: 'absent',     // Gray
};

/**
 * Evaluates a guess against the solution
 */
export const evaluateGuess = (guess, solution) => {
  const length = solution.length;
  const guessChars = guess.toUpperCase().split('');
  const solutionChars = solution.toUpperCase().split('');
  const result = new Array(length).fill(LETTER_STATUS.ABSENT);

  // Track which solution letters have been "used"
  const solutionUsed = new Array(length).fill(false);

  // 1. Pass: Find Green
  guessChars.forEach((char, i) => {
    if (char === solutionChars[i]) {
      result[i] = LETTER_STATUS.CORRECT;
      solutionUsed[i] = true;
    }
  });

  // 2. Pass: Find Yellow
  guessChars.forEach((char, i) => {
    if (result[i] !== LETTER_STATUS.CORRECT) {
      const foundIndex = solutionChars.findIndex((sChar, sIndex) => {
        return sChar === char && !solutionUsed[sIndex];
      });

      if (foundIndex !== -1) {
        result[i] = LETTER_STATUS.PRESENT;
        solutionUsed[foundIndex] = true;
      }
    }
  });

  return result;
};
