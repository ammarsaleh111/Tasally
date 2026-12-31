import { getCairoDateKey, isDateKey, shiftDateKey, getMillisecondsUntilCairoReset } from "@/data/all-data/utils/date";
/**
 * Profile Manager - The Meta-Game Engine
 * Handles player profiles, streaks, stats, and history across all games
 */

import { syncProfile } from '@/utils/backendSync';
import { secureGetItem, secureSetItem } from '@/utils/secureStorage';
import { sanitizeName, sanitizeString } from '@/utils/inputSanitizer';
import { DEFAULT_AVATAR_ID, isValidAvatarId } from '@/utils/avatarLibrary';
import { calculateWinRate, validateGameStats } from '@/utils/statsCalculator';
import { ensureSession, getSession, updateSession } from '@/utils/sessionManager';
import { getUserStorageKey } from '@/utils/storageKeys';

const PROFILE_KEY = 'profile';

const getProfileStorageKey = () => getUserStorageKey(PROFILE_KEY);

// Initialize or get user profile
export function getProfile() {
  if (typeof window === 'undefined') return null;

  const session = ensureSession();
  const stored = secureGetItem(getProfileStorageKey());
  if (stored) {
    const profile = stored;
    let updated = false;
    
    // Sanitize critical fields
    if (profile.name) {
      profile.name = sanitizeName(profile.name);
    }
    if (profile.userId) {
      profile.userId = sanitizeString(profile.userId, 100);
    }

    if (!profile.userId && session.userId) {
      profile.userId = session.userId;
      updated = true;
    }

    // Identity system (via SessionBridge → /api/identity/link) is the
    // single source of truth for display name. Always sync profile.name
    // FROM session.displayName, never the other direction.
    const sessionName = session.displayName ? sanitizeName(session.displayName) : null;
    if (sessionName && profile.name !== sessionName) {
      profile.name = sessionName;
      updated = true;
    } else if (!profile.name && sessionName) {
      profile.name = sessionName;
      updated = true;
    }
    
    const gameUpdated = ensureGameEntries(profile);
    const badgeUpdated = ensureBadgeSeenField(profile);
    if (updated || gameUpdated || badgeUpdated) {
      saveProfile(profile);
    }
    return profile;
  }
  
  // Create new profile
  const newProfile = {
    userId: session.userId || generateUserId(),
    name: session.displayName || null, // Will be set by user on first visit
    avatarId: DEFAULT_AVATAR_ID, // Default 3D avatar
    createdAt: new Date().toISOString(),
    games: {
      wordle: initGameStats(),
      connections: initGameStats(),
      crossword: initGameStats(),
      numbers: initGameStats(),
      trivia: initGameStats(),
      strands: initGameStats(),
      spelling: initSpellingStats(),
      waffle: initWaffleStats(),
      combinations: initCombinationsStats(),
    },
    achievements: [],
    lastSeenBadgeEarnedAt: null,
    settings: {
      remindersEnabled: false,
      lastReminderSent: null,
    },
  };
  
  saveProfile(newProfile);
  return newProfile;
}

function ensureGameEntries(profile) {
  let updated = false;
  if (!profile.games) {
    profile.games = {};
    updated = true;
  }

  const requiredGames = {
    wordle: () => initGameStats(),
    connections: () => initGameStats(),
    crossword: () => initGameStats(),
    numbers: () => initGameStats(),
    trivia: () => initGameStats(),
    strands: () => initGameStats(),
    spelling: () => initSpellingStats(),
    waffle: () => initWaffleStats(),
    combinations: () => initCombinationsStats(),
  };

  Object.entries(requiredGames).forEach(([key, initializer]) => {
    if (!profile.games[key]) {
      profile.games[key] = initializer();
      updated = true;
    }
  });

  return updated;
}

// Save profile to localStorage (with sanitization)
export function saveProfile(profile) {
  if (typeof window === 'undefined') return;
  
  // Sanitize name before saving
  if (profile.name) {
    profile.name = sanitizeName(profile.name);
  }
  
  secureSetItem(getProfileStorageKey(), profile);
  const session = getSession();
  if (!session || session.role !== 'ADMIN') {
    syncProfile(profile);
  }

  if (session && session.role !== 'ADMIN' && profile.name && session.displayName !== profile.name) {
    updateSession({ displayName: profile.name });
  }
}

function ensureBadgeSeenField(profile) {
  if (!profile) return false;
  if (profile.lastSeenBadgeEarnedAt !== undefined && profile.lastSeenBadgeEarnedAt !== null) {
    return false;
  }

  if (Array.isArray(profile.achievements) && profile.achievements.length > 0) {
    const latest = profile.achievements.reduce((acc, entry) => {
      if (!entry?.unlockedAt) return acc;
      if (!acc) return entry.unlockedAt;
      return entry.unlockedAt > acc ? entry.unlockedAt : acc;
    }, null);
    profile.lastSeenBadgeEarnedAt = latest || profile.createdAt || new Date().toISOString();
  } else {
    profile.lastSeenBadgeEarnedAt = profile.createdAt || new Date().toISOString();
  }

  return true;
}

// Check if player has set their name
export function hasSetName() {
  if (typeof window === 'undefined') return false;
  const profile = getProfile();
  return profile && profile.name && profile.name.trim().length > 0;
}

// Get player name (sanitized)
export function getPlayerName() {
  if (typeof window === 'undefined') return null;
  const profile = getProfile();
  return profile && profile.name ? sanitizeName(profile.name) : null;
}

// Initialize game-specific stats
function initGameStats() {
  return {
    gamesPlayed: 0,
    gamesWon: 0,
    currentStreak: 0,
    longestStreak: 0,
    lastPlayedDate: null,
    history: [], // Array of result objects
    // Game-specific stats
    bestTime: null, // For crossword
    averageAttempts: 0, // For wordle, connections
    totalAttempts: 0,
    perfectGames: 0, // Zero mistakes
  };
}

// Initialize Spelling Bee specific stats
function initSpellingStats() {
  return {
    gamesPlayed: 0,
    gamesWon: 0,
    currentStreak: 0,
    longestStreak: 0,
    maxStreak: 0,
    lastPlayedDate: null,
    history: [],
    totalWords: 0,
    totalPangrams: 0,
    totalScore: 0,
    averageScore: 0,
    rankDistribution: {},
    queenBeeCount: 0, // Times reached 100%
  };
}

// Initialize Waffle specific stats
function initWaffleStats() {
  return {
    gamesPlayed: 0,
    gamesWon: 0,
    perfectGames: 0,
    currentStreak: 0,
    longestStreak: 0,
    lastPlayedDate: null,
    history: [],
    totalSwaps: 0,
    averageSwaps: 0,
    perfectSolves: 0, // Minimum swaps used
  };
}

// Initialize Combinations specific stats
function initCombinationsStats() {
  return {
    gamesPlayed: 0,
    gamesWon: 0,
    perfectGames: 0,
    currentStreak: 0,
    longestStreak: 0,
    lastPlayedDate: null,
    history: [],
    totalScore: 0,
    averageScore: 0,
    maxComboLength: 0,
    totalBonusWords: 0,
  };
}

// Generate unique user ID
function generateUserId() {
  return `user_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

export const getTodayString = getCairoDateKey;

function isDailyResult(gameName, result) {
  if (!result) return false;
  return result.mode === 'daily' || (result.mode === undefined && (
    result.puzzleId === `${gameName}-${result.date}` ||
    (gameName === 'wordle' && result.puzzleId === `daily-${result.date}`) ||
    (gameName === 'spelling' && result.isComplete)
  ));
}

export function getDailyCompletion(gameName, gameStats, date = getTodayString()) {
  const result = gameStats?.lastDailyResult?.date === date
    ? gameStats.lastDailyResult
    : gameStats?.history?.find(entry => entry.date === date && isDailyResult(gameName, entry));
  if (!result) return null;
  return {
    win: result.win ?? result.isComplete,
    attempts: result.attempts,
    score: result.score,
    streak: result.streak ?? gameStats.currentStreak,
  };
}

export function recordGameResult(gameName, result) {
  const profile = getProfile();
  const gameStats = profile.games[gameName];
  const today = getTodayString();
  const day = isDateKey(result.date) && result.date <= today ? result.date : today;
  const dayIndex = gameStats.history.findIndex(entry => entry.date === day);
  const previous = dayIndex >= 0 ? gameStats.history[dayIndex] : null;
  const latest = !gameStats.lastPlayedDate || day >= gameStats.lastPlayedDate;
  const newDay = !previous;

  const daily = isDailyResult(gameName, result) ? { ...result, date: day }
    : isDailyResult(gameName, previous) ? previous : null;


  if (newDay) {
    gameStats.history.push({ ...result, date: day });
    gameStats.gamesPlayed++;
  } else {
    gameStats.history[dayIndex] = { ...result, date: day };
  }

  if (result.win && !previous?.win) gameStats.gamesWon++;
  if (!result.win && previous?.win) gameStats.gamesWon = Math.max(0, gameStats.gamesWon - 1);
  if (latest) {
    const wins = new Set(gameStats.history.filter(entry => entry.win).map(entry => entry.date));
    let streak = 0;
    for (let date = day; wins.has(date); date = shiftDateKey(date, -1)) streak++;
    gameStats.currentStreak = streak;
    gameStats.longestStreak = Math.max(gameStats.longestStreak, streak);
    gameStats.lastPlayedDate = day;
  }

  if (daily && (!gameStats.lastDailyResult || daily.date >= gameStats.lastDailyResult.date)) {
    const { date, win, attempts, score } = daily;
    const streak = isDailyResult(gameName, result) ? gameStats.currentStreak : daily.streak;
    gameStats.lastDailyResult = { date, win, attempts, score, streak };
  }

  if (result.attempts !== undefined) {
    gameStats.totalAttempts = (Number(gameStats.totalAttempts) || 0) + Number(result.attempts) - Number(previous?.attempts ?? 0);
    const avg = gameStats.totalAttempts / gameStats.gamesPlayed;
    gameStats.averageAttempts = Number.isFinite(avg) ? Math.round(avg * 100) / 100 : 0;
  }

  // Update best time
  if (result.time !== undefined) {
    if (!gameStats.bestTime || result.time < gameStats.bestTime) {
      gameStats.bestTime = result.time;
    }
  }
  
  // Track perfect games (only for new games, not same-day replays)
  if (result.perfect && newDay) {
    gameStats.perfectGames = (gameStats.perfectGames || 0) + 1;
  }
  
  saveProfile(profile);
  
  // Check for achievements
  return checkAchievements(profile, gameName, result);
}

function getYesterdayString() {
  return shiftDateKey(getCairoDateKey(), -1);
}

// Check if user missed a day (resets streak)
export function checkStreakValidity(gameName) {
  const profile = getProfile();
  const gameStats = profile.games[gameName];
  const today = getTodayString();
  const yesterday = getYesterdayString();
  
  // If last played was not today or yesterday, streak is broken
  if (gameStats.lastPlayedDate && 
      gameStats.lastPlayedDate !== today && 
      gameStats.lastPlayedDate !== yesterday) {
    gameStats.currentStreak = 0;
    saveProfile(profile);
  }
}

// Get game statistics
export function getGameStats(gameName) {
  const profile = getProfile();
  if (!profile) return initGameStats();
  checkStreakValidity(gameName);
  return profile.games[gameName];
}

// Get all statistics
export function getAllStats() {
  const profile = getProfile();
  return {
    wordle: profile.games.wordle,
    connections: profile.games.connections,
    crossword: profile.games.crossword,
    numbers: profile.games.numbers,
    trivia: profile.games.trivia,
    strands: profile.games.strands,
    spelling: profile.games.spelling,
    waffle: profile.games.waffle,
    combinations: profile.games.combinations,
  };
}

// Save game to profile (Simplified version for Spelling Bee)
export function saveGameToProfile(gameName, data) {
  const profile = getProfile();
  const today = getTodayString();
  
  if (gameName === 'spelling') {
    const gameStats = profile.games.spelling;
    
    // Check if already played today
    const existingIndex = gameStats.history.findIndex(h => h.date === today);
    if (existingIndex !== -1) {
      // Update existing
      gameStats.history[existingIndex] = { date: today, ...data.stats };
    } else {
      // Add new
      gameStats.history.push({ date: today, ...data.stats });
      gameStats.gamesPlayed++;
    }
    
    // Update cumulative stats - Recalculate from history to prevent double counting
    gameStats.totalWords = gameStats.history.reduce((sum, h) => sum + (h.wordsFound || 0), 0);
    gameStats.totalPangrams = gameStats.history.reduce((sum, h) => sum + (h.pangramsFound || 0), 0);
    gameStats.totalScore = gameStats.history.reduce((sum, h) => sum + (h.score || 0), 0);
    
    if (gameStats.gamesPlayed > 0) {
      gameStats.averageScore = gameStats.totalScore / gameStats.gamesPlayed;
    }

    // Update rank distribution - Recalculate
    const distribution = {};
    gameStats.history.forEach(h => {
      if (h.rank) {
        distribution[h.rank] = (distribution[h.rank] || 0) + 1;
      }
    });
    gameStats.rankDistribution = distribution;
    
    // Check Queen Bee (100% completion)
    const completeGames = gameStats.history.filter(h => h.isComplete).length;
    gameStats.queenBeeCount = completeGames;
    // For Spelling Bee, we might consider a "win" as essentially any game played, 
    // or maybe reaching Genius, but for now let's keep gamesWon = gamesPlayed 
    // or maybe just track Queen Bees. 
    // The previous code did gameStats.gamesWon++ if isComplete.
    // Let's set gamesWon to count of 'Genius' rank or higher?
    // For consistency with other games, let's say "Win" is reaching Genius.
    // But for now, let's just stick to recalculating based on IsComplete (Queen Bee) 
    // or arguably reaching Genius.
    // Let's stick to Queen Bee = Win for this specific counter if that's what was intended.
    gameStats.gamesWon = completeGames;
    
    // Update streak
    if (gameStats.lastPlayedDate === getYesterdayString()) {
      gameStats.currentStreak++;
    } else if (gameStats.lastPlayedDate !== today) {
      gameStats.currentStreak = 1;
    }
    
    if (gameStats.currentStreak > gameStats.maxStreak) {
      gameStats.maxStreak = gameStats.currentStreak;
    }
    if (gameStats.currentStreak > gameStats.longestStreak) {
      gameStats.longestStreak = gameStats.currentStreak;
    }
    
    gameStats.lastPlayedDate = today;
    
    saveProfile(profile);
  }
}

// Check and unlock achievements
function checkAchievements(profile, gameName, result) {
  const newAchievements = [];
  const gameStats = profile.games[gameName];
  
  // Import achievements dynamically to avoid circular dependency
  const achievements = require('./achievementsEngine').ACHIEVEMENTS;
  
  achievements.forEach(achievement => {
    // Skip if already unlocked
    if (profile.achievements.some(a => a.id === achievement.id)) {
      return;
    }
    
    // Check unlock condition
    if (achievement.check(profile, gameName, result, gameStats)) {
      const unlockedAchievement = {
        id: achievement.id,
        unlockedAt: new Date().toISOString(),
        game: gameName,
      };
      profile.achievements.push(unlockedAchievement);
      newAchievements.push(achievement);
    }
  });
  
  if (newAchievements.length > 0) {
    saveProfile(profile);
  }
  
  return newAchievements;
}

// Check achievements for a specific game without altering stats
export function checkAchievementsForGame(gameName, result) {
  const profile = getProfile();
  if (!profile || !profile.games || !profile.games[gameName]) {
    return [];
  }
  return checkAchievements(profile, gameName, result);
}

// Get history for date range
export function getHistoryForDateRange(gameName, days = 7) {
  const gameStats = getProfile()?.games?.[gameName];
  
  // Return empty results if game stats don't exist or have no history
  if (!gameStats || !gameStats.history) {
    const today = getCairoDateKey();
    const results = [];
    for (let i = days - 1; i >= 0; i--) {
      const dateString = shiftDateKey(today, -i);
      results.push({
        date: dateString,
        result: null,
      });
    }
    return results;
  }
  
  const today = getCairoDateKey();
  const results = [];
  
  for (let i = days - 1; i >= 0; i--) {
    const dateString = shiftDateKey(today, -i);
    
    const result = gameStats.history.find(h => h.date === dateString);
    results.push({
      date: dateString,
      result: result || null,
    });
  }
  
  return results;
}

// Check if played today
export function hasPlayedToday(gameName) {
  const profile = getProfile();
  const gameStats = profile?.games?.[gameName];
  if (!gameStats) return false;
  const today = getTodayString();
  return gameStats.lastPlayedDate === today;
}

export function getTimeUntilNextPuzzle() {
  const diff = getMillisecondsUntilCairoReset();
  const hours = Math.floor(diff / (1000 * 60 * 60));
  const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
  const seconds = Math.floor((diff % (1000 * 60)) / 1000);
  
  return { hours, minutes, seconds, totalMs: diff };
}

// Update settings
export function updateSettings(newSettings) {
  const profile = getProfile();
  profile.settings = { ...profile.settings, ...newSettings };
  saveProfile(profile);
}

// Get total achievements unlocked
export function getAchievementCount() {
  const profile = getProfile();
  return profile.achievements.length;
}

// Get all unlocked achievements
export function getUnlockedAchievements() {
  const profile = getProfile();
  return profile.achievements;
}

// Avatar Management Functions

/**
 * Get current avatar ID
 * @returns {string} Avatar ID or default
 */
export function getAvatarId() {
  const profile = getProfile();
  if (!profile) return DEFAULT_AVATAR_ID;
  
  // Ensure avatar ID is valid
  if (profile.avatarId && isValidAvatarId(profile.avatarId)) {
    return profile.avatarId;
  }
  
  return DEFAULT_AVATAR_ID;
}

/**
 * Set player avatar
 * @param {string} avatarId - ID of the avatar to set
 * @returns {boolean} Success status
 */
export function setAvatar(avatarId) {
  if (!avatarId || !isValidAvatarId(avatarId)) {
    return false;
  }
  
  const profile = getProfile();
  if (!profile) return false;
  
  profile.avatarId = avatarId;
  saveProfile(profile);
  return true;
}

/**
 * Ensure avatar field exists in profile (migration helper)
 */
export function ensureAvatarField() {
  const profile = getProfile();
  if (!profile) return;
  
  if (!profile.avatarId || !isValidAvatarId(profile.avatarId)) {
    profile.avatarId = DEFAULT_AVATAR_ID;
    saveProfile(profile);
  }
}

/**
 * Get calculated win rate for a game
 * Uses centralized statsCalculator for consistency
 * @param {string} gameName - Name of the game
 * @returns {number} Win rate percentage (0-100)
 */
export function getWinRate(gameName) {
  const profile = getProfile();
  if (!profile || !profile.games || !profile.games[gameName]) {
    return 0;
  }
  
  const stats = profile.games[gameName];
  return calculateWinRate(stats.gamesWon || 0, stats.gamesPlayed || 0);
}

/**
 * Get validated game stats (prevents invalid win rates)
 * @param {string} gameName - Name of the game
 * @returns {Object} Validated game stats
 */
export function getValidatedGameStats(gameName) {
  const profile = getProfile();
  if (!profile || !profile.games || !profile.games[gameName]) {
    return validateGameStats({});
  }
  
  return validateGameStats(profile.games[gameName]);
}
