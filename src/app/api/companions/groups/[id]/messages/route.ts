import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { maskAccount } from "@/lib/format";

const PROFILE_SELECT = {
  id: true,
  nickname: true,
  phone: true,
  email: true,
  avatarStyle: true,
};

function requireGroupMember(groupId: string, userId: string) {
  return prisma.groupMember.findUnique({
    where: { groupId_userId: { groupId, userId } },
    select: { role: true },
  });
}

export async function GET(
  _request: Request,
  { params }: { params: { id: string } },
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "请先登录" }, { status: 401 });
  }
  const userId = session.user.id;

  const membership = await requireGroupMember(params.id, userId);
  if (!membership) {
    return NextResponse.json({ error: "你不在这个群里" }, { status: 403 });
  }

  const messages = await prisma.groupMessage.findMany({
    where: { groupId: params.id },
    orderBy: { createdAt: "asc" },
    take: 200,
    include: {
      sender: { select: PROFILE_SELECT },
    },
  });

  return NextResponse.json(
    messages.map((m) => ({
      id: m.id,
      type: m.type,
      content: m.content,
      createdAt: m.createdAt,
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
    })),
  );
}

export async function POST(
  request: Request,
  { params }: { params: { id: string } },
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "请先登录" }, { status: 401 });
  }
  const userId = session.user.id;

  const membership = await requireGroupMember(params.id, userId);
  if (!membership) {
    return NextResponse.json({ error: "你不在这个群里" }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const content =
    typeof body?.content === "string" ? body.content.trim() : "";
  const type =
    typeof body?.type === "string" &&
    ["text", "image", "trip_share", "system"].includes(body.type)
      ? body.type
      : "text";

  if (!content) {
    return NextResponse.json({ error: "消息不能为空" }, { status: 400 });
  }
  if (content.length > 1000) {
    return NextResponse.json(
      { error: "消息不能超过 1000 字" },
      { status: 400 },
    );
  }
  if (type === "system") {
    return NextResponse.json(
      { error: "禁止直接发送系统消息" },
      { status: 400 },
    );
  }

  const created = await prisma.groupMessage.create({
    data: {
      groupId: params.id,
      senderId: userId,
      type,
      content,
    },
    include: {
      sender: {
        select: PROFILE_SELECT,
      },
    },
  });

  if (!created.sender) {
    return NextResponse.json({ error: "用户不存在" }, { status: 400 });
  }

  return NextResponse.json({
    id: created.id,
    type: created.type,
    content: created.content,
    createdAt: created.createdAt,
    sender: {
      id: created.sender.id,
      name:
        created.sender.nickname?.trim() ||
        maskAccount(created.sender.phone ?? created.sender.email),
      avatarStyle: created.sender.avatarStyle,
    },
    mine: true,
  });
}
