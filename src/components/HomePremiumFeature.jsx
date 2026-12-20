import Link from 'next/link';

const standings = [
  { name: 'Farah', initials: 'F', score: '420', avatar: 'bg-amber-200 text-amber-950' },
  { name: 'Omar', initials: 'O', score: '360', avatar: 'bg-orange-200 text-orange-950' },
  { name: 'Nour', initials: 'N', score: '310', avatar: 'bg-stone-200 text-stone-900' },
];

export default function HomePremiumFeature() {
  return (
    <section
      aria-labelledby="home-premium-title"
      className="w-full min-w-0 rounded-[1.75rem] border border-amber-300/30 bg-[#211a17] p-5 text-[#fff5e8] shadow-2xl shadow-black/20 sm:p-7"
    >
      <div className="grid items-center gap-6 lg:grid-cols-2 lg:gap-12">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <p className="text-sm font-semibold text-amber-200">Tasally Premium</p>
            <p className="text-sm text-[#dfcbb8]"><strong className="text-[#fff5e8]">33 EGP</strong> / 30 days</p>
          </div>
          <h2 id="home-premium-title" className="mt-4 font-serif text-3xl font-bold tracking-tight sm:text-4xl">
            Start a puzzle rivalry
          </h2>
          <p className="mt-2 max-w-sm text-sm leading-relaxed text-[#dfcbb8]">
            Invite friends to a private group and compete on your own leaderboard.
          </p>

          <p className="mt-4 text-sm leading-relaxed text-[#dfcbb8]">
            Includes <strong className="font-medium text-[#fff5e8]">Spelling Bee, Strands and Mini Crossword.</strong>
          </p>
          <Link
            href="/premium?from=home"
            className="mt-5 inline-flex w-full max-w-xs min-h-11 items-center justify-between gap-3 rounded-xl bg-amber-200 px-4 py-2.5 font-bold text-amber-950 transition-colors hover:bg-amber-100 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-200"
          >
            Explore Premium <span aria-hidden="true">↗</span>
          </Link>
        </div>
        <figure className="my-0 overflow-hidden rounded-2xl border border-amber-200/15 bg-[#31241e]">
          <figcaption className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-amber-200/15 px-3.5 py-2.5 text-sm">
            <span className="font-semibold">Cairo Puzzle Club</span>
            <span className="text-xs text-[#dfcbb8]">Example leaderboard</span>
          </figcaption>
          <ol className="divide-y divide-amber-200/10">
            {standings.map(({ name, initials, score, avatar }) => (
              <li key={name} className="flex items-center gap-2.5 px-3.5 py-2 text-sm">
                <span aria-hidden="true" className={`grid size-6 shrink-0 place-items-center rounded-full text-xs font-bold ${avatar}`}>{initials}</span>
                <span>{name}</span>
                <span className="ml-auto font-mono tabular-nums text-amber-100">{score} <span className="text-xs text-[#dfcbb8]">pts</span></span>
              </li>
            ))}
          </ol>
        </figure>
      </div>
    </section>
  );
}
