"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Copy, LogOut, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export function GroupDetailClient({
  groupId,
  groupName,
  role,
  inviteCode,
}: {
  groupId: string;
  groupName: string;
  role: string;
  inviteCode: string;
}) {
  const router = useRouter();
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [disbandOpen, setDisbandOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(inviteCode);
      toast.success("邀请码已复制");
    } catch {
      toast.error("复制失败，请手动长按复制");
    }
  }

  async function handleLeave() {
    setBusy(true);
    try {
      const response = await fetch(
        `/api/companions/groups/${groupId}/leave`,
        { method: "POST" },
      );
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "退出失败");
      toast.success("已退出行程群");
      router.push("/companions");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "退出失败");
    } finally {
      setBusy(false);
      setLeaveOpen(false);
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
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "解散失败");
    } finally {
      setBusy(false);
      setDisbandOpen(false);
    }
  }

  return (
    <div className="flex shrink-0 items-center gap-1.5">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="h-8 gap-1 rounded-full text-xs text-muted-foreground hover:bg-primary/10 hover:text-primary"
        onClick={copyCode}
      >
        <Copy className="h-3.5 w-3.5" />
        复制邀请码
      </Button>
      {role === "owner" ? (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-8 gap-1 rounded-full text-xs text-destructive hover:bg-destructive/10 hover:text-destructive"
          onClick={() => setDisbandOpen(true)}
        >
          <Trash2 className="h-3.5 w-3.5" />
          解散
        </Button>
      ) : (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-8 gap-1 rounded-full text-xs text-muted-foreground hover:bg-primary/10 hover:text-primary"
          onClick={() => setLeaveOpen(true)}
        >
          <LogOut className="h-3.5 w-3.5" />
          退出
        </Button>
      )}

      {/* 退出确认 */}
      <Dialog
        open={leaveOpen}
        onOpenChange={(open) => !busy && setLeaveOpen(open)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>退出行程群</DialogTitle>
            <DialogDescription>
              确定要退出「{groupName}」吗？退出后将不再接收群内消息，也看不到群关联的行程。
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setLeaveOpen(false)}
              disabled={busy}
            >
              再想想
            </Button>
            <Button
              type="button"
              variant="outline"
              className="border-destructive/30 text-destructive hover:bg-destructive/10"
              onClick={handleLeave}
              disabled={busy}
            >
              {busy ? "处理中" : "确认退出"}
            </Button>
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
              解散后「{groupName}」里所有成员都会被移除，群关联的行程不会删除。该操作无法撤销，确定继续吗？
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
