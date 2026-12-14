"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Loader2, ShieldQuestion } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const fieldClass =
  "h-auto rounded-xl border-gray-200 bg-white px-3 py-2.5 text-sm text-gray-900 placeholder:text-gray-400 transition-all focus:border-transparent focus:outline-none focus:ring-2 focus:ring-gray-900 focus-visible:border-transparent focus-visible:ring-2 focus-visible:ring-gray-900";

export function RegisterForm() {
  const router = useRouter();
  const [nickname, setNickname] = useState("");
  const [account, setAccount] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [showSecurity, setShowSecurity] = useState(false);
  const [questionPreset, setQuestionPreset] = useState("");
  const [questionCustom, setQuestionCustom] = useState("");
  const [securityAnswer, setSecurityAnswer] = useState("");

  const SECURITY_QUESTIONS = [
    "你最喜欢的城市？",
    "你童年最难忘的玩伴名字？",
    "你养过的第一只宠物叫什么？",
    "你母亲的生日是？",
    "你的梦想职业是？",
  ];

  const currentQuestion =
    questionPreset === "__custom__" ? questionCustom.trim() : questionPreset;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = account.trim();

    if (!trimmed) {
      setError("请输入手机号或邮箱");
      return;
    }
    if (password.length < 6) {
      setError("密码至少 6 位");
      return;
    }
    if (password !== confirm) {
      setError("两次输入的密码不一致");
      return;
    }

    const secQ = showSecurity ? currentQuestion : "";
    const secA = showSecurity ? securityAnswer.trim() : "";
    if (showSecurity) {
      if (!secQ || !secA) {
        setError("请同时填写私密问题和答案，或收起该区域");
        return;
      }
      if (secA.length < 2) {
        setError("私密答案至少 2 位");
        return;
      }
    }

    setLoading(true);
    setError(null);

    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          account: trimmed,
          password,
          nickname: nickname.trim(),
          securityQuestion: showSecurity ? secQ : undefined,
          securityAnswer: showSecurity ? secA : undefined,
        }),
      });
      const data = (await response.json().catch(() => null)) as {
        error?: string;
      } | null;

      if (!response.ok) {
        throw new Error(data?.error ?? "注册失败，请稍后重试");
      }

      const result = await signIn("credentials", {
        account: trimmed,
        password,
        redirect: false,
      });

      if (!result || result.error) {
        toast.success("注册成功，请登录");
        router.replace("/login");
        return;
      }

      toast.success("注册成功，正在进入工作台…");
      router.replace("/dashboard");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "注册失败，请稍后重试");
      setLoading(false);
    }
  }

  return (
    <Card className="w-full rounded-2xl border-0 bg-white p-4 shadow-2xl sm:rounded-3xl sm:p-6">
      <div className="flex flex-col gap-4">
        <div className="space-y-1">
          <h2 className="text-xl font-semibold tracking-tight text-black sm:text-2xl">
            创建账号 🧳
          </h2>
          <p className="text-sm text-gray-500">用手机号或邮箱注册，开始规划你的旅程</p>
        </div>

        <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
          <div className="space-y-2">
            <Label htmlFor="nickname" className="text-sm font-medium text-black">
              昵称（选填）
            </Label>
            <Input
              id="nickname"
              name="nickname"
              autoComplete="nickname"
              placeholder="怎么称呼你"
              maxLength={20}
              value={nickname}
              onChange={(event) => setNickname(event.target.value)}
              disabled={loading}
              className={fieldClass}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="account" className="text-sm font-medium text-black">
              手机号 / 邮箱
            </Label>
            <Input
              id="account"
              name="account"
              autoComplete="username"
              placeholder="手机号或 you@example.com"
              value={account}
              onChange={(event) => setAccount(event.target.value)}
              disabled={loading}
              className={fieldClass}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="password" className="text-sm font-medium text-black">
              密码
            </Label>
            <div className="relative">
              <Input
                id="password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                placeholder="至少 6 位"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                disabled={loading}
                className={`${fieldClass} pr-10`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                disabled={loading}
                aria-label={showPassword ? "隐藏密码" : "显示密码"}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 transition-colors hover:text-gray-900 disabled:opacity-50"
              >
                {showPassword ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="confirm" className="text-sm font-medium text-black">
              确认密码
            </Label>
            <div className="relative">
              <Input
                id="confirm"
                name="confirm"
                type={showConfirm ? "text" : "password"}
                autoComplete="new-password"
                placeholder="再次输入密码"
                value={confirm}
                onChange={(event) => setConfirm(event.target.value)}
                disabled={loading}
                className={`${fieldClass} pr-10`}
              />
              <button
                type="button"
                onClick={() => setShowConfirm((v) => !v)}
                disabled={loading}
                aria-label={showConfirm ? "隐藏密码" : "显示密码"}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 transition-colors hover:text-gray-900 disabled:opacity-50"
              >
                {showConfirm ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {/* 可选：密码找回问题 */}
          <div className="rounded-2xl border border-dashed border-gray-200 bg-gray-50 px-3 py-3">
            <button
              type="button"
              onClick={() => setShowSecurity((v) => !v)}
              className="flex w-full items-center gap-2 text-sm text-gray-600 transition-colors hover:text-gray-900"
            >
              <ShieldQuestion className="h-4 w-4" />
              <span className="flex-1 text-left">可选 · 设置密码找回问题</span>
              <span className="text-xs text-gray-400">{showSecurity ? "收起" : "展开"}</span>
            </button>

            {showSecurity && (
              <div className="mt-3 space-y-3">
                <p className="text-xs leading-relaxed text-gray-500">
                  忘记密码时可通过回答此问题来重置。问题和答案区分大小写以外的格式差异，建议填写便于记忆的内容。
                </p>
                <div className="space-y-1.5">
                  <Label htmlFor="security-question">私密问题</Label>
                  <select
                    id="security-question"
                    value={questionPreset}
                    onChange={(event) => setQuestionPreset(event.target.value)}
                    disabled={loading}
                    className="flex h-10 w-full items-center justify-between rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 transition focus:border-transparent focus:outline-none focus:ring-2 focus:ring-gray-900 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <option value="">选择一个预设问题</option>
                    {SECURITY_QUESTIONS.map((q) => (
                      <option key={q} value={q}>
                        {q}
                      </option>
                    ))}
                    <option value="__custom__">自定义问题…</option>
                  </select>
                  {questionPreset === "__custom__" && (
                    <Input
                      placeholder="请输入你的私密问题"
                      value={questionCustom}
                      onChange={(event) => setQuestionCustom(event.target.value)}
                      disabled={loading}
                      className={fieldClass}
                      maxLength={60}
                    />
                  )}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="security-answer">私密答案</Label>
                  <Input
                    id="security-answer"
                    placeholder="至少 2 位"
                    value={securityAnswer}
                    onChange={(event) => setSecurityAnswer(event.target.value)}
                    disabled={loading}
                    className={fieldClass}
                    maxLength={40}
                  />
                </div>
              </div>
            )}
          </div>

          {error ? (
            <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-600">
              {error}
            </p>
          ) : null}

          <Button
            type="submit"
            className="h-auto w-full rounded-2xl bg-black px-4 py-3 text-sm font-semibold text-white shadow-none transition-colors hover:bg-gray-800 focus-visible:ring-gray-900/30 disabled:opacity-60"
            disabled={loading}
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                正在注册…
              </>
            ) : (
              "注册并登录"
            )}
          </Button>
        </form>

        <p className="text-center text-sm text-gray-500">
          已有账号？
          <Link
            href="/login"
            className="ml-1 font-medium text-gray-900 transition-opacity hover:underline hover:opacity-70"
          >
            返回登录
          </Link>
        </p>
      </div>
    </Card>
  );
}
