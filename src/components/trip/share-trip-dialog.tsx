"use client";

import { useEffect, useState } from "react";
import { Check, Copy, Link2, Loader2, ShieldCheck, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

/** 只读分享：生成带 token 的链接，对方只能看时间线与地图 */
export function ShareTripDialog({
  tripId,
  open,
  onOpenChange,
}: {
  tripId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setCopied(false);
    fetch(`/api/trips/${tripId}/share`)
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { token?: string | null } | null) => {
        if (!cancelled) setToken(data?.token ?? null);
      })
      .catch(() => {
        if (!cancelled) toast.error("读取分享状态失败");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, tripId]);

  const shareUrl =
    token && typeof window !== "undefined"
      ? `${window.location.origin}/share/${token}`
      : "";

  async function createLink() {
    setCreating(true);
    try {
      const response = await fetch(`/api/trips/${tripId}/share`, {
        method: "POST",
      });
      const data = (await response.json().catch(() => null)) as {
        token?: string;
        error?: string;
      } | null;
      if (!response.ok || !data?.token) {
        throw new Error(data?.error ?? "生成分享链接失败");
      }
      setToken(data.token);
      toast.success("分享链接已生成");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "生成分享链接失败");
    } finally {
      setCreating(false);
    }
  }

  async function copyLink() {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      toast.success("链接已复制");
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("复制失败，请手动选择链接复制");
    }
  }

  async function revoke() {
    try {
      const response = await fetch(`/api/trips/${tripId}/share`, {
        method: "DELETE",
      });
      if (!response.ok) throw new Error();
      setToken(null);
      toast.success("已停止分享，原链接立即失效");
    } catch {
      toast.error("停止分享失败，请稍后重试");
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Link2 className="h-4 w-4" />
            分享行程
          </DialogTitle>
          <DialogDescription>
            生成只读链接，对方可以看到行程时间线与地图，但看不到照片与账本。
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {loading ? (
            <div className="flex items-center justify-center rounded-xl border border-dashed py-10 text-sm text-muted-foreground">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              正在读取分享状态…
            </div>
          ) : shareUrl ? (
            <div className="space-y-2">
              <div className="flex gap-2">
                <Input readOnly value={shareUrl} className="font-mono text-xs" />
                <Button type="button" variant="outline" onClick={copyLink}>
                  {copied ? (
                    <Check className="h-4 w-4" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                </Button>
              </div>
              <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <ShieldCheck className="h-3.5 w-3.5" />
                链接不包含照片、账本与打卡心得，可随时停止分享
              </p>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="text-destructive hover:text-destructive"
                onClick={revoke}
              >
                <X className="h-4 w-4" />
                停止分享
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="rounded-xl border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
                还没有开启分享，生成后即可发给同行的人
              </div>
              <Button
                type="button"
                className="w-full"
                onClick={createLink}
                disabled={creating}
              >
                {creating ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Link2 className="h-4 w-4" />
                )}
                生成只读链接
              </Button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
