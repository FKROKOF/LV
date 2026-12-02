import type { Metadata } from "next";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { CompanionsView } from "@/components/companions/companions-view";
import {
  displayNameOf,
  messageText,
  parseMessageContent,
  type CompanionGuide,
  type CompanionGroup,
  type CompanionMessage,
  type CompanionProfile,
  type CompanionTripOption,
  type IncomingRequest,
} from "@/lib/companions";

export const metadata: Metadata = {
  title: "同行旅伴 · Bovue",
};

const PROFILE_SELECT = {
  id: true,
  nickname: true,
  phone: true,
  email: true,
  friendCode: true,
  avatarStyle: true,
};

type ProfileRow = {
  id: string;
  nickname: string | null;
  phone: string | null;
  email: string | null;
  friendCode: string;
  avatarStyle: string;
};

function toProfile(user: ProfileRow): CompanionProfile {
  return {
    id: user.id,
    name: displayNameOf(user),
    friendCode: user.friendCode,
    avatarStyle: user.avatarStyle,
  };
}

export default async function CompanionsPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect("/login");
  const userId = session.user.id;

  const [
    user,
    friendships,
    incomingRecords,
    messageRecords,
    membershipRecords,
    guideRecords,
    tripRecords,
  ] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { friendCode: true },
    }),
    prisma.friendship.findMany({
      where: {
        status: "accepted",
        OR: [{ userId }, { friendId: userId }],
      },
      orderBy: { createdAt: "desc" },
      include: {
        user: { select: PROFILE_SELECT },
        friend: { select: PROFILE_SELECT },
      },
    }),
    prisma.friendship.findMany({
      where: { friendId: userId, status: "pending" },
      orderBy: { createdAt: "desc" },
      include: { user: { select: PROFILE_SELECT } },
    }),
    prisma.message.findMany({
      where: { receiverId: userId },
      orderBy: { createdAt: "desc" },
      take: 30,
      include: { sender: { select: PROFILE_SELECT } },
    }),
    prisma.groupMember.findMany({
      where: { userId },
      orderBy: { joinedAt: "desc" },
      include: {
        group: {
          include: {
            trip: { select: { id: true, title: true } },
            members: {
              orderBy: { joinedAt: "asc" },
              take: 4,
              include: { user: { select: { avatarStyle: true } } },
            },
            _count: { select: { members: true } },
          },
        },
      },
    }),
    prisma.message.findMany({
      where: { receiverId: userId, type: "share_guide" },
      orderBy: { createdAt: "desc" },
      take: 10,
      include: { sender: { select: PROFILE_SELECT } },
    }),
    prisma.trip.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 12,
      select: { id: true, title: true },
    }),
  ]);
  if (!user) redirect("/login");

  const friends: CompanionProfile[] = friendships.map((row) =>
    toProfile(row.userId === userId ? row.friend : row.user),
  );

  const incoming: IncomingRequest[] = incomingRecords.map((row) => ({
    friendshipId: row.id,
    createdAt: row.createdAt.toISOString(),
    profile: toProfile(row.user),
  }));

  const messages: CompanionMessage[] = messageRecords.map((row) => ({
    id: row.id,
    type: row.type,
    isRead: row.isRead,
    createdAt: row.createdAt.toISOString(),
    sender: toProfile(row.sender),
    content: parseMessageContent(row.content),
  }));

  const groups: CompanionGroup[] = membershipRecords.map((row) => ({
    id: row.group.id,
    name: row.group.name,
    inviteCode: row.group.inviteCode,
    role: row.role,
    tripId: row.group.trip?.id ?? null,
    tripTitle: row.group.trip?.title ?? null,
    memberCount: row.group._count.members,
    members: row.group.members.map((member) => member.user.avatarStyle),
    createdAt: row.group.createdAt.toISOString(),
  }));

  const guides: CompanionGuide[] = guideRecords.flatMap((row) => {
    const content = parseMessageContent(row.content);
    const tripId = messageText(content, "tripId");
    if (!tripId) return [];
    return [
      {
        messageId: row.id,
        tripId,
        title: messageText(content, "title") ?? "导入的行程",
        destination: messageText(content, "destination") ?? "",
        days: typeof content.days === "number" ? content.days : 0,
        from: displayNameOf(row.sender),
        createdAt: row.createdAt.toISOString(),
      },
    ];
  });

  const trips: CompanionTripOption[] = tripRecords;

  return (
    <CompanionsView
      friendCode={user.friendCode}
      friends={friends}
      incoming={incoming}
      messages={messages}
      groups={groups}
      guides={guides}
      trips={trips}
    />
  );
}
