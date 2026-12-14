"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Copy,
  RefreshCw,
  Search,
  UserPlus,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import { getAvatarStyle } from "@/lib/avatars";
import { AvatarFace } from "@/components/ui/avatar-face";
import { cn } from "@/lib/utils";
import { notifyUnreadChanged } from "@/components/layout/use-unread-count";
import type {
  CompanionGroup,
  CompanionGuide,
  CompanionMessage,
  CompanionProfile,
  CompanionTripOption,
  ConversationItem,
  IncomingRequest,
  SearchResult,
} from "@/lib/companions";
import { FriendsTab } from "./friends-tab";
import { GroupsTab } from "./groups-tab";
import { GuidesTab } from "./guides-tab";
import { MessagesTab } from "./messages-tab";

const ICON_BUTTON =
  "flex h-9 w-9 items-center justify-center rounded-full border border-border/60 bg-card text-muted-foreground shadow-[0_10px_24px_-20px_hsl(222_26%_17%/0.5)] transition-colors hover:bg-accent/60 hover:text-foreground";

export function CompanionsView({
  friendCode,
  friends,
  incoming,
  messages,
  groups,
  guides,
  trips,
  conversations,
}: {
  friendCode: string;
  friends: CompanionProfile[];
  incoming: IncomingRequest[];
  messages: CompanionMessage[];
  groups: CompanionGroup[];
  guides: CompanionGuide[];
  trips: CompanionTripOption[];
  conversations: ConversationItem[];
}) {
  const router = useRouter();
  const [keyword, setKeyword] = useState("");
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<SearchResult[] | null>(null);
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [creatingGroup, setCreatingGroup] = useState(false);
  const [joiningGroup, setJoiningGroup] = useState(false);
  // 会话未读在本地维护一份：点进会话就立刻清零，不用等服务端重新渲染
  const [conversationList, setConversationList] = useState(conversations);
  useEffect(() => {
    setConversationList(conversations);
  }, [conversations]);
  // 通知在子组件里点开就置已读，这里记一下，免得顶部「消息」tab 还按旧 props 算
  const [readNoticeIds, setReadNoticeIds] = useState<string[]>([]);
  const unreadCount =
    messages.filter(
      (message) => !message.isRead && !readNoticeIds.includes(message.id),
    ).length +
    conversationList.reduce((sum, item) => sum + item.unread, 0);

  function markConversationRead(key: string) {
    setConversationList((prev) =>
      prev.some((item) => item.key === key && item.unread > 0)
        ? prev.map((item) =>
            item.key === key ? { ...item, unread: 0 } : item,
          )
        : prev,
    );
    notifyUnreadChanged();
  }

  function markNoticeRead(id: string) {
    setReadNoticeIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    notifyUnreadChanged();
  }

  async function copyFriendCode() {
    try {
      await navigator.clipboard.writeText(friendCode);
      toast.success("好友码已复制，发给同行的人吧");
    } catch {
      toast.error("复制失败，请手动长按复制");
    }
  }

  async function handleSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = keyword.trim();
    if (!value) {
      toast.info("输入昵称或好友码后再搜索");
      return;
    }

    setSearching(true);
    try {
      const response = await fetch(
        `/api/companions/search?q=${encodeURIComponent(value)}`,
      );
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(data?.error ?? "搜索失败");
      }
      const list = (data?.results ?? []) as SearchResult[];
      setResults(list);
      if (list.length === 0) {
        toast.info("没有找到匹配的旅伴，检查一下好友码吧");
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "搜索失败");
    } finally {
      setSearching(false);
    }
  }

  async function sendRequest(targetId: string) {
    setSendingId(targetId);
    try {
      const response = await fetch("/api/companions/friends", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetId }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(data?.error ?? "发送申请失败");
      }
      toast.success("好友申请已发送，等待对方同意");
      setResults((prev) =>
        prev
          ? prev.map((item) =>
              item.id === targetId ? { ...item, relation: "sent" } : item,
            )
          : prev,
      );
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "发送申请失败");
    } finally {
      setSendingId(null);
    }
  }

  async function handleRequest(
    friendshipId: string,
    action: "accept" | "decline",
  ) {
    setProcessingId(friendshipId);
    try {
      const response = await fetch(
        action === "accept"
          ? `/api/companions/friends/${friendshipId}/accept`
          : `/api/companions/friends/${friendshipId}`,
        { method: action === "accept" ? "POST" : "DELETE" },
      );
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(data?.error ?? "操作失败");
      }
      toast.success(action === "accept" ? "已添加为旅伴" : "已忽略该申请");
      notifyUnreadChanged();
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "操作失败");
    } finally {
      setProcessingId(null);
    }
  }

  async function createGroup(
    name: string,
    tripId?: string,
    memberIds?: string[],
  ) {
    setCreatingGroup(true);
    try {
      const response = await fetch("/api/companions/groups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, tripId, memberIds }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(data?.error ?? "创建行程群失败");
      }
      const invited =
        typeof data?.invited === "number" ? (data.invited as number) : 0;
      toast.success(
        invited > 0
          ? `行程群已创建，拉了 ${invited} 位旅伴进群`
          : `行程群已创建，邀请码 ${data?.group?.inviteCode ?? ""}`.trim(),
      );
      router.refresh();
      return true;
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "创建行程群失败",
      );
      return false;
    } finally {
      setCreatingGroup(false);
    }
  }

  async function joinGroup(inviteCode: string) {
    setJoiningGroup(true);
    try {
      const response = await fetch("/api/companions/groups/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inviteCode }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(data?.error ?? "加入行程群失败");
      }
      toast.success(`已加入「${data?.group?.name ?? "行程群"}」`);
      router.refresh();
      return true;
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "加入行程群失败",
      );
      return false;
    } finally {
      setJoiningGroup(false);
    }
  }

  async function importGuide(code: string) {
    try {
      const response = await fetch("/api/companions/guides/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(data?.error ?? "导入攻略失败");
      }
      toast.success("攻略已导入到我的行程");
      router.push(`/trips/${data.tripId}`);
      return true;
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "导入攻略失败",
      );
      return false;
    }
  }

  function renderResultAction(result: SearchResult) {
    if (result.relation === "friend") {
      return (
        <span className="shrink-0 text-[11px] text-muted-foreground">
          已是旅伴
        </span>
      );
    }
    if (result.relation === "sent") {
      return (
        <span className="shrink-0 text-[11px] text-muted-foreground">
          已发送
        </span>
      );
    }
    if (result.relation === "incoming") {
      return (
        <span className="shrink-0 text-[11px] text-primary">待你处理</span>
      );
    }
    return (
      <Button
        type="button"
        size="sm"
        className="h-8 shrink-0 rounded-full px-3 text-xs"
        disabled={sendingId === result.id}
        onClick={() => sendRequest(result.id)}
      >
        <UserPlus className="h-3.5 w-3.5" />
        添加
      </Button>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6 lg:px-8">
      <header>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground/70">
              Companions
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight">
              同行旅伴
            </h1>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              className={ICON_BUTTON}
              aria-label="刷新"
              onClick={() => {
                router.refresh();
                toast.success("已刷新");
              }}
            >
              <RefreshCw className="h-4 w-4" />
            </button>
            <button
              type="button"
              className={ICON_BUTTON}
              aria-label="添加好友"
              onClick={() => {
                document.getElementById("companions-search")?.focus();
              }}
            >
              <UserPlus className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-border/60 bg-card/80 px-4 py-3 shadow-[0_12px_30px_-24px_hsl(222_26%_17%/0.45)]">
          <div className="min-w-0">
            <p className="text-[11px] text-muted-foreground">我的好友码</p>
            <p className="mt-0.5 truncate font-mono text-sm tracking-[0.16em] text-foreground">
              {friendCode}
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="shrink-0 rounded-full text-xs text-primary hover:bg-primary/10"
            onClick={copyFriendCode}
          >
            <Copy className="h-3.5 w-3.5" />
            复制
          </Button>
        </div>

        <form onSubmit={handleSearch} className="mt-3 flex gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="companions-search"
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              placeholder="搜索昵称或好友码，添加新旅伴..."
              aria-label="搜索昵称或好友码"
              className="h-11 rounded-full border-border/70 bg-card/80 pl-11 text-sm shadow-none"
            />
          </div>
          <Button
            type="submit"
            className="h-11 shrink-0 rounded-full px-5"
            disabled={searching}
          >
            {searching ? "搜索中" : "搜索"}
          </Button>
        </form>

        {results !== null ? (
          <div className="mt-3 rounded-2xl border border-border/60 bg-card/80 p-2 shadow-[0_12px_30px_-24px_hsl(222_26%_17%/0.45)]">
            {results.length === 0 ? (
              <p className="px-3 py-4 text-center text-xs text-muted-foreground">
                没有找到匹配的旅伴，试试输入完整好友码
              </p>
            ) : (
              <ul className="space-y-1">
                {results.map((result) => {
                  const avatar = getAvatarStyle(result.avatarStyle);
                  return (
                    <li
                      key={result.id}
                      className="flex items-center gap-3 rounded-xl px-2 py-2"
                    >
                      <span
                        className={cn(
                          "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-base",
                          avatar.gradient,
                        )}
                      >
                        <AvatarFace avatar={avatar} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-foreground">
                          {result.name}
                        </p>
                        <p className="mt-0.5 truncate font-mono text-[11px] text-muted-foreground">
                          {result.friendCode}
                        </p>
                      </div>
                      {renderResultAction(result)}
                    </li>
                  );
                })}
              </ul>
            )}
            <div className="flex justify-end px-2 pb-1 pt-1">
              <button
                type="button"
                className="text-[11px] text-muted-foreground transition-colors hover:text-foreground"
                onClick={() => setResults(null)}
              >
                收起
              </button>
            </div>
          </div>
        ) : null}
      </header>

      <Tabs defaultValue="friends" className="mt-5">
        <TabsList className="grid h-11 w-full grid-cols-4 gap-1">
          <TabsTrigger value="friends" className="h-9 text-[13px]">
            旅伴
          </TabsTrigger>
          <TabsTrigger value="groups" className="h-9 text-[13px]">
            行程群
          </TabsTrigger>
          <TabsTrigger value="guides" className="h-9 text-[13px]">
            攻略
          </TabsTrigger>
          <TabsTrigger value="messages" className="relative h-9 text-[13px]">
            消息
            {unreadCount > 0 ? (
              <span className="ml-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[hsl(var(--coral))] px-1 text-[10px] font-semibold text-white">
                {unreadCount}
              </span>
            ) : null}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="friends" className="mt-4">
          <FriendsTab
            friendCode={friendCode}
            friends={friends}
            incoming={incoming}
            processingId={processingId}
            onAccept={(id) => handleRequest(id, "accept")}
            onDecline={(id) => handleRequest(id, "decline")}
            onCopyCode={copyFriendCode}
          />
        </TabsContent>
        <TabsContent value="groups" className="mt-4">
          <GroupsTab
            groups={groups}
            trips={trips}
            friends={friends}
            creating={creatingGroup}
            joining={joiningGroup}
            onCreate={createGroup}
            onJoin={joinGroup}
          />
        </TabsContent>
        <TabsContent value="guides" className="mt-4">
          <GuidesTab guides={guides} onImport={importGuide} />
        </TabsContent>
        <TabsContent value="messages" className="mt-4">
          <MessagesTab
            messages={messages}
            conversations={conversationList}
            processingId={processingId}
            onAccept={(id) => handleRequest(id, "accept")}
            onDecline={(id) => handleRequest(id, "decline")}
            onConversationRead={markConversationRead}
            onNoticeRead={markNoticeRead}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
