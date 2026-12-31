'use client';

import { useState, useEffect, useRef } from 'react';
import GameHeader from '@/components/GameHeader';
// NOTE: Learning Log removed - Numbers is not a word-based game
import StatisticsModal from '@/components/StatisticsModal';
import GameCompletion from '@/components/GameCompletion';
import ShareResults from '@/components/ShareResults';
import BadgeToastQueue from '@/components/BadgeToastQueue';
import BadgeDetailsSheet from '@/components/BadgeDetailsSheet';
import BadgeEarnedRecap from '@/components/BadgeEarnedRecap';
import BadgesProgressWidget from '@/components/BadgesProgressWidget';
import BadgesDrawer from '@/components/BadgesDrawer';
import DailyReminder from '@/components/DailyReminder';
import WinConfettiOverlay from '@/components/WinConfettiOverlay';
import Toast from '@/components/Toast';
import TutorialPanel from '@/components/tutorial/TutorialPanel';
import { GAME_TUTORIALS } from '@/data/tutorials';
import { useTutorial } from '@/hooks/useTutorial';
import { useRankedRound } from "@/hooks/useRankedRound";
import { startRankedRound, submitResult } from "@/utils/resultsClient";
import { useGameContext } from '@/hooks/useGameContext';
import { recordGameResult, getGameStats, getTodayString } from '@/utils/profileManager';
import {
  getDailyPuzzle,
  generateRandomPuzzle,
  calculate,
  checkSolution,
  getHint,
  OPERATORS
} from './numbersLogic';

export default function NumbersGame() {
  const { returnUrl, returnLabel, isGroupGame, groupName, groupId } = useGameContext();

  // Game state
  const [puzzle, setPuzzle] = useState(null);
  const [availableNumbers, setAvailableNumbers] = useState([]);
  const [selectedNumbers, setSelectedNumbers] = useState([]);
  const [currentExpression, setCurrentExpression] = useState('');
  const [expressionSteps, setExpressionSteps] = useState([]);
  const [gameWon, setGameWon] = useState(false);
  const [gameLost, setGameLost] = useState(false);
  const [showConfetti, setShowConfetti] = useState(false);
  
  // Modals
  const [showStats, setShowStats] = useState(false);
  // Learning Log state removed - not applicable for math puzzles
  
  // Toast
  const [toast, setToast] = useState(null);
  
  // Mode
  const [mode, setMode] = useState(isGroupGame ? 'practice' : 'daily');
  const dailyRound = useRankedRound('numbers', mode === 'daily' ? puzzle?.date : null, groupId);
  const unlimitedRound = useRef(null);
  const loadVersion = useRef(0);
  
  // Stats
  const [stats, setStats] = useState(null);
  const [badgeUnlocks, setBadgeUnlocks] = useState([]);
  const [selectedBadge, setSelectedBadge] = useState(null);
  const [showBadgesDrawer, setShowBadgesDrawer] = useState(false);

  const tutorial = GAME_TUTORIALS.numbers;
  const {
    isOpen: isTutorialOpen,
    openManual: openHowToPlay,
    close: closeTutorial,
    skip: skipTutorial,
    complete: completeTutorial,
    updateStep: updateTutorialStep,
    startMode,
    lastStep,
  } = useTutorial(tutorial.id);
  
  // Toast handler
  const handleToastExit = () => {
    setToast(null);
  };

  // Load stats on mount
  useEffect(() => {
    const gameStats = getGameStats('numbers');
    setStats(gameStats);
  }, []);

  const loadPuzzle = async () => {
    const version = ++loadVersion.current;
    setPuzzle(null);
    const round = mode === 'daily' ? null : await startRankedRound({ gameKey: 'numbers', mode: 'unlimited', groupId });
    if (loadVersion.current !== version) return;
    unlimitedRound.current = round;
    const newPuzzle = mode === 'daily' ? getDailyPuzzle() : (round?.puzzle ?? generateRandomPuzzle());
    setPuzzle(newPuzzle);
    setAvailableNumbers(newPuzzle.numbers);
    setSelectedNumbers([]);
    setCurrentExpression('');
    setExpressionSteps([]);
    setGameWon(false);
    setGameLost(false);
  };

  // Initialize puzzle
  useEffect(() => {
    loadPuzzle();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, groupId]);

  const showToast = (message, type = 'info') => {
    setToast({ message, type, id: Date.now() });
  };

  const handleNumberClick = (number, index) => {
    if (gameWon || gameLost) return;
    if (selectedNumbers.some((selection) => selection.index === index)) return;
    
    if (selectedNumbers.length === 2) {
      showToast('Select an operator to combine the numbers', 'warning');
      return;
    }
    
    // Add to selected numbers
    setSelectedNumbers([...selectedNumbers, { value: number, index }]);
    
    // Build expression string
    const newExpr = currentExpression 
      ? `${currentExpression} ${number}`
      : `${number}`;
    setCurrentExpression(newExpr);
  };

  const handleOperatorClick = (operator) => {
    if (gameWon || gameLost) return;
    
    if (selectedNumbers.length !== 2) {
      showToast('Select two numbers first', 'warning');
      return;
    }
    
    const [first, second] = selectedNumbers;
    const result = calculate(first.value, second.value, operator);
    
    if (result === null) {
      showToast('Invalid operation (division by zero)', 'error');
      return;
    }
    
    // Create new expression step
    const operation = `${first.value} ${operator} ${second.value} = ${result}`;
    const newSteps = [...expressionSteps, {
      operation,
      result,
      num1: first.value,
      num2: second.value,
      operator,
    }];
    setExpressionSteps(newSteps);
    
    // Remove used numbers and add result
    const newAvailable = availableNumbers.filter((_, i) => 
      i !== first.index && i !== second.index
    );
    newAvailable.push(result);
    setAvailableNumbers(newAvailable);
    
    // Reset selection
    setSelectedNumbers([]);
    setCurrentExpression('');
    
    // Check if we hit the target
    if (result === puzzle.target) {
      handleWin(newSteps);
    } else if (newAvailable.length === 1) {
      // Only one number left and it's not the target
      handleLoss(result, newSteps);
    }
  };

  const sendRankedResult = (steps) => {
    const pending = mode === 'daily' ? dailyRound.current : Promise.resolve(unlimitedRound.current);
    pending.then(round => submitResult('numbers', round, steps))
      .catch(error => console.warn('[Numbers] Failed to submit result:', error));
  };

  const handleWin = (steps = expressionSteps) => {
    sendRankedResult(steps);
    setGameWon(true);
    setShowConfetti(true);
    showToast(`🎉 Perfect! You hit ${puzzle.target}!`, 'success');
    
    // Update stats using profileManager
    const result = {
      mode,
      date: mode === 'daily' ? puzzle.date : getTodayString(),
      win: true,
      attempts: steps.length,
      exact: true,
      difference: 0,
      puzzleId: mode === 'daily' ? `numbers-${getTodayString()}` : `practice-${Date.now()}`,
    };
    
    const achievements = recordGameResult('numbers', result);
    const updatedStats = getGameStats('numbers');
    setStats(updatedStats);
    
    setBadgeUnlocks(achievements || []);
  };

  const handleLoss = (finalResult, steps = expressionSteps) => {
    sendRankedResult(steps);
    setGameLost(true);
    const diff = Math.abs(finalResult - puzzle.target);
    showToast(`Close! You got ${finalResult} (off by ${diff})`, 'error');
    
    // Update stats using profileManager
    const result = {
      mode,
      date: mode === 'daily' ? puzzle.date : getTodayString(),
      win: false,
      attempts: steps.length,
      exact: false,
      difference: diff,
      puzzleId: mode === 'daily' ? `numbers-${getTodayString()}` : `practice-${Date.now()}`,
    };
    
    const achievements = recordGameResult('numbers', result);
    const updatedStats = getGameStats('numbers');
    setStats(updatedStats);
    setBadgeUnlocks(achievements || []);
  };

  const handleUndo = () => {
    if (expressionSteps.length === 0) {
      if (selectedNumbers.length > 0) {
        setSelectedNumbers([]);
        setCurrentExpression('');
      }
      return;
    }
    
    // Proper undo: remove the last step and reconstruct state
    const newSteps = expressionSteps.slice(0, -1);
    setExpressionSteps(newSteps);
    
    // Reconstruct available numbers by replaying steps from the original puzzle
    let nums = [...puzzle.numbers];
    for (const step of newSteps) {
      const parsed = typeof step.operation === 'string'
        ? step.operation.match(/(-?\d+)\s*[+\-×÷]\s*(-?\d+)\s*=\s*(-?\d+(?:\.\d+)?)/)
        : null;
      const num1 = step.num1 ?? (parsed ? Number(parsed[1]) : undefined);
      const num2 = step.num2 ?? (parsed ? Number(parsed[2]) : undefined);

      const idx1 = nums.indexOf(num1);
      if (idx1 !== -1) nums.splice(idx1, 1);
      const idx2 = nums.indexOf(num2);
      if (idx2 !== -1) nums.splice(idx2, 1);
      nums.push(step.result);
    }
    setAvailableNumbers(nums);
    setSelectedNumbers([]);
    setCurrentExpression('');
  };

  const handleReset = () => {
    loadPuzzle();
  };

  const handleShowHint = () => {
    const hint = getHint(puzzle);
    showToast(hint, 'info');
  };

  const handleCheckSolution = () => {
    if (availableNumbers.length !== 1) {
      showToast('Keep combining until you have one number left', 'warning');
      return;
    }
    
    const result = availableNumbers[0];
    if (result === puzzle.target) {
      handleWin();
    } else {
      handleLoss(result);
    }
  };

  if (!puzzle) {
     return (
      <div className="h-screen flex items-center justify-center">
        <div className="text-2xl text-text-muted">Loading puzzle...</div>
      </div>
    );
  }

  const gameComplete = gameWon || gameLost;

  return (
    <div className="h-screen flex flex-col overflow-hidden animate-fade-in-up">
      <GameHeader
        puzzleDate={mode === 'daily' ? puzzle.date : undefined}
        status={`Target ${puzzle.target}. ${currentExpression || `${availableNumbers.length} numbers available`}.`}
        outcome={gameWon ? 'Target reached.' : gameLost ? 'Puzzle ended. Target not reached.' : ''}
        title="Numbers"
        onHowToPlay={openHowToPlay}
        onStats={() => setShowStats(true)}
        onBadges={() => setShowBadgesDrawer(true)}
        // Learning Log removed - Numbers is not a word-based game
        gameComplete={gameComplete}
        returnUrl={returnUrl}
        returnLabel={returnLabel}
      />

      <BadgeToastQueue
        unlocks={badgeUnlocks}
        onView={(badge) => setSelectedBadge(badge)}
      />

      <div className="flex-1 overflow-y-auto scrollbar-hide">
        <div className="relative flex flex-col items-center justify-center p-4 min-h-full">
        <WinConfettiOverlay
          active={showConfetti}
          gameName="numbers"
          onDone={() => setShowConfetti(false)}
        />
        <div className="max-w-2xl w-full space-y-6">
          {/* Target Display */}
          <div className="text-center" data-tutorial="numbers-target">
            <div className="text-sm text-text-muted mb-2">Target Number</div>
            <div className="text-6xl font-bold text-wordle-correct mb-4">
              {puzzle.target}
            </div>
            <div className="text-sm text-text-muted">
              {mode === 'daily' ? puzzle.story || '📅 Daily Challenge' : '🎲 Practice Mode'}
            </div>
          </div>

          {/* Expression Steps */}
          {expressionSteps.length > 0 && (
            <div className="bg-surface rounded-xl p-4 border-2 border-card-border">
              <div className="text-sm text-text-muted mb-2">Your Steps:</div>
              <div className="space-y-1">
                {expressionSteps.map((step, i) => (
                  <div key={i} className="text-foreground font-mono text-sm">
                    {i + 1}. {step.operation}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Current Selection */}
          {currentExpression && (
            <div className="bg-connections-yellow/20 rounded-xl p-4 border-2 border-connections-yellow">
              <div className="text-sm text-text-muted mb-1">Selected:</div>
              <div className="text-2xl font-bold text-foreground">
                {currentExpression}
              </div>
            </div>
          )}

          {/* Available Numbers */}
          <div data-tutorial="numbers-choices">
            <div className="text-sm text-text-muted mb-3 text-center">
              Available Numbers ({availableNumbers.length})
            </div>
            <div className="grid grid-cols-3 gap-3">
              {availableNumbers.map((num, index) => (
                <button
                  key={`${num}-${index}`}
                  onClick={() => handleNumberClick(num, index)}
                  disabled={gameWon || gameLost}
                  className={`
                    h-16 rounded-xl text-2xl font-bold
                    transition-all duration-200
                    ${selectedNumbers.some(s => s.index === index)
                      ? 'bg-connections-yellow text-background scale-95'
                      : 'bg-card border-2 border-card-border text-foreground hover:border-border-active hover:scale-105'
                    }
                    ${(gameWon || gameLost) ? 'opacity-50 cursor-not-allowed' : 'active:scale-95'}
                  `}
                >
                  {Number.isInteger(num) ? num : num.toFixed(1)}
                </button>
              ))}
            </div>
          </div>

          {/* Operators */}
          <div data-tutorial="numbers-operators">
            <div className="text-sm text-text-muted mb-3 text-center">
              Choose Operation
            </div>
            <div className="grid grid-cols-4 gap-3">
              {OPERATORS.map((op) => (
                <button
                  key={op}
                  onClick={() => handleOperatorClick(op)}
                  disabled={selectedNumbers.length !== 2 || gameWon || gameLost}
                  className={`
                    min-h-14 min-w-11 rounded-xl text-3xl font-bold
                    bg-button-primary text-button-text
                    transition-all duration-200
                    hover:scale-105 active:scale-95
                    disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:scale-100
                  `}
                >
                  {op}
                </button>
              ))}
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex gap-3">
            <button
              onClick={handleUndo}
              className="flex-1 bg-surface border-2 border-card-border text-foreground py-3 rounded-xl font-semibold hover:border-border-active transition-all"
            >
              ↶ Undo
            </button>
            <button
              onClick={handleShowHint}
              className="flex-1 bg-surface border-2 border-card-border text-foreground py-3 rounded-xl font-semibold hover:border-border-active transition-all"
            >
              💡 Hint
            </button>
            <button
              onClick={handleReset}
              className="flex-1 bg-surface border-2 border-card-border text-foreground py-3 rounded-xl font-semibold hover:border-border-active transition-all"
            >
              🔄 Reset
            </button>
          </div>

          {/* Check Solution Button */}
          {availableNumbers.length === 1 && !gameWon && !gameLost && (
            <button
              onClick={handleCheckSolution}
              className="w-full bg-button-primary text-button-text py-4 rounded-xl font-bold text-lg hover:scale-105 active:scale-95 transition-all"
            >
              Check Solution
            </button>
          )}

          {/* New Puzzle Button (after game ends) */}
          {(gameWon || gameLost) && (
            <GameCompletion title={gameWon ? "Target reached!" : "Puzzle complete"}>
              {/* Share Results */}
              {gameWon && (
                <ShareResults
                  gameName="numbers"
                  result={{
                    exact: true,
                    difference: 0,
                    win: true
                  }}
                  puzzleNumber={mode === 'daily' ? `#${getTodayString()}` : ''}
                />
              )}

              {/* Daily Reminder */}
              {mode === 'daily' && <DailyReminder gameName="numbers" />}

              <BadgeEarnedRecap badges={badgeUnlocks} />
              <div className="mt-3">
                <BadgesProgressWidget variant="compact" />
              </div>

              {mode === 'practice' && (
                <button
                  onClick={loadPuzzle}
                  className="w-full bg-button-primary text-button-text py-4 rounded-xl font-bold text-lg hover:scale-105 active:scale-95 transition-all"
                >
                  New Puzzle
                </button>
              )}
            </GameCompletion>
          )}

          {/* Mode Toggle */}
          <div className="flex gap-2 justify-center">
            <button
              onClick={() => setMode('daily')}
              className={`px-6 py-2 rounded-lg font-semibold transition-all ${
                mode === 'daily'
                  ? 'bg-wordle-correct text-white'
                  : 'bg-surface text-text-muted border border-card-border'
              }`}
            >
              Daily
            </button>
            <button
              onClick={() => setMode('practice')}
              className={`px-6 py-2 rounded-lg font-semibold transition-all ${
                mode === 'practice'
                  ? 'bg-wordle-correct text-white'
                  : 'bg-surface text-text-muted border border-card-border'
              }`}
            >
              Practice
            </button>
          </div>
        </div>
      </div>
      </div>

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
      
      {/* Learning Log Modal removed - Numbers is not a word-based game */}

      {showStats && stats && (
        <StatisticsModal
          isOpen={showStats}
          onClose={() => setShowStats(false)}
          gameName="numbers"
          stats={stats}
        />
      )}

      <BadgesDrawer
        isOpen={showBadgesDrawer}
        onClose={() => setShowBadgesDrawer(false)}
      />

      <BadgeDetailsSheet
        badge={selectedBadge}
        isOpen={!!selectedBadge}
        onClose={() => setSelectedBadge(null)}
      />

      {toast && (
        <Toast
          key={toast.id}
          message={toast.message}
          type={toast.type}
          onExited={handleToastExit}
        />
      )}
    </div>
  );
}
