import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { loadTicketDetail } from "@/lib/tickets-data";
import { TicketEditor } from "@/components/tickets/ticket-editor";

export const metadata: Metadata = {
  title: "编辑票根 · Bovue",
};

export default async function TicketEditPage({
  searchParams,
}: {
  searchParams: { city?: string };
}) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    redirect("/login");
  }

  const cityName =
    typeof searchParams.city === "string" ? searchParams.city.trim() : "";
  if (!cityName) {
    redirect("/footprints?view=tickets");
  }

  const detail = await loadTicketDetail(session.user.id, cityName);
  if (!detail) {
    redirect("/footprints?view=tickets");
  }

  return (
    <TicketEditor
      ticket={detail.ticket}
      real={detail.real}
      photoKeys={detail.photoKeys}
    />
  );
}
