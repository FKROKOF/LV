"use client";

import { Check, Copy, MessagesSquare, QrCode, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { getAvatarStyle } from "@/lib/avatars";
import { cn } from "@/lib/utils";
import type { CompanionProfile, IncomingRequest } from "@/lib/companions";
import { CompanionsEmptyState } from "./empty-state";

export function FriendsTab({
  friendCode,
  friends,
  incoming,
  processingId,
  onAccept,
  onDecline,
  onCopyCode,
}: {
  friendCode: string;
  friends: CompanionProfile[];
  incoming: IncomingRequest[];
  processingId: string | null;
  onAccept: (friendshipId: string) => void;
  onDecline: (friendshipId: string) => void;
  onCopyCode: () => void;
}) {
  return (
    <div className="space-y-3">
      {incoming.length > 0 ? (
        <section className="space-y-2">
          <p className="px-1 text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground/70">
            待处理申请
          </p>
          {incoming.map((request) => {
            const avatar = getAvatarStyle(request.profile.avatarStyle);
            const busy = processingId === request.friendshipId;
            return (
              <div
                key={request.friendshipId}
                className="flex items-center gap-3 rounded-2xl border border-primary/20 bg-primary/5 p-3"
              >
                <span
                  className={cn(
                    "flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-lg",
                    avatar.gradient,
                  )}
                >
                  {avatar.emoji}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-foreground">
                    {request.profile.name}
                  </p>
                  <p className="mt-0.5 truncate font-mono text-[11px] text-muted-foreground">
                    {request.profile.friendCode}
                  </p>
                </div>
                <div className="flex shrink-0 gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    className="h-8 rounded-full px-3 text-xs"
                    disabled={busy}
                    onClick={() => onAccept(request.friendshipId)}
                  >
                    <Check className="h-3.5 w-3.5" />
                    同意
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-8 rounded-full px-3 text-xs"
                    disabled={busy}
                    onClick={() => onDecline(request.friendshipId)}
                  >
                    <X className="h-3.5 w-3.5" />
                    忽略
                  </Button>
                </div>
              </div>
            );
          })}
        </section>
      ) : null}

      {friends.length === 0 ? (
        <CompanionsEmptyState
          icon={MessagesSquare}
          title="还没有同行旅伴"
          description="用好友码添加第一位旅伴，一起把这段行程聊起来。"
        />
      ) : (
        <div className="space-y-2">
          {friends.map((friend) => {
            const avatar = getAvatarStyle(friend.avatarStyle);
            return (
              <div
                key={friend.id}
                className="flex items-center gap-3 rounded-2xl border border-border/60 bg-card p-3 shadow-[0_12px_30px_-24px_hsl(222_26%_17%/0.45)]"
              >
                <span
                  className={cn(
                    "flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-lg",
                    avatar.gradient,
                  )}
                >
                  {avatar.emoji}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-foreground">
                    {friend.name}
                  </p>
                  <p className="mt-0.5 truncate font-mono text-[11px] text-muted-foreground">
                    {friend.friendCode}
                  </p>
                </div>
                <span className="shrink-0 text-[11px] text-muted-foreground">
                  已互加旅伴
                </span>
              </div>
            );
          })}
        </div>
      )}

      <div className="rounded-3xl border border-dashed border-border/70 bg-card/50 p-4">
        <p className="text-xs leading-relaxed text-muted-foreground">
          把好友码发给同行的人，或当面出示名片二维码，对方扫码即可添加你。
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Button
            type="button"
            variant="secondary"
            className="h-10 rounded-xl"
            onClick={() => toast.info("名片二维码即将上线")}
          >
            <QrCode className="h-4 w-4" />
            出示名片二维码
          </Button>
          <Button
            type="button"
            variant="outline"
            className="h-10 rounded-xl"
            onClick={onCopyCode}
          >
            <Copy className="h-4 w-4" />
            复制我的好友码
          </Button>
        </div>
        <p className="mt-2 text-center font-mono text-[11px] tracking-[0.16em] text-muted-foreground/80">
          {friendCode}
        </p>
      </div>
    </div>
  );
}
