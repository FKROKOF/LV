"use client";

import { useEffect, useRef, useState } from "react";
import { MessageCircleMore, Send, Smile, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getAvatarStyle } from "@/lib/avatars";
import { cn } from "@/lib/utils";
import { formatRelativeTime } from "@/lib/format";

type ChatMessage = {
  id: string;
  type: string;
  content: string;
  createdAt: string;
  senderId: string | null;
  sender: { id: string; name: string; avatarStyle: string } | null;
  mine: boolean;
};

export function ChatPanel({
  groupId,
  initialMessages,
}: {
  groupId: string;
  initialMessages: ChatMessage[];
}) {
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  async function handleSend(event?: React.FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    const content = input.trim();
    if (!content) return;
    if (sending) return;

    setSending(true);
    try {
      const response = await fetch(
        `/api/companions/groups/${groupId}/messages`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content, type: "text" }),
        },
      );
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(data?.error ?? "发送失败");
      }
      setMessages((prev) => [
        ...prev,
        {
          id: data.id,
          type: data.type,
          content: data.content,
          createdAt: data.createdAt,
          senderId: data.sender?.id ?? null,
          sender: data.sender,
          mine: true,
        },
      ]);
      setInput("");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "发送失败");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* 消息列表 */}
      <div
        ref={scrollRef}
        className="flex-1 space-y-3 overflow-y-auto px-4 py-4"
      >
        {messages.length === 0 ? (
          <EmptyChat />
        ) : (
          messages.map((message) => <Bubble key={message.id} msg={message} />)
        )}
      </div>

      {/* 输入栏 */}
      <form
        onSubmit={handleSend}
        className="sticky bottom-0 border-t border-border/60 bg-card/80 px-3 py-2 backdrop-blur-xl"
      >
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-9 w-9 shrink-0 rounded-full text-muted-foreground hover:text-foreground"
            aria-label="表情"
            onClick={() => toast.info("表情面板即将上线")}
          >
            <Smile className="h-5 w-5" />
          </Button>
          <Input
            type="text"
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder="说点什么..."
            aria-label="群聊输入"
            maxLength={1000}
            disabled={sending}
            className="h-10 flex-1 rounded-full border-border/70 bg-card text-sm shadow-none"
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-9 w-9 shrink-0 rounded-full text-muted-foreground hover:text-foreground"
            aria-label="更多"
            onClick={() => toast.info("更多能力即将上线")}
          >
            <Plus className="h-5 w-5" />
          </Button>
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

function EmptyChat() {
  return (
    <div className="flex flex-col items-center justify-center py-10 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-primary/10 text-primary">
        <MessageCircleMore className="h-7 w-7" />
      </div>
      <p className="mt-4 text-sm font-medium text-foreground">
        这里会显示群内消息
      </p>
      <p className="mt-1 max-w-[240px] text-[11px] leading-relaxed text-muted-foreground">
        向身边的伙伴发送第一条问候吧，后续支持分享行程与图片
      </p>
    </div>
  );
}

function Bubble({ msg }: { msg: ChatMessage }) {
  if (msg.type === "system") {
    return (
      <div className="flex justify-center">
        <span className="rounded-full bg-muted/70 px-3 py-1 text-[11px] text-muted-foreground">
          {msg.content}
        </span>
      </div>
    );
  }

  const mine = msg.mine;
  const avatar = getAvatarStyle(msg.sender?.avatarStyle);

  return (
    <div
      className={cn(
        "flex items-end gap-2",
        mine ? "flex-row-reverse" : "",
      )}
    >
      <span
        className={cn(
          "flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs",
          avatar.gradient,
        )}
      >
        {avatar.emoji}
      </span>
      <div className={cn("flex min-w-0 max-w-[75%] flex-col", mine ? "items-end" : "items-start")}>
        {!mine ? (
          <span className="mb-0.5 truncate text-[11px] text-muted-foreground">
            {msg.sender?.name}
          </span>
        ) : null}
        <div
          className={cn(
            "rounded-2xl px-3.5 py-2 text-[13px] leading-relaxed shadow-[0_6px_18px_-16px_hsl(222_26%_17%/0.5)]",
            mine
              ? "rounded-br-md bg-primary text-primary-foreground"
              : "rounded-bl-md bg-muted/80 text-foreground",
          )}
        >
          {msg.content}
        </div>
        <span className="mt-0.5 text-[10px] text-muted-foreground/70">
          {formatRelativeTime(msg.createdAt)}
        </span>
      </div>
    </div>
  );
}
