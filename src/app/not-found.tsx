import Link from "next/link";
import { Compass } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-secondary/60 px-4">
      <div className="w-full max-w-md rounded-2xl border bg-background p-7 text-center shadow-sm">
        <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-primary/10 text-primary">
          <Compass className="h-5 w-5" />
        </span>
        <h1 className="mt-4 text-lg font-semibold">找不到这个页面</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          页面可能已被删除，或链接地址有误。回到行程列表继续规划吧。
        </p>
        <Button asChild className="mt-6">
          <Link href="/dashboard">返回行程列表</Link>
        </Button>
      </div>
    </div>
  );
}
