import { redirect } from "next/navigation";
import { premiumStatus } from "@/lib/premium";
import { noIndexMetadata } from "@/lib/noindex";

export const metadata = {
  title: "Groups",
  ...noIndexMetadata,
};

export default async function GroupsLayout({ children }) {
  if (await premiumStatus() !== "active") redirect("/premium?from=groups");
  return children;
}

