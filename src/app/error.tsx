"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, Home, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[app-error]", error);
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-secondary/60 px-4">
      <div className="w-full max-w-md rounded-2xl border bg-background p-7 text-center shadow-sm">
        <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-amber-50 text-amber-600">
          <AlertTriangle className="h-5 w-5" />
        </span>
        <h1 className="mt-4 text-lg font-semibold">页面出了点问题</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          可能是网络波动或服务暂时不可用，你的行程数据不会丢失。可以重试一次，或返回行程列表。
        </p>
        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Button type="button" onClick={reset}>
            <RotateCcw className="h-4 w-4" />
            重试
          </Button>
          <Button asChild variant="outline">
            <Link href="/dashboard">
              <Home className="h-4 w-4" />
              返回行程列表
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
