"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const DEMO_ACCOUNT = "13800138000";
const DEMO_PASSWORD = "123456";
const SHOW_DEMO_ACCOUNT = process.env.NODE_ENV === "development";

export function LoginForm({ callbackUrl }: { callbackUrl: string }) {
  const router = useRouter();
  const [account, setAccount] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!account.trim() || !password) {
      setError("请填写账号和密码");
      return;
    }

    setLoading(true);
    setError(null);

    const result = await signIn("credentials", {
      account: account.trim(),
      password,
      redirect: false,
    });

    if (result?.status === 429) {
      setLoading(false);
      setError("登录尝试过于频繁，请稍后再试");
      return;
    }

    if (!result || result.error) {
      setLoading(false);
      setError("账号或密码不正确，请重试");
      return;
    }

    toast.success("登录成功，正在进入工作台…");
    router.replace(callbackUrl || "/dashboard");
    router.refresh();
  }

  function fillDemoAccount() {
    setAccount(DEMO_ACCOUNT);
    setPassword(DEMO_PASSWORD);
    setError(null);
  }

  return (
    <Card className="w-full max-w-sm border-none shadow-none sm:border sm:shadow-sm">
      <CardHeader className="space-y-1 px-0 sm:px-6">
        <div className="mb-4 flex items-center gap-2 lg:hidden">
          <span className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-xl bg-white ring-1 ring-border">
            <Image
              src="/brand/bovue-mark.png"
              alt="Bovue"
              width={36}
              height={36}
              priority
              className="h-full w-full object-contain"
            />
          </span>
          <span className="font-semibold">Bovue</span>
        </div>
        <CardTitle className="text-2xl">欢迎回来</CardTitle>
        <CardDescription>使用手机号或邮箱登录，继续你的旅程规划</CardDescription>
      </CardHeader>
      <CardContent className="px-0 sm:px-6">
        <form className="space-y-4" onSubmit={handleSubmit}>
          <div className="space-y-2">
            <Label htmlFor="account">手机号 / 邮箱</Label>
            <Input
              id="account"
              name="account"
              autoComplete="username"
              placeholder="手机号或 you@example.com"
              value={account}
              onChange={(event) => setAccount(event.target.value)}
              disabled={loading}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="password">密码</Label>
            <Input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              placeholder="请输入密码"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              disabled={loading}
            />
          </div>

          {error ? (
            <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          ) : null}

          <Button type="submit" className="w-full" size="lg" disabled={loading}>
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                正在登录…
              </>
            ) : (
              "登录"
            )}
          </Button>
        </form>

        <p className="mt-4 text-center text-sm text-muted-foreground">
          还没有账号？
          <Link
            href="/register"
            className="ml-1 font-medium text-primary hover:underline"
          >
            创建账号
          </Link>
        </p>

        {SHOW_DEMO_ACCOUNT ? (
          <div className="mt-6 rounded-lg border border-dashed bg-muted/40 p-3 text-sm">
            <p className="font-medium">演示账号</p>
            <p className="mt-1 text-muted-foreground">
              手机号 {DEMO_ACCOUNT} / 邮箱 demo@trip.com，密码 {DEMO_PASSWORD}
            </p>
            <Button
              type="button"
              variant="link"
              className="mt-1 h-auto p-0 text-primary"
              onClick={fillDemoAccount}
            >
              一键填入
            </Button>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
