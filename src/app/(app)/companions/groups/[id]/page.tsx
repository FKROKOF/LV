import type { Metadata } from "next";
import Link from "next/link";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { ChevronRight, UsersRound } from "lucide-react";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatRelativeTime, maskAccount } from "@/lib/format";
import { GroupDetailClient } from "@/components/companions/group-detail-client";
import { getAvatarStyle } from "@/lib/avatars";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "行程群 · Bovue",
};

const PROFILE_SELECT = {
  id: true,
  nickname: true,
  phone: true,
  email: true,
  friendCode: true,
  avatarStyle: true,
};

export default async function GroupDetailPage({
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
  if (!membership) {
    redirect("/companions");
  }

  const group = await prisma.tripGroup.findUnique({
    where: { id: params.id },
    include: {
      trip: { select: { id: true, title: true, destination: true } },
      members: {
        orderBy: [{ role: "desc" }, { joinedAt: "asc" }],
        include: { user: { select: PROFILE_SELECT } },
      },
      _count: { select: { members: true } },
    },
  });
  if (!group) redirect("/companions");

  const members = group.members.map((member) => {
    const profile = member.user;
    const name =
      profile.nickname?.trim() || maskAccount(profile.phone ?? profile.email);
    return {
      id: profile.id,
      name: name ?? "旅行者",
      avatarStyle: profile.avatarStyle,
      role: member.role,
      joinedAt: member.joinedAt.toISOString(),
      isMe: profile.id === userId,
    };
  });

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6 lg:px-8">
      {/* 面包屑 */}
      <nav className="mb-4 flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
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

      {/* 头部 */}
      <header className="rounded-3xl border border-border/60 bg-card p-5 shadow-[0_12px_30px_-24px_hsl(222_26%_17%/0.45)]">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-xl font-semibold tracking-tight">
              {group.name}
            </h1>
            <p className="mt-1 text-xs text-muted-foreground">
              {membership.role === "owner" ? "群主" : "成员"} ·{" "}
              {group._count.members} 位成员 · 创建于{" "}
              {formatRelativeTime(group.createdAt)}
            </p>
          </div>
          <GroupDetailClient
            groupId={group.id}
            groupName={group.name}
            role={membership.role}
            inviteCode={group.inviteCode}
          />
        </div>

        {/* 邀请码卡片 */}
        <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-dashed border-primary/30 bg-primary/5 px-4 py-3">
          <div className="min-w-0">
            <p className="text-[11px] text-muted-foreground">
              邀请码 · 发给同行伙伴即可加入
            </p>
            <p className="mt-0.5 truncate font-mono text-sm tracking-[0.16em] text-primary">
              {group.inviteCode}
            </p>
          </div>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <UsersRound className="h-4 w-4" />
          </span>
        </div>

        {/* 关联行程 */}
        {group.trip ? (
          <Link
            href={`/trips/${group.trip.id}`}
            className="mt-3 flex items-center justify-between gap-3 rounded-2xl border border-border/60 bg-card/60 px-4 py-3 transition-colors hover:border-primary/30 hover:bg-primary/5"
          >
            <div className="min-w-0">
              <p className="text-[11px] text-muted-foreground">
                关联行程
              </p>
              <p className="mt-0.5 truncate text-sm font-medium text-foreground">
                {group.trip.title}
              </p>
            </div>
            <span className="shrink-0 text-xs text-primary">进入 →</span>
          </Link>
        ) : (
          <p className="mt-3 text-[11px] text-muted-foreground/80">
            这个行程群还没关联具体行程，群主可以去群设置里关联一下。
          </p>
        )}
      </header>

      {/* 成员列表 */}
      <section className="mt-5 rounded-3xl border border-border/60 bg-card p-5 shadow-[0_12px_30px_-24px_hsl(222_26%_17%/0.45)]">
        <p className="mb-3 text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground/70">
          群成员 · {group._count.members}
        </p>
        <ul className="space-y-1.5">
          {members.map((member) => {
            const avatar = getAvatarStyle(member.avatarStyle);
            return (
              <li
                key={member.id}
                className="flex items-center gap-3 rounded-2xl px-2 py-2"
              >
                <span
                  className={cn(
                    "flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-base",
                    avatar.gradient,
                  )}
                >
                  {avatar.emoji}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-sm font-medium text-foreground">
                      {member.name}
                    </p>
                    {member.isMe ? (
                      <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                        我
                      </span>
                    ) : null}
                    {member.role === "owner" ? (
                      <span className="rounded-full bg-[hsl(var(--coral))]/10 px-1.5 py-0.5 text-[10px] font-medium text-[hsl(var(--coral))]">
                        群主
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-0.5 truncate font-mono text-[11px] text-muted-foreground">
                    {formatRelativeTime(member.joinedAt)} 加入
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {/* 底部占位：群聊消息后续迭代 */}
      <section className="mt-5 rounded-3xl border border-dashed border-border/70 bg-card/50 px-6 py-8 text-center">
        <p className="text-xs leading-relaxed text-muted-foreground">
          群聊消息、群通知和成员 @ 功能即将上线，敬请期待 ✨
        </p>
      </section>
    </div>
  );
}
