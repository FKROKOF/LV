"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Link2, Trash2, UsersRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Tabs,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { getAvatarStyle } from "@/lib/avatars";
import { AvatarFace } from "@/components/ui/avatar-face";
import { cn } from "@/lib/utils";
import { ChatPanel } from "./group-chat/chat-panel";
import { GuidePanel } from "./group-chat/guide-panel";
import { ExpensePanel } from "./group-chat/expense-panel";

const HEADER_ICON =
  "flex h-9 w-9 items-center justify-center rounded-full border border-border/60 bg-card text-muted-foreground shadow-[0_10px_24px_-20px_hsl(222_26%_17%/0.5)] transition-colors hover:bg-accent/60 hover:text-foreground";

type TripRef = { id: string; title: string; destination: string };
type MemberRef = { id: string; name: string; avatarStyle: string; role: string };
type ChatMsg = {
  id: string;
  type: string;
  content: string;
  createdAt: string;
  senderId: string | null;
  sender: { id: string; name: string; avatarStyle: string } | null;
  mine: boolean;
};

export function GroupChatClient({
  groupId,
  groupName,
  inviteCode,
  memberCount,
  avatars,
  role,
  members,
  initialMessages,
  currentUserId,
  linkedTrip,
  myTrips,
}: {
  groupId: string;
  groupName: string;
  inviteCode: string;
  memberCount: number;
  avatars: string[];
  role: string;
  members: MemberRef[];
  initialMessages: ChatMsg[];
  currentUserId: string;
  linkedTrip: TripRef | null;
  myTrips: TripRef[];
}) {
  const router = useRouter();
  const [tab, setTab] = useState<"chat" | "guide" | "expense">("chat");
  const [disbandOpen, setDisbandOpen] = useState(false);
  const [membersOpen, setMembersOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [leaving, setLeaving] = useState(false);

  async function copyInviteCode() {
    try {
      await navigator.clipboard.writeText(inviteCode);
      toast.success("邀请码已复制");
    } catch {
      toast.error("复制失败");
    }
  }

  async function handleLeave() {
    setLeaving(true);
    try {
      const response = await fetch(
        `/api/companions/groups/${groupId}/leave`,
        { method: "POST" },
      );
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "退出失败");
      toast.success(`已退出「${data?.name ?? groupName}」`);
      router.push("/companions");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "退出失败");
    } finally {
      setLeaving(false);
    }
  }

  async function handleDisband() {
    setBusy(true);
    try {
      const response = await fetch(
        `/api/companions/groups/${groupId}/disband`,
        { method: "DELETE" },
      );
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "解散失败");
      toast.success(`已解散「${data?.name ?? groupName}」`);
      router.push("/companions");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "解散失败");
    } finally {
      setBusy(false);
      setDisbandOpen(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-[calc(100vh-6rem)] max-w-3xl flex-col">
      {/* Header */}
      <header className="sticky top-16 z-20 border-b border-white/50 bg-card/80 backdrop-blur-xl">
        <div className="flex items-center gap-3 px-4 py-3">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-9 w-9 shrink-0 rounded-full"
            aria-label="返回"
            onClick={() => router.push("/companions")}
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>

          <div className="min-w-0 flex-1">
            <h1 className="truncate text-base font-semibold tracking-tight">
              {groupName}
            </h1>
            <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
              {memberCount} 人 · 邀请码{" "}
              <span className="font-mono tracking-[0.12em]">{inviteCode}</span>
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              className={HEADER_ICON}
              aria-label="群成员"
              onClick={() => setMembersOpen(true)}
            >
              {avatars.length === 0 ? (
                <UsersRound className="h-4 w-4" />
              ) : (
                <div className="relative h-7 w-7">
                  {avatars.slice(0, 2).map((style, index) => {
                    const avatar = getAvatarStyle(style);
                    return (
                      <span
                        key={index}
                        className={cn(
                          "absolute flex h-7 w-7 items-center justify-center rounded-full border-2 border-card text-xs",
                          avatar.gradient,
                          index === 0 ? "left-0 z-10" : "left-4 top-0",
                        )}
                      >
                        <AvatarFace avatar={avatar} />
                      </span>
                    );
                  })}
                  {memberCount > avatars.length ? (
                    <span className="absolute -right-1 bottom-0 flex h-4 min-w-4 items-center justify-center rounded-full border-2 border-card bg-muted px-1 text-[9px] text-muted-foreground">
                      +{memberCount - avatars.length}
                    </span>
                  ) : null}
                </div>
              )}
            </button>
            <button
              type="button"
              className={HEADER_ICON}
              aria-label="复制群邀请码"
              onClick={copyInviteCode}
            >
              <Link2 className="h-4 w-4" />
            </button>
            {role === "owner" ? (
              <button
                type="button"
                className={cn(
                  HEADER_ICON,
                  "border-[hsl(var(--coral))]/30 bg-[hsl(var(--coral))]/10 text-[hsl(var(--coral))] hover:bg-[hsl(var(--coral))]/20",
                )}
                aria-label="解散群"
                onClick={() => setDisbandOpen(true)}
              >
                <Trash2 className="h-4 w-4" />
              </button>
            ) : null}
          </div>
        </div>

        {/* Tabs */}
        <div className="px-4">
          <Tabs
            value={tab}
            onValueChange={(value) =>
              setTab(value as "chat" | "guide" | "expense")
            }
          >
            <TabsList className="mb-0 grid h-10 w-full grid-cols-3 gap-1 rounded-t-2xl rounded-b-none border-b-0 bg-transparent p-0">
              <TabsTrigger
                value="chat"
                className="h-full rounded-t-2xl rounded-b-none border-b-2 border-transparent px-2 text-[12px] data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-primary"
              >
                💬 群聊
              </TabsTrigger>
              <TabsTrigger
                value="guide"
                className="h-full rounded-t-2xl rounded-b-none border-b-2 border-transparent px-2 text-[12px] data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-primary"
              >
                ✈ 共享攻略
              </TabsTrigger>
              <TabsTrigger
                value="expense"
                className="h-full rounded-t-2xl rounded-b-none border-b-2 border-transparent px-2 text-[12px] data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-primary"
              >
                💰 AA 记账
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
      </header>

      {/* Content area */}
      <main className="flex min-h-0 flex-1 flex-col bg-card/40">
        {tab === "chat" ? (
          <ChatPanel groupId={groupId} initialMessages={initialMessages} />
        ) : null}
        {tab === "guide" ? (
          <GuidePanel
            groupId={groupId}
            linkedTrip={linkedTrip}
            myTrips={myTrips}
          />
        ) : null}
        {tab === "expense" ? (
          <ExpensePanel
            groupId={groupId}
            members={members}
            currentUserId={currentUserId}
          />
        ) : null}
      </main>

      {/* 成员列表 */}
      <Dialog open={membersOpen} onOpenChange={setMembersOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>群成员</DialogTitle>
            <DialogDescription>
              共 {members.length} 人 · 邀请码{" "}
              <span className="font-mono tracking-[0.12em]">{inviteCode}</span>
            </DialogDescription>
          </DialogHeader>

          <ul className="-mx-2 max-h-[52vh] space-y-1 overflow-y-auto px-2">
            {members.map((member) => {
              const avatar = getAvatarStyle(member.avatarStyle);
              const isMe = member.id === currentUserId;
              const isOwner = member.role === "owner";
              return (
                <li
                  key={member.id}
                  className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-accent/50"
                >
                  <span
                    className={cn(
                      "flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full text-sm",
                      avatar.gradient,
                    )}
                  >
                    <AvatarFace avatar={avatar} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-medium">
                        {member.name}
                      </span>
                      {isMe ? (
                        <span className="shrink-0 rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] text-primary">
                          我
                        </span>
                      ) : null}
                    </span>
                  </span>
                  {isOwner ? (
                    <span className="shrink-0 rounded-full bg-[hsl(var(--coral))]/10 px-2 py-0.5 text-[10px] text-[hsl(var(--coral))]">
                      群主
                    </span>
                  ) : null}
                </li>
              );
            })}
          </ul>

          <DialogFooter>
            {role === "owner" ? (
              <p className="w-full text-center text-xs text-muted-foreground">
                你是群主，如需离开请先解散群
              </p>
            ) : (
              <Button
                type="button"
                variant="outline"
                className="w-full"
                onClick={handleLeave}
                disabled={leaving}
              >
                {leaving ? "处理中" : "退出群聊"}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 解散确认 */}
      <Dialog
        open={disbandOpen}
        onOpenChange={(open) => !busy && setDisbandOpen(open)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>解散行程群</DialogTitle>
            <DialogDescription>
              解散后「{groupName}」里所有成员都会被移除，关联的行程不会删除。该操作无法撤销，确定继续吗？
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setDisbandOpen(false)}
              disabled={busy}
            >
              取消
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleDisband}
              disabled={busy}
            >
              {busy ? "处理中" : "确认解散"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
