import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { normalizeFriendCode } from "@/lib/friend-code";
import {
  displayNameOf,
  type CompanionRelation,
  type SearchResult,
} from "@/lib/companions";

const PROFILE_SELECT = {
  id: true,
  nickname: true,
  phone: true,
  email: true,
  friendCode: true,
  avatarStyle: true,
};

export async function GET(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "请先登录" }, { status: 401 });
  }
  const userId = session.user.id;

  const raw = (new URL(request.url).searchParams.get("q") ?? "").trim();
  if (!raw) return NextResponse.json({ results: [] });
  if (raw.length > 40) {
    return NextResponse.json({ error: "搜索内容过长" }, { status: 400 });
  }

  const users = await prisma.user.findMany({
    where: {
      id: { not: userId },
      OR: [
        { friendCode: normalizeFriendCode(raw) },
        { nickname: { contains: raw } },
      ],
    },
    take: 8,
    select: PROFILE_SELECT,
  });

  if (users.length === 0) return NextResponse.json({ results: [] });

  const ids = users.map((user) => user.id);
  const relations = await prisma.friendship.findMany({
    where: {
      OR: [
        { userId, friendId: { in: ids } },
        { userId: { in: ids }, friendId: userId },
      ],
    },
    select: { userId: true, friendId: true, status: true },
  });

  const relationMap = new Map<string, CompanionRelation>();
  for (const relation of relations) {
    const otherId =
      relation.userId === userId ? relation.friendId : relation.userId;
    if (relation.status === "accepted") {
      relationMap.set(otherId, "friend");
    } else if (relation.userId === userId) {
      relationMap.set(otherId, "sent");
    } else {
      relationMap.set(otherId, "incoming");
    }
  }

  const results: SearchResult[] = users.map((user) => ({
    id: user.id,
    name: displayNameOf(user),
    friendCode: user.friendCode,
    avatarStyle: user.avatarStyle,
    relation: relationMap.get(user.id) ?? "none",
  }));

  return NextResponse.json({ results });
}
