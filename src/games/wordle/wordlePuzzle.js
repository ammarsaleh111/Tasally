import { getThemedWordList } from './wordLists/themed';
import { getActiveTheme, getGameTheme } from '@/utils/themeEngine';
import { loader as dailyData } from '@/data/all-data/games/wordle';
import { getCairoDateKey } from '@/data/all-data/utils/date';

const DAILY_WORD_START = Date.UTC(2026, 0, 1);

/**
 * Selects the daily word based on the current date.
 * Currently supports 5-letter only for Daily mode.
 * Uses themed words if a theme is active.
 */
const getDayOffset = (date = new Date()) => {
  const [year, month, day] = getCairoDateKey(date).split('-').map(Number);
  const todayUtc = Date.UTC(year, month - 1, day);
  const diffDays = Math.floor((todayUtc - DAILY_WORD_START) / (1000 * 60 * 60 * 24));
  return Math.max(0, diffDays);
};

export const getDailyWord = (date = new Date()) => {
  const dateKey = getCairoDateKey(date);

  // Check for active theme
  const activeTheme = getActiveTheme(date);
  const gameTheme = getGameTheme('wordle', date);

  if (activeTheme && gameTheme?.wordList) {
    const themedList = getThemedWordList(gameTheme.wordList);
    if (themedList && themedList.length > 0) {
      const dayIndex = getDayOffset(date);
      const safeIndex = dayIndex % themedList.length;
      return themedList[safeIndex].toUpperCase();
    }
  }

  const entry = dailyData.getDailyGameData(dateKey);
  return entry.answer.toUpperCase();
};
