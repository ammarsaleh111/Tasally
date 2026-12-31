'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';

import SiteHeader from '@/components/SiteHeader';
import HomeFaqSection from '@/components/HomeFaqSection';
import HomePremiumFeature from '@/components/HomePremiumFeature';
import { getAllStats, getDailyCompletion, getUnlockedAchievements } from '@/utils/profileManager';
import { useTutorial } from '@/hooks/useTutorial';
import { GLOBAL_TUTORIAL } from '@/data/tutorials';
import styles from './home.module.css';
import DailyCompletion from "@/components/DailyCompletion";
import HomeDailyPuzzle from './HomeDailyPuzzle';

const games = [
  { key: 'wordle', name: 'Wordle', detail: 'Guess the five-letter word.', mark: ['A', 'B', 'C'], color: 'green' },
  { key: 'connections', name: 'Connections', detail: 'Find four things that belong together.', mark: ['◆', '◆', '◆'], color: 'lilac' },
  { key: 'numbers', name: 'Numbers', detail: 'Use six numbers to reach the target.', mark: ['+', '×', '='], color: 'blue' },
  { key: 'trivia', name: 'Trivia', detail: 'Test your knowledge in ten questions.', mark: ['?', '✓'], color: 'peach' },
  { key: 'waffle', name: 'Waffle', detail: 'Swap letters to solve a grid of words.', mark: ['W', 'A', 'F'], color: 'gold' },
  { key: 'combinations', name: 'Combinations', detail: 'Put letter fragments together to make words.', mark: ['UN', 'IT'], color: 'pink' },
];

const cairoClock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Africa/Cairo',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

function DailyCountdown() {
  const [countdown, setCountdown] = useState(null);

  useEffect(() => {
    function update() {
      const [hour, minute, second] = cairoClock.format(new Date()).split(':').map(Number);
      const remaining = 86400 - (hour * 3600 + minute * 60 + second);
      const parts = [Math.floor(remaining / 3600), Math.floor(remaining / 60) % 60, remaining % 60];
      setCountdown(parts.map(part => String(part).padStart(2, '0')).join(':'));
    }
    update();
    const interval = window.setInterval(update, 1000);
    return () => window.clearInterval(interval);
  }, []);

  return (
    <p className={styles.countdown} aria-label="Time until the daily puzzles reset">
      <span className={styles.liveDot} aria-hidden="true" />
      Next puzzles
      <span className={styles.timer} aria-hidden="true">{countdown ?? '––:––:––'}</span>
    </p>
  );
}

function PlayerProgress() {
  const [progress, setProgress] = useState(null);

  useEffect(() => {
    const frameId = window.requestAnimationFrame(() => {
      const stats = Object.values(getAllStats());
      const played = stats.reduce((sum, game) => sum + (game?.gamesPlayed ?? 0), 0);
      const streak = Math.max(0, ...stats.map(game => game?.longestStreak ?? 0));
      const badges = getUnlockedAchievements().length;
      setProgress({ played, streak, badges });
    });

    return () => window.cancelAnimationFrame(frameId);
  }, []);

  if (!progress || (!progress.played && !progress.badges)) return null;

  return (
    <section className={styles.progress} aria-labelledby="home-progress">
      <h2 id="home-progress">Your progress</h2>
      <dl>
        <div><dt>Puzzles played</dt><dd>{progress.played}</dd></div>
        <div><dt>Longest streak</dt><dd>{progress.streak} days</dd></div>
        <div><dt>Badges earned</dt><dd>{progress.badges}</dd></div>
      </dl>
      <Link href="/profile" className={styles.textLink}>View profile <span aria-hidden="true">→</span></Link>
    </section>
  );
}

export default function Home() {
  const [dailyStats, setDailyStats] = useState(null);
  useEffect(() => {
    const update = () => setDailyStats(getAllStats());
    const frame = requestAnimationFrame(update);
    window.addEventListener('storage', update);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('storage', update);
    };
  }, []);
  const { openManual } = useTutorial(GLOBAL_TUTORIAL.id, { auto: false });

  return (
    <>
      <SiteHeader showInstall />
      <div className={styles.home}>
        <div>
          <section className={styles.hero} aria-labelledby="home-title">
            <div className={styles.heroContent}>
              <p className={styles.eyebrow}>Tasally <span aria-hidden="true">·</span> <span lang="ar">تسالي</span></p>
              <h1 id="home-title">A little play.<br /><em>Every day.</em></h1>
              <p className={styles.intro}>A fresh set of word games, logic puzzles and quizzes every day.</p>
              <div className={styles.actions}>
                <a href="#daily-games" className={styles.primary}>Play free games <span aria-hidden="true">↓</span></a>
                <button onClick={openManual} type="button" className={styles.secondary}>How to play</button>
              </div>
              <DailyCountdown />
              <a href="#premium-feature" className={styles.premiumPreview}>
                <span className={styles.premiumPreviewIcon} aria-hidden="true">✦</span>
                <span><strong>Premium</strong><small>Private groups and three extra games</small></span>
                <span aria-hidden="true">↓</span>
              </a>
            </div>
            <HomeDailyPuzzle />
          </section>

          <section className={styles.section} id="daily-games" aria-labelledby="daily-title">
            <div className={styles.sectionHeading}>
              <div>
                <p className={styles.eyebrow}>Free daily games</p>
                <h2 id="daily-title">Pick your puzzle</h2>
              </div>
              <Link href="/games" className={styles.textLink}>All nine games <span aria-hidden="true">→</span></Link>
            </div>
            <ul className={styles.games}>
              {games.map(({ key, name, detail, mark, color }) => (
                <li key={key}>
                  <Link href={`/games/${key}`} className={styles.game}>
                    <div className={`${styles.gameMark} ${styles[color]}`} aria-hidden="true">
                      {mark.map((symbol, index) => <span key={index}>{symbol}</span>)}
                    </div>
                    <div>
                      <h3>{name}</h3><p>{detail}</p>
                      <DailyCompletion completion={getDailyCompletion(key, dailyStats?.[key])} />
                    </div>
                    <span className={styles.gameArrow} aria-hidden="true">↗</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          <div className={styles.section}>
            <HomePremiumFeature />
          </div>

          <div className={styles.section}>
            <PlayerProgress />
            <HomeFaqSection />
          </div>
        </div>

        <footer className={styles.footer}>
          <Link href="/" className={styles.footerBrand}>Tasally <span lang="ar">تسالي</span></Link>
          <nav aria-label="Footer">
            <Link href="/about-tasally">About</Link>
            <Link href="/how-to-play">How to play</Link>
            <Link href="/premium?from=home">Premium</Link>
            <Link href="/faq">Help</Link>
          </nav>
          <small>© 2026 Ammar</small>
        </footer>
      </div>
    </>
  );
}
