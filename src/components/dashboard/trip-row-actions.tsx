"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { deletePhotoBlobs } from "@/lib/photo-store";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

export function TripRowActions({
  tripId,
  title,
  destination,
  onGlass = false,
}: {
  tripId: string;
  title: string;
  destination: string;
  /** 位于城市封面图上时使用白色毛玻璃图标按钮 */
  onGlass?: boolean;
}) {
  const router = useRouter();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function handleDelete() {
    setDeleting(true);
    try {
      const response = await fetch(`/api/trips/${tripId}`, { method: "DELETE" });
      const data = (await response.json().catch(() => null)) as {
        photoKeys?: string[];
      } | null;
      if (!response.ok) throw new Error("delete failed");
      await deletePhotoBlobs(data?.photoKeys ?? []);
      setConfirmOpen(false);
      toast.success("行程已删除");
      router.refresh();
    } catch {
      toast.error("删除失败，请稍后重试");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <div className="flex items-center justify-end">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={`删除行程 ${title}`}
          className={cn(
            "h-9 w-9 rounded-full transition-all active:scale-90",
            onGlass
              ? "bg-white/20 text-white ring-1 ring-white/25 backdrop-blur hover:bg-white/30 hover:text-white"
              : "text-muted-foreground/70 hover:bg-destructive/10 hover:text-destructive",
          )}
          onClick={() => setConfirmOpen(true)}
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>

      <Dialog
        open={confirmOpen}
        onOpenChange={(next) => {
          if (!deleting) setConfirmOpen(next);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>删除这个行程？</DialogTitle>
            <DialogDescription className="leading-relaxed">
              「{title}」({destination}) 将被删除。该行程下的所有方案、打卡、照片和记账将被永久删除，且无法恢复。
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setConfirmOpen(false)}
              disabled={deleting}
            >
              取消
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleDelete}
              disabled={deleting}
            >
              {deleting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              确认删除
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
