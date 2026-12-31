const acceptedWords = new Set();

export async function validateWordAsync(word) {
  const normalized = word.trim().toLowerCase();
  if (!/^[a-z]{4,6}$/.test(normalized)) return { valid: false };
  if (acceptedWords.has(normalized)) return { valid: true };

  try {
    const response = await fetch('/api/word-validation', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ word: normalized, game: 'wordle' }),
    });
    if (!response.ok) return { valid: false, unavailable: true };
    const { valid } = await response.json();
    if (valid) acceptedWords.add(normalized);
    return { valid: valid === true };
  } catch {
    // Previously cached game assets can still validate guesses offline.
    try {
      const { isValidWord } = await import('@/app/games/wordle/wordleLogic');
      return { valid: isValidWord(normalized) };
    } catch {
      return { valid: false, unavailable: true };
    }
  }
}
