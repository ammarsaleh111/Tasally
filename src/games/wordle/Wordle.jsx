'use client';

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { 
  getDailyWord, 
  getRandomWord,
  evaluateGuess, 
  loadGameState, 
  saveGameState,
  LETTER_STATUS,
  DEFAULT_WORD_LENGTH,
  MAX_GUESSES
} from './wordleLogic';
import { validateWordAsync, isWordLocallyKnown } from '@/utils/wordValidation';
import WordleGrid from '@/components/WordleGrid';
import Keyboard from '@/components/Keyboard';
import GameHeader from '@/components/GameHeader';
import Toast from '@/components/Toast';
import GameCompletion from '@/components/GameCompletion';
import ModeSelection from './ModeSelection';
import StatisticsModal from '@/components/StatisticsModal';
import LearningLogModal from '@/components/LearningLogModal';
import ShareResults from '@/components/ShareResults';
import BadgeToastQueue from '@/components/BadgeToastQueue';
import BadgeDetailsSheet from '@/components/BadgeDetailsSheet';
import BadgeEarnedRecap from '@/components/BadgeEarnedRecap';
import BadgesProgressWidget from '@/components/BadgesProgressWidget';
import BadgesDrawer from '@/components/BadgesDrawer';
import DailyReminder from '@/components/DailyReminder';
import WinConfettiOverlay from '@/components/WinConfettiOverlay';
import { recordGameResult, getGameStats, getTodayString } from '@/utils/profileManager';
import { trackGameStart, trackGameEnd } from '@/utils/sessionTracker';
import { addWordToLog } from '@/utils/learningLogEngine';
import { useRankedRound } from "@/hooks/useRankedRound";
import { startRankedRound, submitRankedAnswer, submitResult } from '@/utils/resultsClient';
import { getUserStorageKey } from '@/utils/storageKeys';
import TutorialPanel from '@/components/tutorial/TutorialPanel';
import { GAME_TUTORIALS } from '@/data/tutorials';
import { useTutorial } from '@/hooks/useTutorial';
import { useGameContext } from '@/hooks/useGameContext';


export default function WordleGame({ dailyDate }) {
  // --- Game Context (for group/global routing) ---
  const { returnUrl, returnLabel, isGroupGame, groupName, groupId } = useGameContext();

  // --- Game State ---
  const [view, setView] = useState('MENU'); // 'MENU' | 'GAME'
  const [mode, setMode] = useState('daily'); // 'daily' | 'unlimited'
  const [gameDate, setGameDate] = useState(null);
  const dailyRound = useRankedRound("wordle", gameDate, groupId);
  const unlimitedRound = useRef(null);
  const starting = useRef(false);
  const [wordLength, setWordLength] = useState(DEFAULT_WORD_LENGTH);
  
  const [solution, setSolution] = useState('');
  const [guesses, setGuesses] = useState([]); 
  const [currentGuess, setCurrentGuess] = useState('');
  const [gameStatus, setGameStatus] = useState('playing'); // 'playing', 'won', 'lost'
  const [keyStatuses, setKeyStatuses] = useState({}); 

  // --- UI State ---
  const [toast, setToast] = useState(null); // { message, type, id }
  const [showResultModal, setShowResultModal] = useState(false);
  const [showStats, setShowStats] = useState(false);
  const [showLearningLog, setShowLearningLog] = useState(false);
  const [stats, setStats] = useState(null);
  const [isShaking, setIsShaking] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const [badgeUnlocks, setBadgeUnlocks] = useState([]);
  const [selectedBadge, setSelectedBadge] = useState(null);
  const [showBadgesDrawer, setShowBadgesDrawer] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(null);
  const [showWinConfetti, setShowWinConfetti] = useState(false);
  const [hasCelebratedWin, setHasCelebratedWin] = useState(false);
  const [revealSolution, setRevealSolution] = useState(false);

  const guessesRef = useRef([]);
  const startTimeRef = useRef(null);
  const prevWinRef = useRef(false);
  const initialWinHandledRef = useRef(false);
  const gameEndHandledRef = useRef(false);
  const confirmedGuesses = useMemo(() => guesses.filter(guess => !guess.pending), [guesses]);

  const tutorial = GAME_TUTORIALS.wordle;
  const {
    isOpen: isTutorialOpen,
    openManual: openHowToPlay,
    close: closeTutorial,
    skip: skipTutorial,
    complete: completeTutorial,
    updateStep: updateTutorialStep,
    startMode,
    lastStep,
  } = useTutorial(tutorial.id, { auto: view === 'GAME' });


  const syncGuesses = useCallback((updater) => {
    setGuesses(prev => {
      const next = updater(prev);
      guessesRef.current = next;
      return next;
    });
  }, []);

    const getWinMessage = useCallback((count) => {
      const messages = ['Genius', 'Magnificent', 'Impressive', 'Splendid', 'Great', 'Phew'];
      return messages[Math.min(count - 1, 5)];
    }, []);

  const winStorageKey = useMemo(() => {
    if (mode !== 'daily') return null;
    return getUserStorageKey(`wordle-win-celebrated-${getTodayString()}-${wordLength}`);
  }, [mode, wordLength]);

  // --- Helpers ---
  const showToast = useCallback((message, type = 'default') => {
    setToast({ message, type, id: Date.now() });
  }, []);

  const handleToastExit = () => {
    setToast(null);
  };

  // Load stats from profileManager
  useEffect(() => {
    const gameStats = getGameStats('wordle');
    setStats(gameStats);
  }, []);

  useEffect(() => {
    guessesRef.current = guesses;
  }, [guesses]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!winStorageKey) {
      setHasCelebratedWin(false);
      return;
    }
    setHasCelebratedWin(localStorage.getItem(winStorageKey) === '1');
  }, [winStorageKey]);

  // Update stats when game ends using profileManager
  const updateStats = useCallback((won, guessCount, latestGuesses, revealedSolution = solution, duration = null) => {
    if (gameEndHandledRef.current) return;
    gameEndHandledRef.current = true;

    const sourceGuesses = latestGuesses || guessesRef.current;
    const confirmedGuesses = sourceGuesses.filter(guess => !guess.pending);
    const result = {
      mode,
      date: mode === 'daily' ? gameDate : getTodayString(),
      win: won,
      attempts: guessCount,
      elapsedMs: duration,
      ...(duration === null ? {} : { time: duration / 1000 }),
      puzzleId: mode === 'daily' ? `daily-${gameDate}` : `unlimited-${Date.now()}`,
      guesses: confirmedGuesses.map(g => ({ word: g.word, evaluation: g.evaluation })),
    };
    
    // Record result and check for achievements
    const achievements = recordGameResult('wordle', result);
    
    // Track game end in session
    trackGameEnd('wordle', result);
    
    const pending = mode === 'daily' ? dailyRound.current : Promise.resolve(unlimitedRound.current);
    pending.then(round => submitResult('wordle', round, confirmedGuesses.map(guess => guess.word)))
      .catch(error => console.warn('[Wordle] Failed to submit result:', error));

    // Add solution word to Learning Log
    addWordToLog(revealedSolution, 'wordle');
    
    // Update local stats display
    const updatedStats = getGameStats('wordle');
    setStats(updatedStats);
    
    // Show badges
    setBadgeUnlocks(achievements || []);
  }, [mode, gameDate, solution, dailyRound]);

  /**
   * Validates that a word matches the expected length.
   * Returns the word if valid, or fetches a new one if not.
   */
  const validateAndGetWord = useCallback((word, expectedLength, mode) => {
    if (word && word.length === expectedLength) {
      return word;
    }
    // Word length mismatch - this should not happen with fixed logic
    if (process.env.NODE_ENV === 'development') {
      console.warn(`[Wordle] Word length mismatch: "${word}" (${word?.length}) vs expected ${expectedLength}. Fetching new word.`);
    }
    return mode === 'daily' ? getDailyWord() : getRandomWord(expectedLength);
  }, []);

  // --- Initialization ---
  const startGame = async (targetMode, targetLength) => {
    if (starting.current) return;
    starting.current = true;
    const round = targetMode === 'unlimited'
      ? await startRankedRound({ gameKey: 'wordle', mode: 'unlimited', wordLength: targetLength, groupId })
      : null;
    unlimitedRound.current = round;
    starting.current = false;
    setGameDate(targetMode === 'daily' ? getTodayString() : null);
    // Save preferences
    setMode(targetMode);
    setWordLength(targetLength);
    setView('GAME');
    setIsChecking(false);
    setShowWinConfetti(false);
    setRevealSolution(false);
    gameEndHandledRef.current = false;
    prevWinRef.current = false;
    
    setShowResultModal(false);
    // Track game start
    trackGameStart('wordle');
    startTimeRef.current = Date.now();
    setElapsedMs(null);

    const savedState = targetMode === "daily" ? loadGameState(targetMode, targetLength) : null;
    
    // Check if we have an active game in storage matching this config, OR if it's daily and already completed
    if (savedState && (savedState.status === 'playing' || (targetMode === 'daily'))) {
      setElapsedMs(Number.isFinite(savedState.elapsedMs) && savedState.elapsedMs >= 0 ? savedState.elapsedMs : null);
      if (savedState.status === 'playing' && Number.isFinite(savedState.startedAt) && savedState.startedAt <= Date.now()) {
        startTimeRef.current = savedState.startedAt;
      }
      let restoredSolution = savedState.solution || (targetMode === 'daily' ? getDailyWord() : getRandomWord(targetLength));
      // CRITICAL: Validate word length matches
      restoredSolution = validateAndGetWord(restoredSolution, targetLength, targetMode);
      setSolution(restoredSolution);
      const restoredGuesses = (savedState.guesses || []).map((guess, index) => ({
        id: `restored-${index}`,
        word: guess.word,
        evaluation: guess.evaluation,
        pending: false,
      }));
      syncGuesses(() => restoredGuesses);
      setGameStatus(savedState.status);
      setKeyStatuses({});
      setCurrentGuess('');
    } else {
      const newSolution = round ? '' : validateAndGetWord(
        targetMode === 'daily' ? getDailyWord() : getRandomWord(targetLength), targetLength, targetMode,
      );
      setSolution(newSolution);
      syncGuesses(() => []);
      setGameStatus('playing');
      setKeyStatuses({});
      setCurrentGuess('');
    }
  };

  const reconstructKeys = (loadedGuesses) => {
    const newKeyStatuses = {};
    loadedGuesses.forEach(g => {
      if (g.pending) return;
        g.word.split('').forEach((char, i) => {
            const currentKeyStatus = newKeyStatuses[char];
            const newKeyStatus = g.evaluation[i];
            
            if (currentKeyStatus === LETTER_STATUS.CORRECT) return;
            if (newKeyStatus === LETTER_STATUS.CORRECT) {
                newKeyStatuses[char] = LETTER_STATUS.CORRECT;
                return;
            }
            if (currentKeyStatus === LETTER_STATUS.PRESENT) return;
            newKeyStatuses[char] = newKeyStatus;
        });
    });
    setKeyStatuses(newKeyStatuses);
  };

  // Auto-Show Menu on Mount
  useEffect(() => {
    // If we wanted to auto-load existing game, we'd check localStorage here.
    // Requirement says "Show Mode Selection Screen... Only after user selects mode: Game loads".
    // So we persist in MENU state until user interaction.
    setView('MENU');
  }, []);

  useEffect(() => {
    reconstructKeys(guesses);
  }, [guesses]);

  // Save State Effect
  useEffect(() => {
    if (solution && view === 'GAME') {
        const confirmedGuesses = guesses
          .filter(guess => !guess.pending)
          .map(({ word, evaluation }) => ({ word, evaluation }));
        saveGameState(confirmedGuesses, gameStatus, solution, mode, wordLength, elapsedMs, startTimeRef.current, gameDate ?? getTodayString());
    }
    
  }, [guesses, gameStatus, solution, mode, wordLength, view, elapsedMs, gameDate]);

  useEffect(() => {
    if (view !== 'GAME' || gameStatus === 'playing') return;
    const timer = setTimeout(() => setShowResultModal(true), 1500);
    return () => clearTimeout(timer);
  }, [gameStatus, view]);

  // --- Game Actions ---
  const handlePlayAgain = () => {
    setShowResultModal(false);
    setIsChecking(false);
    setElapsedMs(null);
    setShowWinConfetti(false);
    setRevealSolution(false);
    gameEndHandledRef.current = false;
    prevWinRef.current = false;
    startTimeRef.current = Date.now();
    
    if (mode === 'unlimited') {
        void startGame(mode, wordLength);
    } else {
        // For Daily, prevent immediate replay if just finished.
        // Return to menu
        if (gameStatus === 'won' || gameStatus === 'lost') {
             triggerInvalidWordFeedback('Come back tomorrow for the next puzzle!');
        }
        setView('MENU');
    }
  };

  const handleMenuReturn = () => {
    setShowResultModal(false);
    setRevealSolution(false);
    setView('MENU');
  };

  const triggerInvalidWordFeedback = useCallback((message = 'Not in word list') => {
    showToast(message);
    setIsShaking(true);
    setTimeout(() => setIsShaking(false), 400);
  }, [showToast]);

  const handleConfirmedGuess = useCallback((guessEntry, currentGuesses, feedback) => {
    // Use passed guesses or fall back to ref (though ref might be stale if called immediately after update)
    // In strict 3-layer architecture, we should trust the explicitly passed state.
    const nextGuesses = currentGuesses || guessesRef.current;
    
    // We expect nextGuesses to already contain the validated, non-pending guess
    const confirmedCount = nextGuesses.filter(guess => !guess.pending).length;

    if (gameStatus !== 'playing') {
      return;
    }

    const duration = startTimeRef.current ? Date.now() - startTimeRef.current : null;
    if (feedback ? feedback.won : guessEntry.word === solution) {
      setElapsedMs(duration);
      
      setGameStatus('won');
      showToast(getWinMessage(confirmedCount), 'success');
      updateStats(true, confirmedCount, nextGuesses, feedback?.solution, duration);
      return;
    }

    if (confirmedCount >= MAX_GUESSES) {
      setElapsedMs(duration);
      setGameStatus('lost');
      updateStats(false, confirmedCount, nextGuesses, feedback?.solution, duration);
    }
  }, [gameStatus, solution, showToast, updateStats, getWinMessage]);

  const submitGuess = useCallback(async () => {
    if (gameStatus !== 'playing' || view !== 'GAME') return;
    if (isChecking) return;
    if (guessesRef.current.length >= MAX_GUESSES) return;

    if (currentGuess.length !== wordLength) {
      triggerInvalidWordFeedback('Not enough letters');
      return;
    }

    const guessWord = currentGuess.toUpperCase();
    const guessId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    
    // UI: Lock input, show checking state
    setIsChecking(true);

    try {
      let validationResult = { valid: true, source: 'local' };
      
      // If locally known, skip async entirely for speed
      if (!isWordLocallyKnown(guessWord)) {
        try {
          validationResult = await validateWordAsync(guessWord);
        } catch (error) {
          validationResult = { valid: false, source: 'error' };
        }
      }

      // If invalid, REJECT immediately without ever adding the row
      if (!validationResult?.valid) {
        triggerInvalidWordFeedback('Not in word list');
        return;
      }

      // If valid, Proceed to Add Row and Score
      const round = unlimitedRound.current;
      const feedback = round ? await submitRankedAnswer(round, guessesRef.current.length, guessWord) : null;
      if (feedback?.solution) setSolution(feedback.solution);
      const evaluation = feedback?.evaluation ?? evaluateGuess(guessWord, solution);
      const newGuess = { id: guessId, word: guessWord, evaluation, pending: false };
      
      // Calculate next state synchronously
      const nextGuesses = [...guessesRef.current, newGuess];
      
      // Update state
      syncGuesses(() => nextGuesses);
      setCurrentGuess('');
      
      // Check win/loss immediately with the new state
      handleConfirmedGuess(newGuess, nextGuesses, feedback);

    } catch (error) {
      triggerInvalidWordFeedback(error instanceof Error ? error.message : 'Could not submit your guess.');
    } finally {
      setIsChecking(false);
    }
  }, [gameStatus, view, isChecking, currentGuess, wordLength, syncGuesses, triggerInvalidWordFeedback, solution, handleConfirmedGuess]);

  const onKey = useCallback((key) => {
    if (isTutorialOpen) return;
    if (gameStatus !== 'playing' || view !== 'GAME' || isChecking) return;

    if (key === 'ENTER') {
      submitGuess();
    } else if (key === 'BACKSPACE') {
      setCurrentGuess(prev => prev.slice(0, -1));
    } else {
      if (currentGuess.length < wordLength && /^[A-Z]$/.test(key)) {
        setCurrentGuess(prev => prev + key);
      }
    }
  }, [isTutorialOpen, gameStatus, view, isChecking, currentGuess, wordLength, submitGuess]);

  // Keyboard Event Listener
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey ||
          document.querySelector('dialog[open], [role="dialog"][aria-modal="true"]') ||
          e.target instanceof HTMLElement && (e.target.isContentEditable || e.target.closest('input, textarea, select, button, a[href]') && ['Enter', ' '].includes(e.key))) return;
      if (e.target instanceof HTMLElement && e.target.closest('input, textarea, select')) return;
      const key = e.key.toUpperCase();
      if (key === 'ENTER' || key === 'BACKSPACE') {
        onKey(key);
      } else if (/^[A-Z]$/.test(key)) {
        onKey(key);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onKey]);

  useEffect(() => {
    const wonNow = gameStatus === 'won';
    if (!initialWinHandledRef.current) {
      prevWinRef.current = wonNow;
      initialWinHandledRef.current = true;
      return;
    }
    if (wonNow && !prevWinRef.current && !hasCelebratedWin) {
      setShowWinConfetti(true);
      setHasCelebratedWin(true);
      if (typeof window !== 'undefined' && winStorageKey) {
        localStorage.setItem(winStorageKey, '1');
      }
    }
    prevWinRef.current = wonNow;
  }, [gameStatus, hasCelebratedWin, winStorageKey]);

  // --- Render ---
  const solveTime = elapsedMs === null ? null : Math.floor(elapsedMs / 1000);

  if (view === 'MENU') {
    return (
      <>
        <GameHeader title="Wordle" returnUrl={returnUrl} returnLabel={returnLabel} />
        <ModeSelection dailyDate={dailyDate} onSelectMode={startGame} isGroupGame={isGroupGame} groupName={groupName} />
      </>
    );
  }

  return (
    <div className="flex flex-col items-center w-full h-screen overflow-hidden animate-fade-in-up">
      {toast && (
        <Toast 
            key={toast.id}
            message={toast.message} 
            type={toast.type} 
            onExited={handleToastExit} 
        />
      )}

      <BadgeToastQueue
        unlocks={badgeUnlocks}
        onView={(badge) => setSelectedBadge(badge)}
      />

      {/* Result Modal */}
      <GameCompletion
        isOpen={showResultModal}
        title={gameStatus === 'won' ? 'Solved!' : 'So close!'}
        onClose={() => setShowResultModal(false)}
      >
        <div className="flex flex-col items-center gap-4">
          <div className="w-full rounded-2xl border border-border-default bg-card p-4 text-center">
            {gameStatus === 'won' ? (
              <>
                <div className="text-sm uppercase tracking-wide text-text-muted">You nailed it</div>
                <div className="text-3xl font-bold text-wordle-correct mt-2">{solution}</div>
              </>
            ) : (
              <>
                <div className="text-sm uppercase tracking-wide text-text-muted">Reason</div>
                <div className="text-lg font-semibold text-foreground mt-2">
                  You used all {MAX_GUESSES} attempts.
                </div>
                <div className="mt-3">
                  {revealSolution ? (
                    <div className="text-2xl font-bold text-wordle-correct">{solution}</div>
                  ) : (
                    <button
                      onClick={() => setRevealSolution(true)}
                      className="px-4 py-2 rounded-full border border-border-default text-sm font-semibold text-foreground hover:bg-surface-hover transition"
                    >
                      Reveal Answer
                    </button>
                  )}
                </div>
              </>
            )}
          </div>

          <div className="w-full grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-xl border border-border-default bg-card px-3 py-2 text-center">
              <div className="text-xs uppercase tracking-wide text-text-muted">Attempts</div>
              <div className="text-lg font-bold text-foreground">{confirmedGuesses.length}</div>
            </div>
            <div className="rounded-xl border border-border-default bg-card px-3 py-2 text-center">
              <div className="text-xs uppercase tracking-wide text-text-muted">Time</div>
              <div className="text-lg font-bold text-foreground">
                {solveTime !== null ? `${Math.floor(solveTime / 60)}:${(solveTime % 60).toString().padStart(2, '0')}` : '—'}
              </div>
            </div>
          </div>

          {gameStatus === 'won' && (
            <ShareResults 
              gameName="wordle"
              result={{
                guesses: confirmedGuesses,
                win: true
              }}
              puzzleNumber={mode === 'daily' ? `#${gameDate}` : ''}
            />
          )}

          {mode === 'daily' && (
            <DailyReminder gameName="wordle" />
          )}

          <BadgeEarnedRecap badges={badgeUnlocks} />
          <div className="mt-3">
            <BadgesProgressWidget variant="compact" />
          </div>

          <div className="w-full h-px bg-border-default my-1"></div>

          <div className="flex flex-col gap-3 w-full">
            {mode === 'unlimited' ? (
              <button 
                onClick={handlePlayAgain}
                className="w-full py-3 rounded-lg bg-wordle-correct text-white font-bold hover:opacity-90 transition-opacity"
              >
                Retry
              </button>
            ) : (
              <button 
                onClick={handlePlayAgain}
                className="w-full py-3 rounded-lg border border-border-default text-foreground font-bold hover:bg-surface-hover transition-colors"
              >
                Next Daily Puzzle (Tomorrow)
              </button>
            )}
            <button 
              onClick={handleMenuReturn}
              className="w-full py-3 rounded-lg border border-border-default hover:bg-surface-hover font-bold transition-colors text-foreground"
            >
              Back to Menu
            </button>
          </div>
        </div>
      </GameCompletion>

      {/* Unified GameHeader - consistent with all other games */}
      <GameHeader
        title={mode === 'unlimited' ? `Wordle ${wordLength}` : 'Wordle'}
        puzzleDate={mode === 'daily' ? gameDate : undefined}
        onHowToPlay={openHowToPlay}
        onStats={() => setShowStats(true)}
        onBadges={() => setShowBadgesDrawer(true)}
        onLearningLog={() => setShowLearningLog(true)}
        gameComplete={gameStatus !== 'playing'}
        mode={mode}
        returnUrl={returnUrl}
        returnLabel={returnLabel}
      />

      {/* Main Game Content */}
      <div className="relative flex flex-col items-center w-full max-w-lg mx-auto px-4 pb-10 flex-1 overflow-y-auto scrollbar-hide">
        <WinConfettiOverlay
          active={showWinConfetti}
          gameName="wordle"
          onDone={() => setShowWinConfetti(false)}
        />

        {gameStatus !== 'playing' && !showResultModal && (
          <div className="mb-4 w-full rounded-xl border border-border-default bg-card px-4 py-3 text-sm text-foreground flex items-center justify-between">
            <div className="font-semibold">
              {gameStatus === 'won' ? '✅ Solved' : '❌ Not solved'}
            </div>
            <div className="text-xs text-text-muted">
              Attempts: {confirmedGuesses.length} · Time: {solveTime !== null ? `${Math.floor(solveTime / 60)}:${(solveTime % 60).toString().padStart(2, '0')}` : '—'}
            </div>
          </div>
        )}

        <div data-tutorial="wordle-board" className="w-full mt-6">
          <WordleGrid 
            guesses={guesses} 
            currentGuess={currentGuess} 
            length={wordLength} 
            gameStatus={gameStatus}
            isShaking={isShaking}
            isChecking={isChecking}
          />
        </div>
        
        <div data-tutorial="wordle-controls" className="w-full">
          <Keyboard 
            onKey={onKey} 
            keyStatuses={keyStatuses} 
            disabled={isChecking || isTutorialOpen}
          />
        </div>
      </div>

      {/* Statistics Modal */}
      {stats && (
        <StatisticsModal 
          isOpen={showStats} 
          onClose={() => setShowStats(false)} 
          gameName="wordle"
          stats={stats}
        />
      )}

      <TutorialPanel
        isOpen={isTutorialOpen}
        tutorial={tutorial}
        startAt={startMode === 'resume' ? lastStep : 0}
        resumeStep={lastStep}
        onStepChange={updateTutorialStep}
        onClose={closeTutorial}
        onSkip={skipTutorial}
        onComplete={completeTutorial}
      />
      
      {/* Learning Log Modal */}
      <LearningLogModal
        isOpen={showLearningLog}
        onClose={() => setShowLearningLog(false)}
        gameName="wordle"
      />

      <BadgesDrawer
        isOpen={showBadgesDrawer}
        onClose={() => setShowBadgesDrawer(false)}
      />

      <BadgeDetailsSheet
        badge={selectedBadge}
        isOpen={!!selectedBadge}
        onClose={() => setSelectedBadge(null)}
      />
    </div>
  );
}
