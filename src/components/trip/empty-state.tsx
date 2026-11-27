import Link from "next/link";
import { PlusCircle, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";

export function EmptyState() {
  return (
    <div className="flex flex-col items-center rounded-3xl bg-card/85 px-6 py-16 text-center shadow-[0_8px_30px_rgb(0,0,0,0.04)] backdrop-blur-sm">
      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
        <Sparkles className="h-6 w-6" />
      </span>
      <h3 className="mt-5 text-lg font-semibold">还没有行程</h3>
      <p className="mt-1.5 max-w-sm text-sm text-muted-foreground">
        告诉 AI 你的目的地、天数和偏好，几秒内就能拿到 3 套可对比的行程方案。
      </p>
      <Button asChild className="mt-6">
        <Link href="/trips/create">
          <PlusCircle className="h-4 w-4" />
          创建第一个行程
        </Link>
      </Button>
    </div>
  );
}
