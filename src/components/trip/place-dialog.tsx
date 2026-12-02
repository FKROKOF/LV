"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { MAX_TIME_BLOCKS_PER_DAY } from "@/config/trip-rules";
import type { PlaceCategory } from "@/lib/ai/schema";

const CATEGORY_OPTIONS: { value: PlaceCategory; label: string }[] = [
  { value: "attraction", label: "景点" },
  { value: "food", label: "餐饮" },
  { value: "transport", label: "交通" },
  { value: "hotel", label: "住宿" },
];

export type PlaceDialogBlock = {
  time: string;
  activity: string;
  placeName: string;
  category: string;
};

export type PlaceDialogEditing = {
  placeId: string;
  name: string;
  category: string;
  time: string;
  notes: string;
};

type PlaceDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tripId: string;
  dayIndex: number;
  dayTheme: string;
  mode: "create" | "edit";
  editing?: PlaceDialogEditing | null;
  /** 当日现有时间块，达到上限时勾选移除 */
  blocks: PlaceDialogBlock[];
  onSaved: () => void;
};

function isCategory(value: string): value is PlaceCategory {
  return CATEGORY_OPTIONS.some((option) => option.value === value);
}

export function PlaceDialog({
  open,
  onOpenChange,
  tripId,
  dayIndex,
  dayTheme,
  mode,
  editing,
  blocks,
  onSaved,
}: PlaceDialogProps) {
  const [name, setName] = useState("");
  const [category, setCategory] = useState<PlaceCategory>("attraction");
  const [time, setTime] = useState("");
  const [unsetTime, setUnsetTime] = useState(false);
  const [notes, setNotes] = useState("");
  const [removeIndexes, setRemoveIndexes] = useState<number[]>([]);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!open) return;
    setPending(false);
    setRemoveIndexes([]);
    if (mode === "edit" && editing) {
      setName(editing.name);
      setCategory(isCategory(editing.category) ? editing.category : "attraction");
      setTime(editing.time && editing.time !== "未定" ? editing.time : "");
      setUnsetTime(!editing.time || editing.time === "未定");
      setNotes(editing.notes);
    } else {
      setName("");
      setCategory("attraction");
      setTime("");
      setUnsetTime(false);
      setNotes("");
    }
  }, [open, mode, editing]);

  // 新增后当天不能超过上限：需要用户先勾选移除足够数量的已有地点
  const requiredRemovals =
    mode === "create" && blocks.length >= MAX_TIME_BLOCKS_PER_DAY
      ? blocks.length + 1 - MAX_TIME_BLOCKS_PER_DAY
      : 0;

  function toggleRemove(index: number) {
    setRemoveIndexes((current) =>
      current.includes(index)
        ? current.filter((item) => item !== index)
        : [...current, index],
    );
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    const trimmed = name.trim();
    if (!trimmed) {
      toast.error("请填写地点名称");
      return;
    }
    if (!unsetTime && !time) {
      toast.error("请填写时间，或勾选「时间未定」排到当天末尾");
      return;
    }
    if (requiredRemovals > 0 && removeIndexes.length < requiredRemovals) {
      toast.error(`请至少移除 ${requiredRemovals} 个已有地点`);
      return;
    }

    setPending(true);
    try {
      const isEdit = mode === "edit" && editing;
      const response = await fetch(
        isEdit
          ? `/api/trips/${tripId}/places/${editing.placeId}`
          : `/api/trips/${tripId}/places`,
        {
          method: isEdit ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            isEdit
              ? {
                  name: trimmed,
                  category,
                  time: unsetTime ? "" : time,
                  notes: notes.trim(),
                }
              : {
                  dayIndex,
                  name: trimmed,
                  category,
                  time: unsetTime ? "" : time,
                  unsetTime,
                  notes: notes.trim(),
                  ...(removeIndexes.length > 0 ? { removeIndexes } : {}),
                },
          ),
        },
      );
      const data = (await response.json().catch(() => null)) as {
        error?: string;
        geocoded?: boolean;
      } | null;

      if (!response.ok) {
        throw new Error(data?.error ?? "保存失败，请稍后重试");
      }

      toast.success(isEdit ? "地点已更新" : "地点已添加");
      if (!isEdit && data?.geocoded === false) {
        toast.info("未获取到坐标，已按文字地址保存");
      }
      onOpenChange(false);
      onSaved();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "保存失败，请稍后重试");
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{mode === "edit" ? "编辑地点" : "添加地点"}</DialogTitle>
          <DialogDescription>
            Day {dayIndex}
            {dayTheme ? ` · ${dayTheme}` : ""}
            {mode === "edit" ? "，修改后会同步时间线与地图。" : "，补充后会按时间插入当天时间线。"}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="place-name">地点名称</Label>
            <Input
              id="place-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="如：河坊街、杭州酒家"
              maxLength={60}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="place-category">类别</Label>
            <select
              id="place-category"
              value={category}
              onChange={(event) => setCategory(event.target.value as PlaceCategory)}
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              {CATEGORY_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="place-time">时间</Label>
            <Input
              id="place-time"
              type="time"
              value={time}
              onChange={(event) => setTime(event.target.value)}
              disabled={unsetTime}
            />
            <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
              <input
                type="checkbox"
                checked={unsetTime}
                onChange={(event) => setUnsetTime(event.target.checked)}
              />
              时间未定，排到当天末尾
            </label>
            <p className="text-[11px] text-muted-foreground">
              填写时刻会按时间顺序插入时间线对应位置
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="place-notes">备注（选填）</Label>
            <Textarea
              id="place-notes"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="如：需要提前预约、晚上人少"
              rows={3}
              maxLength={500}
            />
          </div>

          {requiredRemovals > 0 ? (
            <div className="space-y-2 rounded-lg border border-amber-200/80 bg-amber-50/60 p-3">
              <p className="text-xs leading-relaxed text-amber-800">
                当天已有 {blocks.length} 个地点，最多 {MAX_TIME_BLOCKS_PER_DAY} 个。
                请先勾选移除至少 {requiredRemovals} 个，再加入新地点。
              </p>
              <div className="max-h-40 space-y-1.5 overflow-y-auto overscroll-contain pr-1">
                {blocks.map((block, index) => (
                  <label
                    key={`${index}-${block.placeName}`}
                    className={cn(
                      "flex cursor-pointer items-start gap-2 rounded-md px-2 py-1.5 text-sm transition-colors",
                      removeIndexes.includes(index)
                        ? "bg-amber-100/80 text-amber-900"
                        : "hover:bg-amber-100/50",
                    )}
                  >
                    <input
                      type="checkbox"
                      className="mt-0.5"
                      checked={removeIndexes.includes(index)}
                      onChange={() => toggleRemove(index)}
                    />
                    <span className="min-w-0">
                      <span className="mr-1.5 text-xs text-muted-foreground">
                        {block.time}
                      </span>
                      {block.placeName || block.activity}
                    </span>
                  </label>
                ))}
              </div>
            </div>
          ) : null}

          <DialogFooter className="gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={pending}
            >
              取消
            </Button>
            <Button
              type="submit"
              disabled={
                pending ||
                (requiredRemovals > 0 && removeIndexes.length < requiredRemovals)
              }
            >
              {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {mode === "edit" ? "保存修改" : "添加地点"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
