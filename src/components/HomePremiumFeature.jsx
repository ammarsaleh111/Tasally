import Link from 'next/link';
import styles from '@/app/home.module.css';

const standings = [
  { name: 'Farah', initials: 'F', score: '420', avatar: 'bg-accent text-accent-foreground' },
  { name: 'Omar', initials: 'O', score: '360', avatar: 'bg-secondary text-secondary-foreground' },
  { name: 'Nour', initials: 'N', score: '310', avatar: 'bg-muted text-foreground' },
];

export default function HomePremiumFeature() {
  return (
    <section
      id="premium-feature"
      aria-labelledby="home-premium-title"
      className={`${styles.premiumFeature} w-full min-w-0 rounded-[1.75rem] border scroll-mt-20 p-5 text-foreground sm:p-7`}
    >
      <div className="grid items-center gap-6 lg:grid-cols-2 lg:gap-12">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <p className="text-sm font-semibold text-foreground">Tasally Premium</p>
            <p className="text-sm text-[var(--secondary-ink)]"><strong className="text-foreground">33 EGP</strong> / 30 days</p>
          </div>
          <h2 id="home-premium-title" className="mt-4 font-serif text-3xl font-bold tracking-tight sm:text-4xl">
            Start a puzzle rivalry
          </h2>
          <p className="mt-2 max-w-sm text-sm leading-relaxed text-[var(--secondary-ink)]">
            Invite friends to a private group and compete on your own leaderboard.
          </p>

          <p className="mt-4 text-sm leading-relaxed text-[var(--secondary-ink)]">
            Includes <strong className="font-medium text-foreground">Spelling Bee, Strands and Mini Crossword.</strong>
          </p>
          <Link
            href="/premium?from=home"
            className={`${styles.premiumAction} mt-5 inline-flex w-full max-w-xs min-h-11 items-center justify-between gap-3 rounded-xl px-4 py-2.5 font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring`}
          >
            Explore Premium <span aria-hidden="true">↗</span>
          </Link>
        </div>
        <figure className="my-0 overflow-hidden rounded-2xl border border-border bg-background">
          <figcaption className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-border px-3.5 py-2.5 text-sm">
            <span className="font-semibold">Puzzle Club</span>
            <span className="text-xs text-[var(--secondary-ink)]">Example leaderboard</span>
          </figcaption>
          <ol className="divide-y divide-border">
            {standings.map(({ name, initials, score, avatar }) => (
              <li key={name} className="flex items-center gap-2.5 px-3.5 py-2 text-sm">
                <span aria-hidden="true" className={`grid size-6 shrink-0 place-items-center rounded-full text-xs font-bold ${avatar}`}>{initials}</span>
                <span>{name}</span>
                <span className="ml-auto font-mono tabular-nums text-foreground">{score} <span className="text-xs text-[var(--secondary-ink)]">pts</span></span>
              </li>
            ))}
          </ol>
        </figure>
      </div>
    </section>
  );
}
