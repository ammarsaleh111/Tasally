import { redirect } from "next/navigation";
import { premiumStatus } from "@/lib/premium";
import { loader } from "@/data/all-data/games/strands";
import { getCairoDateKey } from "@/data/all-data/utils/date";
import { STRANDS_2026_01 } from "./puzzles/strands-2026-01";
import { STRANDS_PUZZLES_FEB_2026 } from "./puzzles/strands-2026-02";
import { puzzlesHealthCheck } from "./strandsLogic";
import StrandsGame from "./StrandsGame";

let catalog;
function puzzles() {
  if (!catalog) {
    const byDate = new Map([...STRANDS_2026_01, ...STRANDS_PUZZLES_FEB_2026].map(p => [p.date, p]));
    for (const [date, data] of Object.entries(loader.getAllGameData())) byDate.set(date, { ...data, date });
    catalog = puzzlesHealthCheck([...byDate.values()]).valid.sort((a,b)=>a.date.localeCompare(b.date));
  }
  return catalog;
}

export default async function Page({ searchParams }) {
  if (await premiumStatus() !== "active") redirect("/premium?from=strands");
  const today = getCairoDateKey();
  const released = puzzles().filter(p => p.date <= today);
  const requested = (await searchParams).date ?? today;
  const found = released.findIndex(p => p.date === requested);
  const index = found < 0 ? released.length - 1 : found;
  if (index < 0) return <p>No Strands puzzle available today.</p>;
  return <StrandsGame key={released[index].date} puzzle={released[index]} nextDate={released[(index+1)%released.length].date} />;
}
