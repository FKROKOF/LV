"use client";

import { useState } from "react";
import Link from "next/link";
import { Plane, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatRelativeTime } from "@/lib/format";
import {
  parseGuideCode,
  type CompanionGuide,
} from "@/lib/companions";
import { CompanionsEmptyState } from "./empty-state";

export function GuidesTab({
  guides,
  onImport,
}: {
  guides: CompanionGuide[];
  onImport: (code: string) => Promise<boolean>;
}) {
  const [code, setCode] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleReceive(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = code.trim();
    if (!value) {
      toast.info("先粘贴对方发来的周游口令");
      return;
    }
    if (!parseGuideCode(value)) {
      toast.error("口令格式不正确，应为 #ZY:xxxx#");
      return;
    }

    setSubmitting(true);
    try {
      const ok = await onImport(value);
      if (ok) setCode("");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-3">
      <form onSubmit={handleReceive} className="flex gap-2">
        <Input
          value={code}
          onChange={(event) => setCode(event.target.value)}
          placeholder="粘贴微信/QQ收到的周游口令"
          aria-label="周游口令"
          className="h-11 flex-1 rounded-full border-border/70 bg-card/80 text-sm shadow-none"
        />
        <Button
          type="submit"
          className="h-11 shrink-0 rounded-full px-5"
          disabled={submitting}
        >
          {submitting ? "接收中" : "接收"}
        </Button>
      </form>

      {guides.length === 0 ? (
        <CompanionsEmptyState
          icon={Plane}
          title="还没有收到攻略"
          description="把口令粘贴到上方，就能把对方的行程复制到自己的账号里。"
        />
      ) : (
        <div className="space-y-2">
          {guides.map((guide) => (
            <div
              key={guide.messageId}
              className="flex items-start gap-3 rounded-2xl border border-border/60 bg-card p-4 shadow-[0_12px_30px_-24px_hsl(222_26%_17%/0.45)]"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[hsl(var(--mint)/0.16)] text-[hsl(var(--mint))]">
                <Send className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-foreground">
                  {guide.title}
                </p>
                <p className="mt-1 truncate text-xs text-muted-foreground">
                  来自 {guide.from}
                  {guide.destination ? ` · ${guide.destination}` : ""}
                  {guide.days > 0 ? ` ${guide.days} 天` : ""} ·{" "}
                  {formatRelativeTime(guide.createdAt)}
                </p>
              </div>
              <Button
                type="button"
                asChild
                size="sm"
                variant="outline"
                className="shrink-0 rounded-full text-xs"
              >
                <Link href={`/trips/${guide.tripId}`}>查看</Link>
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
