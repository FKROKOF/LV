"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import {
  Camera,
  ChevronRight,
  Flag,
  Info,
  Loader2,
  LogOut,
  MapPin,
  Palette,
  Pencil,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { AvatarPicker } from "@/components/layout/avatar-picker";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const NICKNAME_MAX = 20;
const BIO_MAX = 80;

type ProfileStats = {
  cities: number;
  photos: number;
  trips: number;
};

function MenuRow({
  icon: Icon,
  title,
  description,
  href,
  onClick,
}: {
  icon: typeof Palette;
  title: string;
  description: string;
  href?: string;
  onClick?: () => void;
}) {
  const content = (
    <>
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
        <Icon className="h-[18px] w-[18px]" />
      </span>
      <span className="min-w-0 flex-1 text-left">
        <span className="block text-sm font-medium">{title}</span>
        <span className="mt-0.5 block truncate text-xs text-muted-foreground">
          {description}
        </span>
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/60" />
    </>
  );

  const className =
    "flex w-full items-center gap-3 px-5 py-4 text-left transition-colors duration-200 hover:bg-accent/40";

  if (href) {
    return (
      <Link href={href} className={className}>
        {content}
      </Link>
    );
  }
  return (
    <button type="button" onClick={onClick} className={className}>
      {content}
    </button>
  );
}

function maskContact(type: "email" | "phone", value: string): string {
  if (!value) return "";
  if (type === "phone") {
    return value.replace(/^(\d{3})\d{4}(\d{4})$/, "$1****$2");
  }
  const at = value.indexOf("@");
  if (at <= 0) return value;
  const name = value.slice(0, at);
  const domain = value.slice(at);
  const head = name.slice(0, Math.min(2, name.length));
  return `${head}${"*".repeat(Math.max(1, name.length - head.length))}${domain}`;
}

function SecurityRow({
  label,
  value,
  bound,
  onClick,
}: {
  label: string;
  value: string;
  bound: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center justify-between gap-3 py-3.5 text-left transition-colors hover:text-primary"
    >
      <span className="text-sm">{label}</span>
      <span className="flex items-center gap-1.5">
        <span className="text-xs text-muted-foreground">
          {bound ? value : "未绑定"}
        </span>
        <span
          className={cn(
            "rounded-full px-2 py-0.5 text-[10px]",
            bound
              ? "bg-primary/10 text-primary"
              : "border border-border/70 bg-secondary/70 text-muted-foreground",
          )}
        >
          {bound ? "已绑定" : "去绑定"}
        </span>
        <ChevronRight className="h-4 w-4 text-muted-foreground/60" />
      </span>
    </button>
  );
}

export function ProfileView({
  nickname,
  bio,
  account,
  avatarStyle,
  contactEmail,
  contactPhone,
  stats,
  version,
}: {
  nickname: string;
  bio: string;
  account: string;
  avatarStyle: string;
  contactEmail: string;
  contactPhone: string;
  stats: ProfileStats;
  version: string;
}) {
  const router = useRouter();
  const [name, setName] = useState(nickname);
  const [signature, setSignature] = useState(bio);

  const [editOpen, setEditOpen] = useState(false);
  const [draftName, setDraftName] = useState(nickname);
  const [draftBio, setDraftBio] = useState(bio);
  const [saving, setSaving] = useState(false);

  const [securityOpen, setSecurityOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);

  const [boundEmail, setBoundEmail] = useState(contactEmail);
  const [boundPhone, setBoundPhone] = useState(contactPhone);
  const [contactType, setContactType] = useState<"email" | "phone" | null>(null);
  const [contactDraft, setContactDraft] = useState("");
  const [contactSaving, setContactSaving] = useState(false);
  const [contactError, setContactError] = useState<string | null>(null);

  const [changePwdOpen, setChangePwdOpen] = useState(false);
  const [currentPwd, setCurrentPwd] = useState("");
  const [newPwd, setNewPwd] = useState("");
  const [confirmPwd, setConfirmPwd] = useState("");
  const [changingPwd, setChangingPwd] = useState(false);
  const [changePwdError, setChangePwdError] = useState<string | null>(null);

  const displayName = name.trim() || account;

  const statItems: {
    icon: typeof MapPin;
    value: number;
    label: string;
    hint?: string;
    onClick: () => void;
  }[] = [
    {
      icon: MapPin,
      value: stats.cities,
      label: "去过的城市",
      onClick: () => router.push("/footprints?view=map"),
    },
    {
      icon: Camera,
      value: stats.photos,
      label: "打卡照片",
      hint: "查看照片墙",
      onClick: () => router.push("/footprints?view=gallery"),
    },
    {
      icon: Flag,
      value: stats.trips,
      label: "完成的行程",
      onClick: () => router.push("/dashboard?status=completed"),
    },
  ];

  function openEdit() {
    setDraftName(name);
    setDraftBio(signature);
    setEditOpen(true);
  }

  async function handleSave() {
    if (saving) return;
    setSaving(true);
    try {
      const response = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nickname: draftName, bio: draftBio }),
      });
      const data = (await response.json().catch(() => null)) as
        | { nickname: string | null; bio: string | null; error?: string }
        | null;
      if (!response.ok) {
        throw new Error(data?.error ?? "保存失败，请稍后重试");
      }

      setName(data?.nickname ?? "");
      setSignature(data?.bio ?? "");
      toast.success("个人资料已更新");
      setEditOpen(false);
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "保存失败，请稍后重试");
    } finally {
      setSaving(false);
    }
  }

  function openContact(type: "email" | "phone") {
    setContactType(type);
    setContactDraft(type === "email" ? boundEmail : boundPhone);
    setContactError(null);
    setSecurityOpen(false);
  }

  async function submitContact(value: string) {
    if (!contactType || contactSaving) return;
    setContactError(null);
    setContactSaving(true);
    try {
      const response = await fetch("/api/user/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: contactType, value }),
      });
      const data = (await response.json().catch(() => null)) as
        | { ok?: boolean; value?: string | null; error?: string }
        | null;
      if (!response.ok || !data?.ok) {
        throw new Error(data?.error ?? "保存失败，请稍后重试");
      }

      const nextValue = data.value ?? "";
      if (contactType === "email") setBoundEmail(nextValue);
      else setBoundPhone(nextValue);

      toast.success(
        nextValue
          ? `${contactType === "email" ? "邮箱" : "手机号"}已绑定`
          : "已解除绑定",
      );
      setContactType(null);
      router.refresh();
    } catch (error) {
      setContactError(
        error instanceof Error ? error.message : "保存失败，请稍后重试",
      );
    } finally {
      setContactSaving(false);
    }
  }

  function openChangePassword() {
    setCurrentPwd("");
    setNewPwd("");
    setConfirmPwd("");
    setChangePwdError(null);
    setSecurityOpen(false);
    setChangePwdOpen(true);
  }

  async function handleChangePassword() {
    if (changingPwd) return;
    setChangePwdError(null);

    if (!currentPwd || !newPwd || !confirmPwd) {
      setChangePwdError("请完整填写当前密码、新密码与确认密码");
      return;
    }
    if (newPwd.length < 6) {
      setChangePwdError("新密码至少 6 位");
      return;
    }
    if (newPwd !== confirmPwd) {
      setChangePwdError("两次输入的新密码不一致");
      return;
    }
    if (currentPwd === newPwd) {
      setChangePwdError("新密码不能与当前密码相同");
      return;
    }

    setChangingPwd(true);
    try {
      const response = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword: currentPwd,
          newPassword: newPwd,
        }),
      });
      const data = (await response.json().catch(() => null)) as
        | { ok?: boolean; error?: string }
        | null;
      if (!response.ok || !data?.ok) {
        throw new Error(data?.error ?? "修改失败，请稍后重试");
      }

      toast.success("密码已更新，下次登录请使用新密码");
      setChangePwdOpen(false);
    } catch (error) {
      setChangePwdError(error instanceof Error ? error.message : "修改失败，请稍后重试");
    } finally {
      setChangingPwd(false);
    }
  }

  return (
    <div className="pb-4">
      {/* 区块一：个人信息 */}
      <Card className="border-white/60 bg-card/70 backdrop-blur-md">
        <CardContent className="p-5 sm:p-6">
          <div className="flex items-start gap-4">
            <AvatarPicker avatarStyle={avatarStyle} size="lg" />
            <div className="min-w-0 flex-1 pt-1">
              <p className="truncate text-lg font-semibold tracking-tight">
                {displayName}
              </p>
              <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-muted-foreground">
                {signature || "还没有个性签名，写下此刻的旅行心情吧"}
              </p>
              <p className="mt-2 text-[11px] text-muted-foreground/70">
                {account} · 点击头像可换风格
              </p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={openEdit}
              aria-label="编辑个人资料"
              className="shrink-0 rounded-full text-muted-foreground hover:text-foreground"
            >
              <Pencil className="h-4 w-4" />
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* 区块二：旅行足迹数据看板 */}
      <div className="mt-4 grid grid-cols-3 gap-3">
        {statItems.map((item) => {
          const Icon = item.icon;
          const content = (
            <>
              <Icon className="h-4 w-4 text-primary" />
              <span className="text-xl font-semibold tabular-nums">
                {item.value}
              </span>
              <span className="text-[11px] text-muted-foreground">
                {item.label}
              </span>
              {item.hint ? (
                <span className="text-[10px] text-primary/80">{item.hint}</span>
              ) : null}
            </>
          );

          return (
            <Card
              key={item.label}
              className="border-white/60 bg-card/70 backdrop-blur-md"
            >
              <button
                type="button"
                onClick={item.onClick}
                aria-label={`查看${item.label}`}
                className="flex w-full cursor-pointer flex-col items-center gap-1 px-2 py-4 transition-all duration-200 hover:bg-slate-100/70 hover:shadow-sm active:scale-[0.98]"
              >
                {content}
              </button>
            </Card>
          );
        })}
      </div>

      {/* 区块三：功能列表 */}
      <Card className="mt-4 overflow-hidden border-white/60 bg-card/70 backdrop-blur-md">
        <MenuRow
          icon={Palette}
          title="个性化装扮"
          description="四季主题与行程展示方式"
          href="/preferences"
        />
        <div className="mx-5 h-px bg-border/50" />
        <MenuRow
          icon={ShieldCheck}
          title="账号与安全"
          description="密码、邮箱与手机号管理"
          onClick={() => setSecurityOpen(true)}
        />
        <div className="mx-5 h-px bg-border/50" />
        <MenuRow
          icon={Info}
          title="关于 Bovue"
          description={`版本 ${version} · 创作初衷与目标`}
          onClick={() => setAboutOpen(true)}
        />
      </Card>

      <Button
        type="button"
        variant="ghost"
        onClick={() => setLogoutOpen(true)}
        className="mt-4 h-12 w-full rounded-2xl border border-destructive/20 bg-destructive/5 text-destructive transition-colors hover:bg-destructive/10 hover:text-destructive"
      >
        <LogOut className="h-4 w-4" />
        退出登录
      </Button>

      {/* 编辑资料 */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>编辑个人资料</DialogTitle>
            <DialogDescription>
              昵称会显示在「我的」页与侧边栏，留空则显示账号。
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="profile-nickname" className="text-sm font-medium">
                  昵称
                </label>
                <span className="text-[11px] text-muted-foreground">
                  {Array.from(draftName).length}/{NICKNAME_MAX}
                </span>
              </div>
              <Input
                id="profile-nickname"
                value={draftName}
                onChange={(event) => setDraftName(event.target.value)}
                placeholder="例如：阿禾"
                maxLength={NICKNAME_MAX}
                className="h-11 rounded-xl"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="profile-bio" className="text-sm font-medium">
                  个性签名
                </label>
                <span className="text-[11px] text-muted-foreground">
                  {Array.from(draftBio).length}/{BIO_MAX}
                </span>
              </div>
              <Textarea
                id="profile-bio"
                value={draftBio}
                onChange={(event) => setDraftBio(event.target.value)}
                placeholder="一句话介绍你的旅行方式"
                maxLength={BIO_MAX}
                rows={3}
                className="resize-none rounded-xl"
              />
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setEditOpen(false)}
              disabled={saving}
            >
              取消
            </Button>
            <Button type="button" onClick={() => void handleSave()} disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              保存
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 账号与安全 */}
      <Dialog open={securityOpen} onOpenChange={setSecurityOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>账号与安全</DialogTitle>
            <DialogDescription>当前账号：{account}</DialogDescription>
          </DialogHeader>
          <div className="divide-y divide-border/50">
            <button
              type="button"
              onClick={openChangePassword}
              className="flex w-full items-center justify-between gap-3 py-3.5 text-left transition-colors hover:text-primary"
            >
              <span className="text-sm">修改登录密码</span>
              <span className="flex items-center gap-1.5">
                <span className="text-xs text-muted-foreground">定期更新更安心</span>
                <ChevronRight className="h-4 w-4 text-muted-foreground/60" />
              </span>
            </button>
            <SecurityRow
              label="绑定邮箱"
              bound={Boolean(boundEmail)}
              value={maskContact("email", boundEmail)}
              onClick={() => openContact("email")}
            />
            <SecurityRow
              label="绑定手机号"
              bound={Boolean(boundPhone)}
              value={maskContact("phone", boundPhone)}
              onClick={() => openContact("phone")}
            />
          </div>
        </DialogContent>
      </Dialog>

      {/* 绑定邮箱 / 手机号（本地测试流程，不发验证码） */}
      <Dialog
        open={contactType !== null}
        onOpenChange={(open) => {
          if (!open && !contactSaving) setContactType(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {contactType === "phone" ? "绑定手机号" : "绑定邮箱"}
            </DialogTitle>
            <DialogDescription>
              测试模式：不会发送验证短信或邮件，填写后只保存在你的账号资料里，
              不影响现在的登录方式。
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="contact-input">
                {contactType === "phone" ? "手机号" : "邮箱"}
              </Label>
              <Input
                id="contact-input"
                type={contactType === "phone" ? "tel" : "email"}
                inputMode={contactType === "phone" ? "numeric" : "email"}
                placeholder={
                  contactType === "phone" ? "11 位大陆手机号" : "name@example.com"
                }
                value={contactDraft}
                onChange={(event) => setContactDraft(event.target.value)}
                disabled={contactSaving}
                maxLength={contactType === "phone" ? 11 : 64}
                className="h-11 rounded-xl"
              />
            </div>

            {contactError ? (
              <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {contactError}
              </p>
            ) : null}
          </div>

          <DialogFooter className="gap-2 sm:justify-between">
            {contactType === "email" && boundEmail ? (
              <Button
                type="button"
                variant="ghost"
                className="text-destructive hover:text-destructive"
                onClick={() => void submitContact("")}
                disabled={contactSaving}
              >
                解除绑定
              </Button>
            ) : contactType === "phone" && boundPhone ? (
              <Button
                type="button"
                variant="ghost"
                className="text-destructive hover:text-destructive"
                onClick={() => void submitContact("")}
                disabled={contactSaving}
              >
                解除绑定
              </Button>
            ) : (
              <span />
            )}
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setContactType(null)}
                disabled={contactSaving}
              >
                取消
              </Button>
              <Button
                type="button"
                onClick={() => void submitContact(contactDraft)}
                disabled={contactSaving || !contactDraft.trim()}
              >
                {contactSaving ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    保存中…
                  </>
                ) : (
                  "保存"
                )}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 修改登录密码 */}
      <Dialog open={changePwdOpen} onOpenChange={(open) => !changingPwd && setChangePwdOpen(open)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>修改登录密码</DialogTitle>
            <DialogDescription>为了账号安全，请先输入当前密码，再设置新密码。</DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="current-password">当前密码</Label>
              <Input
                id="current-password"
                type="password"
                autoComplete="current-password"
                placeholder="请输入当前密码"
                value={currentPwd}
                onChange={(event) => setCurrentPwd(event.target.value)}
                disabled={changingPwd}
                className="h-11 rounded-xl"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="new-password">新密码</Label>
              <Input
                id="new-password"
                type="password"
                autoComplete="new-password"
                placeholder="至少 6 位"
                value={newPwd}
                onChange={(event) => setNewPwd(event.target.value)}
                disabled={changingPwd}
                className="h-11 rounded-xl"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="confirm-password">确认新密码</Label>
              <Input
                id="confirm-password"
                type="password"
                autoComplete="new-password"
                placeholder="再次输入新密码"
                value={confirmPwd}
                onChange={(event) => setConfirmPwd(event.target.value)}
                disabled={changingPwd}
                className="h-11 rounded-xl"
              />
            </div>

            {changePwdError ? (
              <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {changePwdError}
              </p>
            ) : null}
          </div>

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setChangePwdOpen(false)}
              disabled={changingPwd}
            >
              取消
            </Button>
            <Button
              type="button"
              onClick={() => void handleChangePassword()}
              disabled={changingPwd}
            >
              {changingPwd ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  正在保存…
                </>
              ) : (
                "确认修改"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 关于 */}
      <Dialog open={aboutOpen} onOpenChange={setAboutOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>关于 Bovue</DialogTitle>
            <DialogDescription>把每一次出发，都收进温柔的时光里。</DialogDescription>
          </DialogHeader>
          <div className="divide-y divide-border/50 text-sm">
            <div className="flex items-center justify-between py-3">
              <span className="text-muted-foreground">版本</span>
              <span className="font-medium">v{version}</span>
            </div>
            <div className="flex items-center justify-between py-3">
              <span className="text-muted-foreground">开源地址</span>
              <span className="font-medium">AtomGit</span>
            </div>
            <div className="space-y-1.5 py-3">
              <p className="text-muted-foreground">创作初衷</p>
              <p className="text-sm leading-relaxed">
                旅行规划不该被攻略和表格淹没。我们希望把行程、地图、票根与花费
                收拢进一个温柔的空间，让出发更轻松，让回忆有处安放。
              </p>
            </div>
            <div className="space-y-1.5 py-3">
              <p className="text-muted-foreground">目标</p>
              <p className="text-sm leading-relaxed">
                做一款克制、耐用、有温度的旅行伙伴，陪你把每一次远行，
                都好好收进时光里。
              </p>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* 退出登录二次确认 */}
      <Dialog open={logoutOpen} onOpenChange={setLogoutOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>退出登录？</DialogTitle>
            <DialogDescription>
              退出后需要重新登录，才能继续查看行程、票根与记账数据。
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setLogoutOpen(false)}
            >
              取消
            </Button>
            <Button
              type="button"
              variant="destructive"
              className="gap-1.5"
              onClick={() => {
                setLogoutOpen(false);
                void signOut({ callbackUrl: "/login" });
              }}
            >
              <LogOut className="h-4 w-4" />
              退出登录
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
