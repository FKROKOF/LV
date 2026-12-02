"use client";

import type { LucideIcon } from "lucide-react";
import { BellRing, Send, UserPlus, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatRelativeTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  messageText,
  type CompanionMessage,
} from "@/lib/companions";
import { CompanionsEmptyState } from "./empty-state";

const NOTICE_META: Record<
  string,
  { icon: LucideIcon; label: string; className: string }
> = {
  friend_request: {
    icon: UserPlus,
    label: "好友申请",
    className: "bg-[hsl(var(--sky)/0.14)] text-[hsl(var(--sky))]",
  },
  group_invite: {
    icon: Users,
    label: "群邀请",
    className: "bg-[hsl(var(--lavender)/0.18)] text-[hsl(var(--lavender))]",
  },
  share_guide: {
    icon: Send,
    label: "攻略分享",
    className: "bg-[hsl(var(--mint)/0.16)] text-[hsl(var(--mint))]",
  },
};

const FALLBACK_META = {
  icon: BellRing,
  label: "消息",
  className: "bg-muted text-muted-foreground",
};

function noticeTitle(message: CompanionMessage) {
  if (message.type === "friend_request") {
    return `${message.sender.name} 想添加你为旅伴`;
  }
  if (message.type === "group_invite") {
    return `邀请你加入「${
      messageText(message.content, "groupName") ?? "行程群"
    }」`;
  }
  if (message.type === "share_guide") {
    return `${message.sender.name} 分享了一份攻略`;
  }
  return messageText(message.content, "title") ?? "新消息";
}

function noticeDescription(message: CompanionMessage) {
  if (message.type === "friend_request") {
    const code =
      messageText(message.content, "friendCode") ?? message.sender.friendCode;
    return `好友码 ${code}${message.isRead ? " · 已处理" : ""}`;
  }
  if (message.type === "group_invite") {
    return (
      messageText(message.content, "note") ?? `来自 ${message.sender.name}`
    );
  }
  if (message.type === "share_guide") {
    return messageText(message.content, "title") ?? "查看攻略口令";
  }
  return messageText(message.content, "note") ?? "查看详情";
}

export function MessagesTab({
  messages,
  processingId,
  onAccept,
  onDecline,
}: {
  messages: CompanionMessage[];
  processingId: string | null;
  onAccept: (friendshipId: string) => void;
  onDecline: (friendshipId: string) => void;
}) {
  if (messages.length === 0) {
    return (
      <CompanionsEmptyState
        icon={BellRing}
        title="暂时没有新消息"
        description="好友申请、群邀请和攻略分享都会出现在这里。"
      />
    );
  }

  return (
    <div className="space-y-2">
      {messages.map((message) => {
        const meta = NOTICE_META[message.type] ?? FALLBACK_META;
        const Icon = meta.icon;
        const friendshipId =
          message.type === "friend_request"
            ? messageText(message.content, "friendshipId")
            : undefined;
        const showActions =
          Boolean(friendshipId) && !message.isRead;
        const busy = Boolean(friendshipId) && processingId === friendshipId;

        return (
          <div
            key={message.id}
            className="rounded-2xl border border-border/60 bg-card p-4 shadow-[0_12px_30px_-24px_hsl(222_26%_17%/0.45)]"
          >
            <div className="flex items-start gap-3">
              <span
                className={cn(
                  "flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl",
                  meta.className,
                )}
              >
                <Icon className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-start gap-2">
                  <p className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">
                    {noticeTitle(message)}
                  </p>
                  {!message.isRead ? (
                    <span
                      className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[hsl(var(--coral))]"
                      aria-label="未读"
                    />
                  ) : null}
                </div>
                <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                  {noticeDescription(message)}
                </p>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <span className="text-[11px] text-muted-foreground/80">
                    {meta.label} · {formatRelativeTime(message.createdAt)}
                  </span>
                  {showActions && friendshipId ? (
                    <div className="flex gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        className="h-7 rounded-full px-3 text-xs"
                        disabled={busy}
                        onClick={() => onAccept(friendshipId)}
                      >
                        同意
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="h-7 rounded-full px-3 text-xs"
                        disabled={busy}
                        onClick={() => onDecline(friendshipId)}
                      >
                        忽略
                      </Button>
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
