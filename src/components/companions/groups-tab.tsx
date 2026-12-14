"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Copy,
  KeyRound,
  MapPin,
  Plus,
  UsersRound,
} from "lucide-react";
import { toast } from "sonner";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import type {
  CompanionGroup,
  CompanionProfile,
  CompanionTripOption,
} from "@/lib/companions";
import { CompanionsEmptyState } from "./empty-state";

export function GroupsTab({
  groups,
  trips,
  friends,
  creating,
  joining,
  onCreate,
  onJoin,
}: {
  groups: CompanionGroup[];
  trips: CompanionTripOption[];
  friends: CompanionProfile[];
  creating: boolean;
  joining: boolean;
  onCreate: (
    name: string,
    tripId?: string,
    memberIds?: string[],
  ) => Promise<boolean>;
  onJoin: (inviteCode: string) => Promise<boolean>;
}) {
  const router = useRouter();
  const [createOpen, setCreateOpen] = useState(false);
  const [joinOpen, setJoinOpen] = useState(false);
  const [faceOpen, setFaceOpen] = useState(false);
  const [groupName, setGroupName] = useState("");
  const [tripId, setTripId] = useState("");
  const [selectedFriends, setSelectedFriends] = useState<string[]>([]);
  const [inviteCode, setInviteCode] = useState("");
  const [faceCode, setFaceCode] = useState("");
  const [faceName, setFaceName] = useState("");
  const [faceSubmitting, setFaceSubmitting] = useState(false);

  function toggleFriend(id: string) {
    setSelectedFriends((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  async function handleCreate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = groupName.trim();
    if (!name) {
      toast.info("先给行程群起个名字");
      return;
    }
    const ok = await onCreate(
      name,
      tripId || undefined,
      selectedFriends.length > 0 ? selectedFriends : undefined,
    );
    if (ok) {
      setCreateOpen(false);
      setGroupName("");
      setTripId("");
      setSelectedFriends([]);
    }
  }

  async function handleJoin(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const code = inviteCode.trim();
    if (!code) {
      toast.info("先输入群邀请码");
      return;
    }
    const ok = await onJoin(code);
    if (ok) {
      setJoinOpen(false);
      setInviteCode("");
    }
  }

  async function handleFaceJoin(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!/^\d{4}$/.test(faceCode)) {
      toast.info("请输入 4 位数字口令");
      return;
    }
    setFaceSubmitting(true);
    try {
      const response = await fetch(
        "/api/companions/groups/join-by-passcode",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            passcode: faceCode,
            groupName: faceName.trim() || undefined,
          }),
        },
      );
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(data?.error ?? "面对面建群失败");
      }
      const groupId = data?.groupId;
      if (!groupId) throw new Error("返回数据异常");

      setFaceOpen(false);
      setFaceCode("");
      setFaceName("");
      router.push(`/companions/groups/${groupId}`);
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "面对面建群失败");
    } finally {
      setFaceSubmitting(false);
    }
  }

  async function copyCode(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      toast.success("邀请码已复制");
    } catch {
      toast.error("复制失败，请手动长按复制");
    }
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <Button
          type="button"
          className="h-10 rounded-xl"
          onClick={() => setCreateOpen(true)}
        >
          <Plus className="h-4 w-4" />
          新建行程群
        </Button>
        <Button
          type="button"
          variant="secondary"
          className="h-10 rounded-xl"
          onClick={() => setFaceOpen(true)}
        >
          <MapPin className="h-4 w-4" />
          面对面建群
        </Button>
        <Button
          type="button"
          variant="outline"
          className="h-10 rounded-xl"
          onClick={() => setJoinOpen(true)}
        >
          <KeyRound className="h-4 w-4" />
          邀请码入群
        </Button>
      </div>

      {groups.length === 0 ? (
        <CompanionsEmptyState
          icon={UsersRound}
          title="还没有行程群"
          description="新建一个行程群，把同行的伙伴都拉进来一起改行程。"
        />
      ) : (
        <div className="space-y-2">
          {groups.map((group) => (
            <div
              key={group.id}
              className="rounded-2xl border border-border/60 bg-card p-4 shadow-[0_12px_30px_-24px_hsl(222_26%_17%/0.45)]"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-sm font-medium text-foreground">
                      {group.name}
                    </p>
                    {group.role === "owner" ? (
                      <span className="shrink-0 rounded-full bg-[hsl(var(--coral))]/10 px-1.5 py-0.5 text-[10px] font-medium text-[hsl(var(--coral))]">
                        群主
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1 truncate text-xs text-muted-foreground">
                    {group.tripTitle ?? "未关联行程"} · {group.memberCount} 位成员
                  </p>
                </div>
                <Button
                  type="button"
                  asChild
                  size="sm"
                  variant="ghost"
                  className="shrink-0 rounded-full text-xs text-primary hover:bg-primary/10"
                >
                  <Link href={`/companions/groups/${group.id}`}>群详情</Link>
                </Button>
              </div>

              <div className="mt-3 flex items-center justify-between gap-2">
                <div className="flex -space-x-2">
                  {group.members.length === 0 ? (
                    <span className="text-[11px] text-muted-foreground">
                      暂无成员
                    </span>
                  ) : (
                    group.members.map((style, index) => {
                      const avatar = getAvatarStyle(style);
                      return (
                        <span
                          key={`${group.id}-${index}`}
                          className={cn(
                            "flex h-7 w-7 items-center justify-center rounded-full border-2 border-card text-xs",
                            avatar.gradient,
                          )}
                        >
                          <AvatarFace avatar={avatar} />
                        </span>
                      );
                    })
                  )}
                </div>
                <button
                  type="button"
                  className="flex items-center gap-1 font-mono text-[11px] tracking-[0.12em] text-muted-foreground transition-colors hover:text-foreground"
                  onClick={() => copyCode(group.inviteCode)}
                  aria-label="复制邀请码"
                >
                  {group.inviteCode}
                  <Copy className="h-3 w-3" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 新建行程群 */}
      <Dialog
        open={createOpen}
        onOpenChange={(open) => {
          setCreateOpen(open);
          if (!open) {
            setGroupName("");
            setTripId("");
            setSelectedFriends([]);
          }
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>新建行程群</DialogTitle>
            <DialogDescription>
              勾选好友直接拉进群，没勾的人也能用邀请码自己加入。
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-3">
            <Input
              value={groupName}
              onChange={(event) => setGroupName(event.target.value)}
              placeholder="行程群名称，如「重庆 3 日小分队」"
              maxLength={24}
              aria-label="行程群名称"
              className="h-10 rounded-xl border-border/70 bg-card text-sm shadow-none"
            />
            <select
              value={tripId}
              onChange={(event) => setTripId(event.target.value)}
              aria-label="关联行程"
              className="h-10 w-full rounded-xl border border-border/70 bg-card px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
            >
              <option value="">不关联行程</option>
              {trips.map((trip) => (
                <option key={trip.id} value={trip.id}>
                  {trip.title}
                </option>
              ))}
            </select>

            {/* 拉好友进群 */}
            <div>
              <div className="flex items-center justify-between px-0.5">
                <p className="text-xs text-muted-foreground">拉好友进群</p>
                <span className="text-[11px] text-muted-foreground/80">
                  {selectedFriends.length > 0
                    ? `已选 ${selectedFriends.length} 人`
                    : "可选"}
                </span>
              </div>
              {friends.length === 0 ? (
                <p className="mt-1.5 rounded-xl border border-dashed border-border/70 bg-muted/30 px-3 py-3 text-center text-[11px] leading-relaxed text-muted-foreground">
                  还没有旅伴，先去「旅伴」加好友，之后建群就能直接拉了
                </p>
              ) : (
                <div className="mt-1.5 max-h-44 space-y-1 overflow-y-auto rounded-xl border border-border/70 bg-muted/20 p-1.5">
                  {friends.map((friend) => {
                    const avatar = getAvatarStyle(friend.avatarStyle);
                    const checked = selectedFriends.includes(friend.id);
                    return (
                      <button
                        key={friend.id}
                        type="button"
                        onClick={() => toggleFriend(friend.id)}
                        aria-pressed={checked}
                        className={cn(
                          "flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors",
                          checked ? "bg-primary/10" : "hover:bg-accent/50",
                        )}
                      >
                        <span
                          className={cn(
                            "flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-sm",
                            avatar.gradient,
                          )}
                        >
                          <AvatarFace avatar={avatar} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13px] font-medium text-foreground">
                            {friend.name}
                          </span>
                          <span className="block truncate font-mono text-[10px] text-muted-foreground">
                            {friend.friendCode}
                          </span>
                        </span>
                        <span
                          className={cn(
                            "flex h-5 w-5 shrink-0 items-center justify-center rounded-full border",
                            checked
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border/80",
                          )}
                        >
                          {checked ? <Check className="h-3 w-3" /> : null}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <DialogFooter className="gap-2 pt-1">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setCreateOpen(false)}
              >
                取消
              </Button>
              <Button type="submit" disabled={creating}>
                {creating
                  ? "创建中"
                  : selectedFriends.length > 0
                    ? `创建并拉入 ${selectedFriends.length} 人`
                    : "创建"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 面对面建群：4 位数字口令 */}
      <Dialog
        open={faceOpen}
        onOpenChange={(open) => {
          setFaceOpen(open);
          if (!open) {
            setFaceCode("");
            setFaceName("");
          }
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>面对面建群</DialogTitle>
            <DialogDescription>
              30 分钟内与身边同伴输入相同 4 位数字，即可快速成群并互加好友。
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleFaceJoin} className="space-y-4">
            <input
              type="text"
              inputMode="numeric"
              pattern="\d*"
              maxLength={4}
              autoFocus
              value={faceCode}
              onChange={(event) => {
                const digits = event.target.value.replace(/\D/g, "").slice(0, 4);
                setFaceCode(digits);
              }}
              placeholder="• • • •"
              aria-label="4 位面对面建群口令"
              className="w-full border-0 bg-transparent text-center text-5xl font-semibold tracking-[0.45em] text-foreground outline-none placeholder:text-4xl placeholder:tracking-[0.45em] placeholder:text-muted-foreground/40"
            />
            <Input
              value={faceName}
              onChange={(event) => setFaceName(event.target.value)}
              placeholder="群名称（选填），例如：周末出游小队"
              maxLength={24}
              aria-label="群名称"
              className="h-10 rounded-xl border-border/70 bg-card text-sm shadow-none"
            />
            <DialogFooter className="gap-2 pt-1">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setFaceOpen(false)}
              >
                取消
              </Button>
              <Button
                type="submit"
                disabled={faceSubmitting || faceCode.length !== 4}
              >
                {faceSubmitting ? "进入中" : "进入面对面群"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 邀请码入群 */}
      <Dialog
        open={joinOpen}
        onOpenChange={(open) => {
          setJoinOpen(open);
          if (!open) setInviteCode("");
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>邀请码入群</DialogTitle>
            <DialogDescription>
              输入好友分享的群邀请码，例如 ZY-ABC123。
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleJoin} className="space-y-3">
            <div className="relative">
              <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={inviteCode}
                onChange={(event) => setInviteCode(event.target.value)}
                placeholder="ZY-ABC123"
                aria-label="群邀请码"
                className="h-10 rounded-xl border-border/70 bg-card pl-10 font-mono text-sm uppercase tracking-[0.12em] shadow-none"
              />
            </div>
            <DialogFooter className="gap-2 pt-1">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setJoinOpen(false)}
              >
                取消
              </Button>
              <Button type="submit" disabled={joining}>
                {joining ? "加入中" : "加入"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
