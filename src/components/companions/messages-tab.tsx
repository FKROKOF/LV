"use client";

import { useEffect, useState } from "react";
import type { LucideIcon } from "lucide-react";
import { BellRing, MessageCircleMore, Send, UserPlus, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { formatRelativeTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  messageText,
  type CompanionMessage,
  type ConversationItem,
} from "@/lib/companions";
import { notifyUnreadChanged } from "@/components/layout/use-unread-count";
import { ChatTab } from "./chat-tab";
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

/** 未读角标 */
function Badge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span className="ml-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[hsl(var(--coral))] px-1 text-[10px] font-semibold text-white">
      {count > 99 ? "99+" : count}
    </span>
  );
}

export function MessagesTab({
  messages,
  conversations,
  processingId,
  onAccept,
  onDecline,
  onConversationRead,
  onNoticeRead,
}: {
  messages: CompanionMessage[];
  conversations: ConversationItem[];
  processingId: string | null;
  onAccept: (friendshipId: string) => void;
  onDecline: (friendshipId: string) => void;
  onConversationRead: (key: string) => void;
  onNoticeRead: (id: string) => void;
}) {
  const [segment, setSegment] = useState<"chat" | "notice">("chat");
  // 通知也在本地维护一份：点一下就置已读，红点立刻消失，不等整页刷新
  const [noticeList, setNoticeList] = useState(messages);
  useEffect(() => {
    setNoticeList(messages);
  }, [messages]);
  const unreadChats = conversations.reduce((sum, item) => sum + item.unread, 0);
  const unreadNotices = noticeList.filter((message) => !message.isRead).length;

  async function markNoticeRead(message: CompanionMessage) {
    if (message.isRead) return;
    // 好友申请必须点「同意 / 忽略」才算处理，光点卡片不能当已读，否则入口就没了
    if (message.type === "friend_request") {
      toast.info("点「同意」或「忽略」处理这条好友申请");
      return;
    }

    setNoticeList((prev) =>
      prev.map((item) =>
        item.id === message.id ? { ...item, isRead: true } : item,
      ),
    );
    onNoticeRead(message.id);

    try {
      const response = await fetch(
        `/api/companions/messages/${message.id}/read`,
        { method: "POST" },
      );
      if (!response.ok) throw new Error("标记已读失败");
      // 必须等服务端真的写进去再通知导航栏，否则它会先拉到旧的未读数
      notifyUnreadChanged();
    } catch {
      // 失败就把红点还回去，别让用户以为已经读过了
      setNoticeList((prev) =>
        prev.map((item) =>
          item.id === message.id ? { ...item, isRead: false } : item,
        ),
      );
      notifyUnreadChanged();
      toast.error("标记已读失败，请稍后再试");
    }
  }

  return (
    <div className="space-y-3">
      {/* 会话 / 通知 分段 */}
      <div className="flex gap-1 rounded-full bg-muted/60 p-1">
        <button
          type="button"
          onClick={() => setSegment("chat")}
          className={cn(
            "flex h-8 flex-1 items-center justify-center rounded-full text-[13px] transition-colors",
            segment === "chat"
              ? "bg-card font-medium text-foreground shadow-[0_6px_16px_-14px_hsl(222_26%_17%/0.6)]"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          <MessageCircleMore className="mr-1 h-3.5 w-3.5" />
          聊天
          <Badge count={unreadChats} />
        </button>
        <button
          type="button"
          onClick={() => setSegment("notice")}
          className={cn(
            "flex h-8 flex-1 items-center justify-center rounded-full text-[13px] transition-colors",
            segment === "notice"
              ? "bg-card font-medium text-foreground shadow-[0_6px_16px_-14px_hsl(222_26%_17%/0.6)]"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          <BellRing className="mr-1 h-3.5 w-3.5" />
          通知
          <Badge count={unreadNotices} />
        </button>
      </div>

      {segment === "chat" ? (
        <ChatTab
          conversations={conversations}
          onConversationRead={onConversationRead}
        />
      ) : (
        <NoticeList
          messages={noticeList}
          processingId={processingId}
          onAccept={onAccept}
          onDecline={onDecline}
          onRead={markNoticeRead}
        />
      )}
    </div>
  );
}

function NoticeList({
  messages,
  processingId,
  onAccept,
  onDecline,
  onRead,
}: {
  messages: CompanionMessage[];
  processingId: string | null;
  onAccept: (friendshipId: string) => void;
  onDecline: (friendshipId: string) => void;
  onRead: (message: CompanionMessage) => void;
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
        const showActions = Boolean(friendshipId) && !message.isRead;
        const busy = Boolean(friendshipId) && processingId === friendshipId;

        return (
          <div
            key={message.id}
            role={message.isRead ? undefined : "button"}
            tabIndex={message.isRead ? undefined : 0}
            aria-label={message.isRead ? undefined : "点一下标记为已读"}
            onClick={() => onRead(message)}
            onKeyDown={(event) => {
              if (message.isRead) return;
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                onRead(message);
              }
            }}
            className={cn(
              "rounded-2xl border border-border/60 bg-card p-4 shadow-[0_12px_30px_-24px_hsl(222_26%_17%/0.45)] transition-colors",
              !message.isRead && "cursor-pointer hover:bg-accent/40",
            )}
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
                        onClick={(event) => {
                          event.stopPropagation();
                          onAccept(friendshipId);
                        }}
                      >
                        同意
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="h-7 rounded-full px-3 text-xs"
                        disabled={busy}
                        onClick={(event) => {
                          event.stopPropagation();
                          onDecline(friendshipId);
                        }}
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
