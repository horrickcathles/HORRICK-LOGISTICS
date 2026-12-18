import type { Metadata } from "next";
import { TrackView, type TrackStatus as Status } from "@/components/track-view";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Shipment tracking", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/**
 * The page a customer opens from a tracking link. No login. Shows only the
 * route, status, dates and the driver's latest checkpoint: never prices,
 * other shipments or internal notes. Positions are reported checkpoints, not GPS.
 */
export default async function TrackPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const supabase = await createClient();
  const { data } = await supabase.rpc("public_trip_status", { p_token: token });
  const s = ((data ?? []) as Status[])[0];

  return <TrackView s={s ?? null} />;
}
