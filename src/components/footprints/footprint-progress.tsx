"use client";

import { Compass } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

type Tally = { label: string; count: number };

type FootprintProgressProps = {
  total: number;
  provinces: Tally[];
  countries: Tally[];
  years: Tally[];
};

function ProgressList({
  items,
  emptyText,
}: {
  items: Tally[];
  emptyText: string;
}) {
  if (items.length === 0) {
    return (
      <p className="px-1 py-6 text-center text-xs text-muted-foreground">
        {emptyText}
      </p>
    );
  }

  const max = Math.max(...items.map((item) => item.count), 1);

  return (
    <ul className="space-y-3.5">
      {items.map((item) => (
        <li key={item.label}>
          <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
            <span className="truncate font-medium">{item.label}</span>
            <span className="shrink-0 tabular-nums text-muted-foreground">
              {item.count} 次
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-secondary/80">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[hsl(var(--coral))] via-[hsl(18_88%_68%)] to-[hsl(28_92%_72%)] shadow-[0_0_12px_-2px_hsl(var(--coral)/0.55)] transition-[width] duration-500 ease-out"
              style={{ width: `${Math.round((item.count / max) * 100)}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function FootprintProgress({
  total,
  provinces,
  countries,
  years,
}: FootprintProgressProps) {
  return (
    <Card className="sticky top-24 border-white/60 bg-card/75 backdrop-blur-md">
      <CardHeader className="space-y-0 border-b border-border/60 py-4">
        <CardTitle className="flex items-center gap-2 text-base">
          <Compass className="h-4 w-4 text-[hsl(var(--coral))]" />
          足迹进度
        </CardTitle>
        <p className="mt-1 text-xs text-muted-foreground">
          共 {total} 次打卡 · {provinces.length} 个省份 / 地区
        </p>
      </CardHeader>
      <CardContent className="pt-4">
        <Tabs defaultValue="province">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="province" className="text-xs">
              按省份
            </TabsTrigger>
            <TabsTrigger value="country" className="text-xs">
              按国家
            </TabsTrigger>
            <TabsTrigger value="year" className="text-xs">
              按年度
            </TabsTrigger>
          </TabsList>
          <TabsContent value="province" className="mt-4">
            <ProgressList items={provinces} emptyText="添加打卡后解锁省份统计" />
          </TabsContent>
          <TabsContent value="country" className="mt-4">
            <ProgressList items={countries} emptyText="添加打卡后解锁国家统计" />
          </TabsContent>
          <TabsContent value="year" className="mt-4">
            <ProgressList items={years} emptyText="添加打卡后解锁年度统计" />
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}
