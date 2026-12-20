// Editor-selected anchor word and required center letter for each daily board.
const boards = {
  '2026-12-21': ['PAINTER', 'A'],
  '2026-12-22': ['KITCHEN', 'E'],
  '2026-12-23': ['ORANGES', 'O'],
  '2026-12-24': ['FLOWERS', 'O'],
  '2026-12-25': ['PICTURE', 'I'],
  '2026-12-26': ['DIAMONDS', 'D'],
  '2026-12-27': ['COUNTER', 'E'],
};

export function applyEditorialSpellingWeek(schedule, vocabulary) {
  for (const [date, [anchor, center]] of Object.entries(boards)) {
    if (!Object.hasOwn(schedule, date)) continue;
    const rack = new Set(anchor);
    const validWords = vocabulary.filter(word =>
      word.includes(center) && [...word].every(letter => rack.has(letter))
    ).sort();
    const pangrams = validWords.filter(word => new Set(word).size === 7);
    if (!pangrams.includes(anchor)) throw new Error('Missing spelling anchor for ' + date);
    schedule[date] = {
      center,
      letters: [...rack].filter(letter => letter !== center).sort(),
      validWords,
      pangrams,
    };
  }
}
