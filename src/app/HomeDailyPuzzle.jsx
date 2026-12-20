'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { calculate, getDailyPuzzle, OPERATORS } from '@/app/games/numbers/numbersLogic';
import { DailyPuzzleUnavailableError } from '@/data/all-data/loader';
import styles from './home.module.css';

const operatorLabels = { '+': 'Add', '-': 'Subtract', '×': 'Multiply', '÷': 'Divide' };

export default function HomeDailyPuzzle() {
  const [puzzle, setPuzzle] = useState(undefined);

  useEffect(() => {
    function load() {
      try {
        const daily = getDailyPuzzle();
        setPuzzle(current => current?.date === daily.date ? current : daily);
      } catch (error) {
        if (!(error instanceof DailyPuzzleUnavailableError)) throw error;
        setPuzzle(null);
      }
    }
    load();
    const timer = window.setInterval(load, 30000);
    window.addEventListener('focus', load);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', load);
    };
  }, []);

  return (
    <section className={styles.puzzle} aria-labelledby="featured-title">
      <div className={styles.puzzleHeader}>
        <div>
          <p className={styles.eyebrow}>Today’s featured puzzle</p>
          <h2 id="featured-title">Numbers</h2>
        </div>
        <Link className={styles.textLink} href="/games/numbers">Full game <span aria-hidden="true">↗</span></Link>
      </div>
      {puzzle ? <NumberBoard key={puzzle.date} puzzle={puzzle} /> :
        <p role="status">{puzzle === null ? 'Today’s board is unavailable.' : 'Loading today’s board…'}</p>}
    </section>
  );
}

function NumberBoard({ puzzle }) {
  const [tiles, setTiles] = useState(puzzle.numbers);
  const [selected, setSelected] = useState([]);
  const [message, setMessage] = useState('');
  const [solved, setSolved] = useState(false);

  function selectTile(index) {
    setMessage('');
    setSelected(current => current.includes(index)
      ? current.filter(item => item !== index)
      : [...current.slice(-1), index]);
  }

  function combine(operator) {
    const [first, second] = selected;
    const result = calculate(tiles[first], tiles[second], operator);
    if (result === null) {
      setMessage('Division requires a nonzero divisor and a whole-number result.');
      return;
    }

    const remaining = tiles.filter((_, index) => index !== first && index !== second);
    setTiles([...remaining, result]);
    setSelected([]);
    setSolved(result === puzzle.target);
    const calculation = `${tiles[first]} ${operator} ${tiles[second]} = ${result}.`;
    setMessage(result === puzzle.target ? `${calculation} You reached the target!`
      : remaining.length === 0 ? `${calculation} Reset to try again.` : calculation);
  }

  function reset() {
    setTiles(puzzle.numbers);
    setSelected([]);
    setMessage('Board reset.');
    setSolved(false);
  }

  return (
    <>
      <div className={styles.target}><span>Target</span><strong>{puzzle.target}</strong></div>
      <p className={styles.instructions} id="featured-instructions">Pick two tiles in order, then choose an operation.</p>
      <div className={styles.numberTiles} role="group" aria-label="Number tiles" aria-describedby="featured-instructions">
        {tiles.map((value, index) => (
          <button key={index} type="button" aria-pressed={selected.includes(index)} disabled={solved || tiles.length < 2}
            onClick={() => selectTile(index)}>{value}</button>
        ))}
      </div>
      <div className={styles.puzzleControls}>
        <div className={styles.operators} role="group" aria-label="Operations">
          {OPERATORS.map(operator => (
            <button key={operator} type="button" aria-label={operatorLabels[operator]}
              disabled={selected.length !== 2 || solved} onClick={() => combine(operator)}>{operator}</button>
          ))}
        </div>
        <button className={styles.secondary} type="button" onClick={reset}>Reset</button>
      </div>
      <p className={styles.puzzleStatus} role="status">{message}</p>
    </>
  );
}
