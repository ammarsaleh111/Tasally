import { redirect } from "next/navigation";
import { premiumStatus } from "@/lib/premium";
import { loader } from "@/data/all-data/games/spelling";
import SpellingGame from "./SpellingGame";

export default async function Page() {
  if (await premiumStatus() !== "active") redirect("/premium?from=spelling");
  const { data, servedDate } = loader.getDailyGameDataWithMeta();
  return <SpellingGame puzzle={{ ...data, date: servedDate }} />;
}
