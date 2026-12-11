"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { Camera, Check, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { AVATAR_STYLES, getAvatarStyle } from "@/lib/avatars";
import { cn } from "@/lib/utils";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { AvatarFace } from "@/components/ui/avatar-face";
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
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // 会话 / 服务端刷新带来新地址时同步一次，避免选择器里还显示旧头像
  useEffect(() => {
    setCurrent(avatarStyle);
  }, [avatarStyle]);

  const active = getAvatarStyle(current);

  async function handleFiles(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("请选择图片文件");
      return;
    }

    setUploading(true);
    try {
      // 头像不需要原图：压到 320px，约 20-40KB，存库也轻
      const { default: imageCompression } = await import(
        "browser-image-compression"
      );
      const compressed = await imageCompression(file, {
        maxWidthOrHeight: 320,
        maxSizeMB: 0.15,
        fileType: "image/jpeg",
        useWebWorker: true,
      });
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ""));
        reader.onerror = () => reject(new Error("读取图片失败"));
        reader.readAsDataURL(compressed);
      });

      const response = await fetch("/api/user/avatar/image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dataUrl }),
      });
      const data = (await response.json().catch(() => null)) as {
        avatarStyle?: string;
        error?: string;
      } | null;
      if (!response.ok || !data?.avatarStyle) {
        throw new Error(data?.error ?? "头像上传失败");
      }

      setCurrent(data.avatarStyle);
      await update({ avatarStyle: data.avatarStyle });
      toast.success("头像已更新");
      setOpen(false);
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "头像上传失败");
    } finally {
      setUploading(false);
    }
  }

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
              <AvatarFace avatar={active} />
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

        {/* 从相册上传自定义头像 */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleFiles}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading || Boolean(pending)}
          className="mt-3 flex w-full items-center gap-3 rounded-xl border border-dashed p-3 text-left transition hover:border-primary/40 hover:bg-primary/5 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-secondary text-muted-foreground">
            {uploading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Camera className="h-4 w-4" />
            )}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium">
              {uploading ? "正在上传…" : "从相册上传照片"}
            </span>
            <span className="mt-0.5 block text-xs text-muted-foreground">
              支持 JPG / PNG / WebP，会自动压缩后保存
            </span>
          </span>
          <span className="shrink-0 rounded-full bg-secondary px-2 py-0.5 text-[10px] text-muted-foreground">
            {uploading ? "处理中" : "可选"}
          </span>
        </button>
      </DialogContent>
    </Dialog>
  );
}
