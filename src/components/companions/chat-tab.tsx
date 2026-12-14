"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ChevronRight,
  MessageCircleMore,
  Send,
  UsersRound,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AvatarFace } from "@/components/ui/avatar-face";
import { getAvatarStyle } from "@/lib/avatars";
import { formatRelativeTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { notifyUnreadChanged } from "@/components/layout/use-unread-count";
import type { ConversationItem, DirectChatMessage } from "@/lib/companions";
import { CompanionsEmptyState } from "./empty-state";

export function ChatTab({
  conversations,
  onConversationRead,
}: {
  conversations: ConversationItem[];
  onConversationRead?: (key: string) => void;
}) {
  // 只记 key，不存整条数据：父级把未读清零后，这里能立刻拿到新的 unread
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const router = useRouter();
  const active = activeKey
    ? (conversations.find((item) => item.key === activeKey) ?? null)
    : null;

  if (active && active.kind === "friend") {
    return (
      <DirectChat
        conversation={active}
        onBack={() => setActiveKey(null)}
        // 服务端 GET 会话时已把未读标成已读，拉完记录再刷新一次页面数据，
        // 这样角标和会话列表最终跟服务端一致，也不会把刚清掉的红点刷回来
        onFirstLoad={() => {
          router.refresh();
          // 这时服务端已经是已读，通知侧边栏立刻重取未读数
          notifyUnreadChanged();
        }}
      />
    );
  }

  if (conversations.length === 0) {
    return (
      <CompanionsEmptyState
        icon={MessageCircleMore}
        title="还没有可以聊天的人"
        description="先在「旅伴」里加好友，或者在「行程群」里建个群，会话就会出现在这里。"
      />
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-border/60 bg-card shadow-[0_12px_30px_-24px_hsl(222_26%_17%/0.45)]">
      <ul className="divide-y divide-border/50">
        {conversations.map((item) => {
          const avatar = getAvatarStyle(item.avatarStyle);
          const isGroup = item.kind === "group";
          const content = (
            <>
              <span
                className={cn(
                  "flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-base",
                  isGroup
                    ? "bg-primary/10 text-primary"
                    : avatar.gradient,
                )}
              >
                {isGroup ? (
                  <UsersRound className="h-5 w-5" />
                ) : (
                  <AvatarFace avatar={avatar} />
                )}
              </span>
              <div className="min-w-0 flex-1 text-left">
                <div className="flex items-center gap-2">
                  <p className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">
                    {item.name}
                  </p>
                  {item.createdAt ? (
                    <span className="shrink-0 text-[10px] text-muted-foreground/80">
                      {formatRelativeTime(item.createdAt)}
                    </span>
                  ) : null}
                </div>
                <div className="mt-0.5 flex items-center gap-2">
                  <p className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                    {item.preview ??
                      (isGroup
                        ? `${item.memberCount} 位成员 · 还没人说话`
                        : "打个招呼吧")}
                  </p>
                  {item.unread > 0 ? (
                    <span className="flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full bg-[hsl(var(--coral))] px-1 text-[10px] font-semibold text-white">
                      {item.unread > 99 ? "99+" : item.unread}
                    </span>
                  ) : null}
                </div>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/60" />
            </>
          );

          return (
            <li key={item.key}>
              {isGroup ? (
                <Link
                  href={`/companions/groups/${item.id}`}
                  className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-accent/40"
                >
                  {content}
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    // 点进去就等于读了：先把本地未读清掉，红点立刻消失
                    onConversationRead?.(item.key);
                    setActiveKey(item.key);
                  }}
                  className="flex w-full items-center gap-3 px-4 py-3 transition-colors hover:bg-accent/40"
                >
                  {content}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function DirectChat({
  conversation,
  onBack,
  onFirstLoad,
}: {
  conversation: ConversationItem;
  onBack: () => void;
  onFirstLoad?: () => void;
}) {
  const [messages, setMessages] = useState<DirectChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const loadedOnceRef = useRef(false);
  const avatar = getAvatarStyle(conversation.avatarStyle);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const response = await fetch(
          `/api/companions/chat/${conversation.id}`,
          { cache: "no-store" },
        );
        const data = await response.json().catch(() => null);
        if (!response.ok) {
          throw new Error(data?.error ?? "加载聊天记录失败");
        }
        setMessages((data ?? []) as DirectChatMessage[]);
        if (!silent && !loadedOnceRef.current) {
          loadedOnceRef.current = true;
          onFirstLoad?.();
        }
      } catch (error) {
        if (!silent) {
          toast.error(
            error instanceof Error ? error.message : "加载聊天记录失败",
          );
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [conversation.id],
  );

  useEffect(() => {
    void load();
  }, [load]);

  // 简单轮询：打开会话时每 6 秒拉一次，够两个人对聊用了
  useEffect(() => {
    const timer = setInterval(() => void load(true), 6000);
    return () => clearInterval(timer);
  }, [load]);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  async function handleSend(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const content = input.trim();
    if (!content || sending) return;

    setSending(true);
    try {
      const response = await fetch(`/api/companions/chat/${conversation.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(data?.error ?? "发送失败");
      }
      setMessages((prev) => [...prev, data as DirectChatMessage]);
      setInput("");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "发送失败");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-border/60 bg-card shadow-[0_12px_30px_-24px_hsl(222_26%_17%/0.45)]">
      <div className="flex items-center gap-2 border-b border-border/60 px-3 py-2.5">
        <button
          type="button"
          onClick={onBack}
          className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent/60 hover:text-foreground"
          aria-label="返回会话列表"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>
        <span
          className={cn(
            "flex h-8 w-8 items-center justify-center rounded-full text-sm",
            avatar.gradient,
          )}
        >
          <AvatarFace avatar={avatar} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-foreground">
            {conversation.name}
          </p>
        </div>
      </div>

      <div
        ref={scrollRef}
        className="h-[380px] space-y-3 overflow-y-auto px-4 py-4"
      >
        {loading ? (
          <p className="py-10 text-center text-xs text-muted-foreground">
            正在加载聊天记录...
          </p>
        ) : messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-3xl bg-primary/10 text-primary">
              <MessageCircleMore className="h-6 w-6" />
            </div>
            <p className="mt-3 text-sm font-medium text-foreground">
              和 {conversation.name} 聊点什么
            </p>
            <p className="mt-1 max-w-[240px] text-[11px] leading-relaxed text-muted-foreground">
              约时间、对行程、分摊费用，都可以在这里说
            </p>
          </div>
        ) : (
          messages.map((message) => (
            <div
              key={message.id}
              className={cn(
                "flex items-end gap-2",
                message.mine ? "flex-row-reverse" : "",
              )}
            >
              {message.mine ? null : (
                <span
                  className={cn(
                    "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px]",
                    avatar.gradient,
                  )}
                >
                  <AvatarFace avatar={avatar} />
                </span>
              )}
              <div
                className={cn(
                  "flex min-w-0 max-w-[75%] flex-col",
                  message.mine ? "items-end" : "items-start",
                )}
              >
                <div
                  className={cn(
                    "whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2 text-[13px] leading-relaxed",
                    message.mine
                      ? "rounded-br-md bg-primary text-primary-foreground"
                      : "rounded-bl-md bg-muted/80 text-foreground",
                  )}
                >
                  {message.content}
                </div>
                <span className="mt-0.5 text-[10px] text-muted-foreground/70">
                  {formatRelativeTime(message.createdAt)}
                </span>
              </div>
            </div>
          ))
        )}
      </div>

      <form
        onSubmit={handleSend}
        className="border-t border-border/60 bg-card/80 px-3 py-2"
      >
        <div className="flex items-center gap-2">
          <Input
            type="text"
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder={`发消息给 ${conversation.name}`}
            aria-label="私聊输入"
            maxLength={1000}
            disabled={sending}
            className="h-10 flex-1 rounded-full border-border/70 bg-card text-sm shadow-none"
          />
          <Button
            type="submit"
            size="icon"
            className="h-9 w-9 shrink-0 rounded-full"
            aria-label="发送"
            disabled={sending || !input.trim()}
          >
            <Send className="h-4 w-4" />
          </Button>
        </div>
      </form>
    </div>
  );
}
