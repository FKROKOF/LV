import type { Metadata } from "next";
import Link from "next/link";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { maskAccount } from "@/lib/format";
import { GroupChatClient } from "@/components/companions/group-chat-client";

export const metadata: Metadata = { title: "群聊 · Bovue" };

const PROFILE_SELECT = {
  id: true,
  nickname: true,
  phone: true,
  email: true,
  friendCode: true,
  avatarStyle: true,
};

export default async function GroupChatPage({
  params,
}: {
  params: { id: string };
}) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect("/login");
  const userId = session.user.id;

  const membership = await prisma.groupMember.findUnique({
    where: { groupId_userId: { groupId: params.id, userId } },
    select: { role: true },
  });
  if (!membership) redirect("/companions");

  const [group, messages, myTrips] = await Promise.all([
    prisma.tripGroup.findUnique({
      where: { id: params.id },
      include: {
        trip: { select: { id: true, title: true, destination: true } },
        members: {
          orderBy: [{ role: "desc" }, { joinedAt: "asc" }],
          include: { user: { select: PROFILE_SELECT } },
        },
        _count: { select: { members: true } },
      },
    }),
    prisma.groupMessage.findMany({
      where: { groupId: params.id },
      orderBy: { createdAt: "asc" },
      take: 200,
      include: { sender: { select: PROFILE_SELECT } },
    }),
    prisma.trip.findMany({
      where: { userId },
      select: { id: true, title: true, destination: true },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  if (!group) redirect("/companions");

  const avatars = group.members.slice(0, 4).map((m) => m.user.avatarStyle);
  const members = group.members.map((m) => ({
    id: m.user.id,
    name:
      m.user.nickname?.trim() ||
      maskAccount(m.user.phone ?? m.user.email) ||
      "旅行者",
    avatarStyle: m.user.avatarStyle,
    role: m.role,
  }));

  const serializedMessages = messages.map((m) => ({
    id: m.id,
    type: m.type,
    content: m.content,
    createdAt: m.createdAt.toISOString(),
    senderId: m.senderId,
    sender: m.sender
      ? {
          id: m.sender.id,
          name:
            m.sender.nickname?.trim() ||
            maskAccount(m.sender.phone ?? m.sender.email),
          avatarStyle: m.sender.avatarStyle,
        }
      : null,
    mine: m.senderId === userId,
  }));

  return (
    <div className="mx-auto max-w-3xl">
      {/* 面包屑 */}
      <nav className="mb-4 flex min-w-0 items-center gap-1.5 px-4 py-2 text-xs text-muted-foreground">
        <Link href="/dashboard" className="hover:text-foreground">
          首页
        </Link>
        <ChevronRight className="h-3 w-3 shrink-0" />
        <Link href="/companions" className="hover:text-foreground">
          同行旅伴
        </Link>
        <ChevronRight className="h-3 w-3 shrink-0" />
        <span className="truncate text-foreground">{group.name}</span>
      </nav>

      <GroupChatClient
        groupId={group.id}
        groupName={group.name}
        inviteCode={group.inviteCode}
        memberCount={group._count.members}
        avatars={avatars}
        role={membership.role}
        members={members}
        initialMessages={serializedMessages}
        currentUserId={userId}
        linkedTrip={group.trip}
        myTrips={myTrips}
      />
    </div>
  );
}
