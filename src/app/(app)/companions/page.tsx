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
  type ConversationItem,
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
    directRecords,
    groupMessageRecords,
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
    // 会话列表用：最近 300 条私聊（两个方向），按时间倒序，前端按好友归并
    prisma.directMessage.findMany({
      where: { OR: [{ senderId: userId }, { receiverId: userId }] },
      orderBy: { createdAt: "desc" },
      take: 300,
      select: {
        senderId: true,
        receiverId: true,
        content: true,
        isRead: true,
        createdAt: true,
      },
    }),
    // 群会话的最后一条消息，取最近 200 条覆盖我所在的全部群
    prisma.groupMessage.findMany({
      where: { group: { members: { some: { userId } } } },
      orderBy: { createdAt: "desc" },
      take: 200,
      include: { sender: { select: PROFILE_SELECT } },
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

  // ── 会话列表：好友私聊 + 我加入的行程群，按最后活跃时间倒序 ──
  // directRecords 已按 createdAt desc 取回，所以每个好友第一次出现的记录就是最新一条
  const directByFriend = new Map<
    string,
    { preview: string; createdAt: Date; unread: number }
  >();
  for (const row of directRecords) {
    const friendId = row.senderId === userId ? row.receiverId : row.senderId;
    const unread = row.senderId !== userId && !row.isRead ? 1 : 0;
    const bucket = directByFriend.get(friendId);
    if (!bucket) {
      directByFriend.set(friendId, {
        preview: row.senderId === userId ? `我：${row.content}` : row.content,
        createdAt: row.createdAt,
        unread,
      });
      continue;
    }
    bucket.unread += unread;
  }

  const lastGroupMessage = new Map<
    string,
    (typeof groupMessageRecords)[number]
  >();
  for (const row of groupMessageRecords) {
    if (!lastGroupMessage.has(row.groupId)) {
      lastGroupMessage.set(row.groupId, row);
    }
  }

  const friendConversations: ConversationItem[] = friends.map((friend) => {
    const last = directByFriend.get(friend.id);
    return {
      key: `friend:${friend.id}`,
      kind: "friend",
      id: friend.id,
      name: friend.name,
      avatarStyle: friend.avatarStyle,
      memberCount: 2,
      preview: last?.preview ?? null,
      previewFrom: null,
      createdAt: last?.createdAt.toISOString() ?? null,
      unread: last?.unread ?? 0,
    };
  });

  const groupConversations: ConversationItem[] = groups.map((group) => {
    const last = lastGroupMessage.get(group.id);
    const senderName = last?.sender ? displayNameOf(last.sender) : null;
    const preview = last
      ? last.type === "system"
        ? last.content
        : `${last.senderId === userId ? "我" : (senderName ?? "成员")}：${last.content}`
      : null;
    return {
      key: `group:${group.id}`,
      kind: "group",
      id: group.id,
      name: group.name,
      avatarStyle: group.members[0] ?? "sunset",
      memberCount: group.memberCount,
      preview,
      previewFrom: senderName,
      createdAt: last?.createdAt.toISOString() ?? group.createdAt,
      unread: 0,
    };
  });

  const conversations: ConversationItem[] = [
    ...friendConversations,
    ...groupConversations,
  ].sort((a, b) => {
    if (!a.createdAt && !b.createdAt) return a.name.localeCompare(b.name, "zh");
    if (!a.createdAt) return 1;
    if (!b.createdAt) return -1;
    return b.createdAt.localeCompare(a.createdAt);
  });

  return (
    <CompanionsView
      friendCode={user.friendCode}
      friends={friends}
      incoming={incoming}
      messages={messages}
      groups={groups}
      guides={guides}
      trips={trips}
      conversations={conversations}
    />
  );
}
