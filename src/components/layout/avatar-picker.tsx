"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { Camera, Check, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { AVATAR_STYLES, getAvatarStyle } from "@/lib/avatars";
import { cn } from "@/lib/utils";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

export function AvatarPicker({
  avatarStyle,
  size = "sm",
}: {
  avatarStyle: string;
  /** sm 用于侧边栏，lg 用于「我的」页大头像 */
  size?: "sm" | "lg";
}) {
  const router = useRouter();
  const { update } = useSession();
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState(avatarStyle);
  const [pending, setPending] = useState<string | null>(null);

  const active = getAvatarStyle(current);

  async function chooseAvatar(styleId: string) {
    if (styleId === current || pending) return;
    setPending(styleId);
    try {
      const response = await fetch("/api/user/avatar", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ avatarStyle: styleId }),
      });
      if (!response.ok) throw new Error("update failed");

      setCurrent(styleId);
      await update({ avatarStyle: styleId });
      toast.success("头像风格已更新");
      setOpen(false);
      router.refresh();
    } catch {
      toast.error("头像更新失败，请稍后重试");
    } finally {
      setPending(null);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button
          type="button"
          aria-label="更换头像风格"
          className="shrink-0 rounded-full ring-offset-background transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          <Avatar
            className={cn(
              size === "lg"
                ? "h-20 w-20 border-2 border-white shadow-[0_16px_36px_-24px_rgba(15,23,42,0.55)]"
                : "h-9 w-9 border shadow-sm",
            )}
          >
            <AvatarFallback
              className={cn(
                active.gradient,
                size === "lg"
                  ? "text-3xl text-white"
                  : "text-base text-white",
              )}
            >
              {active.emoji}
            </AvatarFallback>
          </Avatar>
        </button>
      </DialogTrigger>

      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>选择头像风格</DialogTitle>
          <DialogDescription>
            点击即可立即生效，并保存到你的个人资料。
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-3 gap-3 py-2">
          {AVATAR_STYLES.map((style) => {
            const isActive = style.id === current;
            const isPending = pending === style.id;
            return (
              <Button
                key={style.id}
                type="button"
                variant="ghost"
                onClick={() => chooseAvatar(style.id)}
                disabled={Boolean(pending)}
                className={cn(
                  "h-auto flex-col gap-2 rounded-xl border p-3",
                  isActive ? "border-primary bg-primary/5" : "border-transparent",
                )}
              >
                <span className="relative">
                  <Avatar className="h-12 w-12">
                    <AvatarFallback className={cn(style.gradient, "text-xl text-white")}>
                      {style.emoji}
                    </AvatarFallback>
                  </Avatar>
                  {isActive ? (
                    <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-primary-foreground">
                      <Check className="h-3 w-3" />
                    </span>
                  ) : null}
                  {isPending ? (
                    <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/40 text-white">
                      <Loader2 className="h-4 w-4 animate-spin" />
                    </span>
                  ) : null}
                </span>
                <span className="text-xs text-muted-foreground">{style.label}</span>
              </Button>
            );
          })}
        </div>

        {/* 预留：未来通过 Capacitor 接入系统相册上传头像 */}
        <div className="mt-3 flex items-center gap-3 rounded-xl border border-dashed p-3 opacity-80">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-secondary text-muted-foreground">
            <Camera className="h-4 w-4" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium">从系统相册上传</span>
            <span className="mt-0.5 block text-xs text-muted-foreground">
              App 版本将支持选择本机照片作为头像
            </span>
          </span>
          <span className="shrink-0 rounded-full bg-secondary px-2 py-0.5 text-[10px] text-muted-foreground">
            即将支持
          </span>
        </div>
      </DialogContent>
    </Dialog>
  );
}
