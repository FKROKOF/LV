"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Copy,
  KeyRound,
  MapPin,
  Plus,
  QrCode,
  UsersRound,
} from "lucide-react";
import { toast } from "sonner";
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
import { cn } from "@/lib/utils";
import type { CompanionGroup, CompanionTripOption } from "@/lib/companions";
import { CompanionsEmptyState } from "./empty-state";

export function GroupsTab({
  groups,
  trips,
  creating,
  joining,
  onCreate,
  onJoin,
}: {
  groups: CompanionGroup[];
  trips: CompanionTripOption[];
  creating: boolean;
  joining: boolean;
  onCreate: (name: string, tripId?: string) => Promise<boolean>;
  onJoin: (inviteCode: string) => Promise<boolean>;
}) {
  const [createOpen, setCreateOpen] = useState(false);
  const [joinOpen, setJoinOpen] = useState(false);
  const [faceOpen, setFaceOpen] = useState(false);
  const [groupName, setGroupName] = useState("");
  const [tripId, setTripId] = useState("");
  const [inviteCode, setInviteCode] = useState("");

  const ownedGroups = groups.filter((group) => group.role === "owner");

  async function handleCreate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = groupName.trim();
    if (!name) {
      toast.info("先给行程群起个名字");
      return;
    }
    const ok = await onCreate(name, tripId || undefined);
    if (ok) {
      setCreateOpen(false);
      setGroupName("");
      setTripId("");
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
                          {avatar.emoji}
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
          }
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>新建行程群</DialogTitle>
            <DialogDescription>
              创建后把邀请码发给同行伙伴，大家就能一起进群。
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
            <DialogFooter className="gap-2 pt-1">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setCreateOpen(false)}
              >
                取消
              </Button>
              <Button type="submit" disabled={creating}>
                {creating ? "创建中" : "创建"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 面对面建群：展示我创建的群的邀请码 */}
      <Dialog open={faceOpen} onOpenChange={setFaceOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>面对面建群</DialogTitle>
            <DialogDescription>
              让身边的伙伴打开「邀请码入群」，输入下面的邀请码即可加入。
            </DialogDescription>
          </DialogHeader>
          {ownedGroups.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border/70 bg-card/50 px-3 py-6 text-center text-xs text-muted-foreground">
              你还没有创建行程群，先点「新建行程群」创建一个吧。
            </p>
          ) : (
            <ul className="space-y-2">
              {ownedGroups.map((group) => (
                <li
                  key={group.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border/60 bg-card px-3 py-2"
                >
                  <span className="min-w-0 flex-1 truncate text-sm text-foreground">
                    {group.name}
                  </span>
                  <button
                    type="button"
                    className="flex shrink-0 items-center gap-1 font-mono text-xs tracking-[0.12em] text-primary"
                    onClick={() => copyCode(group.inviteCode)}
                  >
                    {group.inviteCode}
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <DialogFooter>
            <Button type="button" onClick={() => setFaceOpen(false)}>
              知道了
            </Button>
          </DialogFooter>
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
              <QrCode className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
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
