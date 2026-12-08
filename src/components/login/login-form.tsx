"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const DEMO_ACCOUNT = "13800138000";
const DEMO_PASSWORD = "123456";
const SHOW_DEMO_ACCOUNT = process.env.NODE_ENV === "development";

export function LoginForm({ callbackUrl }: { callbackUrl: string }) {
  const router = useRouter();
  const [account, setAccount] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotStep, setForgotStep] = useState<1 | 2 | 3>(1);
  const [forgotAccount, setForgotAccount] = useState("");
  const [forgotQuestion, setForgotQuestion] = useState("");
  const [forgotAnswer, setForgotAnswer] = useState("");
  const [forgotNewPwd, setForgotNewPwd] = useState("");
  const [forgotConfirmPwd, setForgotConfirmPwd] = useState("");
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotError, setForgotError] = useState<string | null>(null);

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

  function openForgot() {
    setForgotAccount(account.trim());
    setForgotStep(1);
    setForgotQuestion("");
    setForgotAnswer("");
    setForgotNewPwd("");
    setForgotConfirmPwd("");
    setForgotError(null);
    setForgotOpen(true);
  }

  async function handleForgotStep1() {
    if (!forgotAccount.trim()) {
      setForgotError("请输入手机号或邮箱");
      return;
    }
    setForgotLoading(true);
    setForgotError(null);
    try {
      const response = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ account: forgotAccount.trim() }),
      });
      const data = (await response.json().catch(() => null)) as
        | { question?: string; error?: string }
        | null;
      if (!response.ok || !data?.question) {
        throw new Error(data?.error ?? "请求失败，请稍后重试");
      }
      setForgotQuestion(data.question);
      setForgotStep(2);
    } catch (error) {
      setForgotError(error instanceof Error ? error.message : "请求失败");
    } finally {
      setForgotLoading(false);
    }
  }

  function goForgotStep2() {
    if (!forgotAnswer.trim()) {
      setForgotError("请输入私密答案");
      return;
    }
    setForgotError(null);
    setForgotStep(3);
  }

  async function handleForgotStep3() {
    setForgotError(null);
    if (!forgotNewPwd || !forgotConfirmPwd) {
      setForgotError("请填写新密码和确认密码");
      return;
    }
    if (forgotNewPwd.length < 6) {
      setForgotError("新密码至少 6 位");
      return;
    }
    if (forgotNewPwd !== forgotConfirmPwd) {
      setForgotError("两次输入的新密码不一致");
      return;
    }

    setForgotLoading(true);
    try {
      const response = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          account: forgotAccount.trim(),
          securityAnswer: forgotAnswer.trim(),
          newPassword: forgotNewPwd,
        }),
      });
      const data = (await response.json().catch(() => null)) as
        | { ok?: boolean; error?: string }
        | null;
      if (!response.ok || !data?.ok) {
        throw new Error(data?.error ?? "重置失败，请稍后重试");
      }

      toast.success("密码已重置，请用新密码登录");
      setForgotOpen(false);
      setPassword("");
    } catch (error) {
      setForgotError(error instanceof Error ? error.message : "重置失败");
    } finally {
      setForgotLoading(false);
    }
  }

  return (
    <>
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
            <div className="flex items-center justify-between">
              <Label htmlFor="password">密码</Label>
              <button
                type="button"
                onClick={openForgot}
                className="text-xs text-muted-foreground hover:text-primary hover:underline"
              >
                忘记密码？
              </button>
            </div>
            <div className="relative">
              <Input
                id="password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                placeholder="请输入密码"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                disabled={loading}
                className="pr-10"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                disabled={loading}
                aria-label={showPassword ? "隐藏密码" : "显示密码"}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground disabled:opacity-50"
              >
                {showPassword ? (
                  <Eye className="h-4 w-4" />
                ) : (
                  <EyeOff className="h-4 w-4" />
                )}
              </button>
            </div>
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

    {/* 忘记密码三步找回 */}
    <Dialog open={forgotOpen} onOpenChange={(open) => !forgotLoading && setForgotOpen(open)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>找回登录密码</DialogTitle>
          <DialogDescription>
            {forgotStep === 1 && "请输入注册时使用的手机号或邮箱"}
            {forgotStep === 2 && `请回答你的私密问题`}
            {forgotStep === 3 && "设置你的新密码"}
          </DialogDescription>
        </DialogHeader>

        {/* Step 1: 输入账号 */}
        {forgotStep === 1 && (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="forgot-account">手机号 / 邮箱</Label>
              <Input
                id="forgot-account"
                value={forgotAccount}
                onChange={(event) => setForgotAccount(event.target.value)}
                placeholder="手机号或 you@example.com"
                disabled={forgotLoading}
                className="h-11 rounded-xl"
                autoFocus
              />
            </div>
            {forgotError && (
              <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {forgotError}
              </p>
            )}
          </div>
        )}

        {/* Step 2: 显示问题 + 输入答案 */}
        {forgotStep === 2 && (
          <div className="space-y-4">
            <div className="rounded-xl bg-muted/50 p-4 text-sm">
              <p className="text-muted-foreground">你的私密问题</p>
              <p className="mt-1 font-medium">{forgotQuestion}</p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="forgot-answer">私密答案</Label>
              <Input
                id="forgot-answer"
                value={forgotAnswer}
                onChange={(event) => setForgotAnswer(event.target.value)}
                placeholder="请输入答案"
                disabled={forgotLoading}
                className="h-11 rounded-xl"
                autoFocus
              />
            </div>
            {forgotError && (
              <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {forgotError}
              </p>
            )}
          </div>
        )}

        {/* Step 3: 输入新密码 */}
        {forgotStep === 3 && (
          <div className="space-y-4">
            <div className="rounded-xl bg-muted/50 p-4 text-sm">
              <p className="text-muted-foreground">私密问题</p>
              <p className="mt-1 font-medium">{forgotQuestion}</p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="forgot-new-pwd">新密码</Label>
              <Input
                id="forgot-new-pwd"
                type="password"
                autoComplete="new-password"
                value={forgotNewPwd}
                onChange={(event) => setForgotNewPwd(event.target.value)}
                placeholder="至少 6 位"
                disabled={forgotLoading}
                className="h-11 rounded-xl"
                autoFocus
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="forgot-confirm-pwd">确认新密码</Label>
              <Input
                id="forgot-confirm-pwd"
                type="password"
                autoComplete="new-password"
                value={forgotConfirmPwd}
                onChange={(event) => setForgotConfirmPwd(event.target.value)}
                placeholder="再次输入新密码"
                disabled={forgotLoading}
                className="h-11 rounded-xl"
              />
            </div>
            {forgotError && (
              <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {forgotError}
              </p>
            )}
          </div>
        )}

        <DialogFooter className="gap-2">
          <Button
            type="button"
            variant="ghost"
            onClick={() => setForgotOpen(false)}
            disabled={forgotLoading}
          >
            取消
          </Button>
          {forgotStep === 1 && (
            <Button type="button" onClick={() => void handleForgotStep1()} disabled={forgotLoading}>
              {forgotLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              下一步
            </Button>
          )}
          {forgotStep === 2 && (
            <>
              <Button
                type="button"
                variant="ghost"
                onClick={() => { setForgotError(null); setForgotStep(1); }}
                disabled={forgotLoading}
              >
                上一步
              </Button>
              <Button type="button" onClick={goForgotStep2} disabled={forgotLoading}>
                下一步
              </Button>
            </>
          )}
          {forgotStep === 3 && (
            <>
              <Button
                type="button"
                variant="ghost"
                onClick={() => { setForgotError(null); setForgotStep(2); }}
                disabled={forgotLoading}
              >
                上一步
              </Button>
              <Button type="button" onClick={() => void handleForgotStep3()} disabled={forgotLoading}>
                {forgotLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                确认重置
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </>
  );
}
