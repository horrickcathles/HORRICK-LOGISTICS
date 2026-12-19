import type { Metadata } from "next";
import { MarketsView } from "@/components/intel/markets-view";
import { getRates } from "@/lib/intel/rates";
import { getSession } from "@/lib/session";

export const metadata: Metadata = { title: "Markets" };

export default async function MarketsPage() {
  const [{ company }, rates] = await Promise.all([getSession(), getRates()]);
  return <MarketsView rates={rates} currency={company.currency} />;
}
