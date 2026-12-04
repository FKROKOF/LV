"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, MapPin } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card";
import { splitSummary } from "@/lib/itinerary";
import { cn } from "@/lib/utils";

export type VariantCardData = {
  id: string;
  label: string;
  summary: string;
  isSelected: boolean;
  placeCount: number;
  days: { dayIndex: number; theme: string }[];
};

export function VariantSelector({
  tripId,
  variants,
}: {
  tripId: string;
  variants: VariantCardData[];
}) {
  const router = useRouter();
  const [currentId, setCurrentId] = useState(
    variants.find((variant) => variant.isSelected)?.id ?? null,
  );
  const [pendingId, setPendingId] = useState<string | null>(null);

  async function selectVariant(variant: VariantCardData) {
    if (pendingId) return;
    setPendingId(variant.id);

    try {
      const response = await fetch(`/api/trips/${tripId}/select`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ itineraryId: variant.id }),
      });
      const data = await response.json().catch(() => null);

      if (!response.ok) {
        toast.error(data?.error ?? "选择方案失败，请稍后重试");
        return;
      }

      setCurrentId(variant.id);
      toast.success(`已选择方案 ${variant.label}`);
      router.push(`/trips/${tripId}`);
      router.refresh();
    } catch {
      toast.error("网络异常，请稍后重试");
    } finally {
      setPendingId(null);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      {variants.map((variant) => {
        const { main, suitableFor } = splitSummary(variant.summary);
        const isCurrent = currentId === variant.id;
        const isPending = pendingId === variant.id;

        return (
          <Card
            key={variant.id}
            className={cn(
              "flex flex-col transition-shadow",
              isCurrent
                ? "border-primary shadow-sm ring-1 ring-primary/20"
                : "hover:shadow-md",
            )}
          >
            <CardHeader className="space-y-3 pb-3">
              <div className="flex items-center justify-between">
                <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary">
                  方案 {variant.label}
                </span>
                {isCurrent ? (
                  <span className="flex items-center gap-1 text-xs font-medium text-primary">
                    <Check className="h-3.5 w-3.5" />
                    当前选择
                  </span>
                ) : null}
              </div>
              <p className="text-sm leading-relaxed text-foreground">{main}</p>
              {suitableFor ? (
                <p className="rounded-lg bg-muted px-2.5 py-2 text-xs leading-relaxed text-muted-foreground">
                  适合：{suitableFor}
                </p>
              ) : null}
            </CardHeader>

            <CardContent className="flex-1 space-y-3 pt-1">
              <p className="text-xs font-medium text-muted-foreground">
                每日概览
              </p>
              <ul className="space-y-1.5">
                {variant.days.map((day) => (
                  <li key={day.dayIndex} className="flex gap-2 text-sm">
                    <span className="w-6 shrink-0 pt-0.5 text-xs font-medium text-muted-foreground">
                      D{day.dayIndex}
                    </span>
                    <span className="line-clamp-1">{day.theme}</span>
                  </li>
                ))}
              </ul>
              <p className="flex items-center gap-1.5 pt-1 text-xs text-muted-foreground">
                <MapPin className="h-3.5 w-3.5" />
                共 {variant.placeCount} 个可定位地点
              </p>
            </CardContent>

            <CardFooter className="pt-2">
              <Button
                className="w-full"
                variant={isCurrent ? "secondary" : "default"}
                onClick={() => selectVariant(variant)}
                disabled={Boolean(pendingId)}
              >
                {isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    正在保存…
                  </>
                ) : isCurrent ? (
                  "查看该方案"
                ) : (
                  "选择此方案"
                )}
              </Button>
            </CardFooter>
          </Card>
        );
      })}
    </div>
  );
}
