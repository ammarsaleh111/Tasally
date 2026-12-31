'use client';

import useGridNavigation from '@/hooks/useGridNavigation';

import React from 'react';

/**
 * WaffleGrid Component
 * Renders the 5x5 waffle grid with interactive letter tiles
 */
const WaffleGrid = ({
  grid,
  pattern,
  cellStates,
  selectedCell,
  onCellClick,
  disabled = false,
}) => {
  const navigation = useGridNavigation(disabled ? [] : pattern.flatMap((row, r) => row.flatMap((active, c) => active ? [r * 5 + c] : [])), 5);
  const getCellClass = (state, isSelected) => {
    let baseClasses = 'w-12 h-12 sm:w-14 sm:h-14 flex items-center justify-center text-xl sm:text-2xl font-bold rounded-lg transition-all duration-200 select-none';
    
    // State-based colors
    let stateClasses = '';
    switch (state) {
      case 'correct':
        stateClasses = 'bg-button-primary text-button-text';
        break;
      case 'present':
        stateClasses = 'bg-wordle-present text-slate-950';
        break;
      case 'absent':
        stateClasses = 'bg-wordle-absent text-slate-950';
        break;
      default:
        stateClasses = 'bg-surface-secondary text-foreground';
    }
    
    // Selected state
    if (isSelected) {
      stateClasses += ' ring-4 ring-wordle-correct ring-offset-2 scale-110 z-10';
    }
    
    // Interactive states
    if (!disabled) {
      baseClasses += ' cursor-pointer hover:scale-105 active:scale-95';
    } else if (disabled) {
      baseClasses += ' cursor-not-allowed';
    }
    
    return `${baseClasses} ${stateClasses}`;
  };

  const handleClick = (row, col) => {
    if (disabled || !pattern[row][col]) return;
    onCellClick(row, col);
  };

  return (
    <div className="inline-block p-4 bg-card rounded-2xl shadow-lg">
      <div role="group" aria-label="Waffle tiles" onKeyDown={navigation.onKeyDown} className="grid gap-1" style={{ gridTemplateColumns: 'repeat(5, minmax(0, 1fr))' }}>
        {grid.map((row, rowIdx) =>
          row.map((letter, colIdx) => {
            const isSelected = selectedCell?.row === rowIdx && selectedCell?.col === colIdx;
            const state = cellStates[rowIdx][colIdx];
            
            if (!pattern[rowIdx][colIdx]) return <span key={`${rowIdx}-${colIdx}`} aria-hidden="true" />;
            return (
              <button
                type="button"
                disabled={disabled}
                aria-pressed={isSelected}
                {...navigation.tileProps(rowIdx * 5 + colIdx)}
                key={`${rowIdx}-${colIdx}`}
                className={getCellClass(state, isSelected)}
                onClick={() => handleClick(rowIdx, colIdx)}
                aria-label={
                  pattern[rowIdx][colIdx]
                    ? `Letter ${letter} at row ${rowIdx + 1}, column ${colIdx + 1}. ${
                        state === 'correct'
                          ? 'Correct position'
                          : state === 'present'
                          ? 'Wrong position'
                          : 'Not in word'
                      }${isSelected ? '. Selected.' : ''}`
                    : ''
                }
              >
                {letter}
              </button>
            );
          })
        )}
      </div>
    </div>
  );
};

export default WaffleGrid;
