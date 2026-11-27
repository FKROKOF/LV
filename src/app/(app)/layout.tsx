import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { maskAccount } from "@/lib/format";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { AppTopbar } from "@/components/layout/app-topbar";
import { BottomNav } from "@/components/layout/bottom-nav";
import { ThemeSync } from "@/components/theme/theme-sync";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect("/login");

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { phone: true, email: true, nickname: true, avatarStyle: true, theme: true },
  });

  if (!user) redirect("/login");

  const displayName =
    user.nickname?.trim() || maskAccount(user.phone ?? user.email);

  return (
    <div className="min-h-screen bg-gradient-to-b from-[hsl(var(--sky)/0.14)] via-[hsl(var(--lavender)/0.09)] to-[hsl(var(--mint)/0.05)]">
      <ThemeSync theme={user.theme} />
      <AppSidebar displayName={displayName} avatarStyle={user.avatarStyle} />

      <div className="flex min-h-screen flex-col md:pl-64">
        <AppTopbar displayName={displayName} avatarStyle={user.avatarStyle} />
        <main className="flex-1 pb-[calc(6.5rem+env(safe-area-inset-bottom))] md:pb-0">{children}</main>
      </div>

      <BottomNav />
    </div>
  );
}
