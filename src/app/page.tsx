import { redirect } from "next/navigation";
import { getSession, homeFor } from "@/lib/session";

export default async function Home() {
  const { role } = await getSession();
  redirect(homeFor(role));
}
