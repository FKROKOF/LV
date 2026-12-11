"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ReceiptText } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getAvatarStyle } from "@/lib/avatars";
import { AvatarFace } from "@/components/ui/avatar-face";
import { cn } from "@/lib/utils";
import { formatRelativeTime } from "@/lib/format";

type Member = { id: string; name: string; avatarStyle: string };
type ExpenseItem = {
  id: string;
  amount: number;
  category: string;
  description: string;
  date: string;
  payerId: string;
  splitMembers: string[];
};
type Settlement = {
  balances: Record<string, number>;
  settlements: Array<{ fromId: string; toId: string; amount: number }>;
  totalAmount: number;
};

const CATEGORIES = ["餐饮", "交通", "住宿", "门票", "购物", "其他"] as const;
type Category = (typeof CATEGORIES)[number];

export function ExpensePanel({
  groupId,
  members,
  currentUserId,
}: {
  groupId: string;
  members: Member[];
  currentUserId: string;
}) {
  const [expenses, setExpenses] = useState<ExpenseItem[]>([]);
  const [settlement, setSettlement] = useState<Settlement>({
    balances: {},
    settlements: [],
    totalAmount: 0,
  });
  const [loading, setLoading] = useState(true);

  // 表单状态
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<Category>("餐饮");
  const [dateStr, setDateStr] = useState(() => {
    const d = new Date();
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  });
  const [payerId, setPayerId] = useState(currentUserId);
  const [split, setSplit] = useState<string[]>(members.map((m) => m.id));
  const [busy, setBusy] = useState(false);

  // 切换群成员列表时刷新默认平摊
  useEffect(() => {
    setSplit((prev) => {
      const ids = new Set(members.map((m) => m.id));
      const filtered = prev.filter((id) => ids.has(id));
      return filtered.length === 0 ? members.map((m) => m.id) : filtered;
    });
  }, [members]);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch(
        `/api/companions/groups/${groupId}/expenses`,
      );
      if (!response.ok) throw new Error("加载失败");
      const data = await response.json();
      setExpenses(data.expenses ?? []);
      setSettlement(
        data.settlement ?? { balances: {}, settlements: [], totalAmount: 0 },
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, [groupId]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      toast.info("请输入正确的金额");
      return;
    }
    if (!payerId) {
      toast.info("请选择付款人");
      return;
    }
    if (split.length === 0) {
      toast.info("至少选一个参与平摊的人");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch(
        `/api/companions/groups/${groupId}/expenses`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            amount: numAmount,
            category,
            description,
            date: dateStr,
            payerId,
            splitMembers: split,
          }),
        },
      );
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "记账失败");
      setAmount("");
      setDescription("");
      await refresh();
      toast.success("记账成功");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "记账失败");
    } finally {
      setBusy(false);
    }
  }

  function toggleSplit(id: string) {
    setSplit((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  const memberMap = useMemo(
    () => new Map(members.map((m) => [m.id, m])),
    [members],
  );

  return (
    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4">
      {/* 记一笔表单 */}
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-border/60 bg-card p-4 shadow-[0_12px_30px_-24px_hsl(222_26%_17%/0.45)]"
      >
        <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground/70">
          记一笔
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Input
            type="number"
            step="0.01"
            min="0"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="金额"
            className="h-10 rounded-xl border-border/70 bg-card text-sm shadow-none"
          />
          <Input
            type="date"
            value={dateStr}
            onChange={(e) => setDateStr(e.target.value)}
            className="h-10 rounded-xl border-border/70 bg-card text-sm shadow-none"
          />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as Category)}
            className="h-10 rounded-xl border border-border/70 bg-card px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select
            value={payerId}
            onChange={(e) => setPayerId(e.target.value)}
            className="h-10 rounded-xl border border-border/70 bg-card px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
          >
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} 付款
              </option>
            ))}
          </select>
          <Input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="消费项目（选填）"
            className="col-span-2 h-10 rounded-xl border-border/70 bg-card text-sm shadow-none"
          />
        </div>

        {/* 平摊成员 */}
        <div className="mt-3">
          <p className="mb-1.5 text-[11px] font-medium text-muted-foreground/80">
            参与平摊成员（{split.length}/{members.length}）
          </p>
          <div className="flex flex-wrap gap-1.5">
            {members.map((m) => {
              const selected = split.includes(m.id);
              const avatar = getAvatarStyle(m.avatarStyle);
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => toggleSplit(m.id)}
                  className={cn(
                    "flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors",
                    selected
                      ? "border-primary/40 bg-primary/10 text-primary"
                      : "border-border/70 bg-card text-muted-foreground hover:border-primary/30",
                  )}
                >
                  <span className={cn("flex h-5 w-5 items-center justify-center rounded-full text-[10px]", avatar.gradient)}>
                    <AvatarFace avatar={avatar} />
                  </span>
                  {m.name}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between gap-3">
          <span className="text-[11px] text-muted-foreground">
            预计每人分摊：¥
            {split.length > 0 && amount
              ? (Number(amount) / split.length).toFixed(2)
              : "0.00"}
          </span>
          <Button type="submit" disabled={busy} className="h-9 rounded-xl px-4">
            {busy ? "记账中" : "确认记账"}
          </Button>
        </div>
      </form>

      {/* 结算 */}
      {settlement.settlements.length > 0 || expenses.length > 0 ? (
        <div className="rounded-2xl border border-[hsl(var(--lavender))]/30 bg-[hsl(var(--lavender))]/12 p-4">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-[hsl(var(--lavender))]/80">
              结算建议
            </p>
            <span className="text-[11px] text-muted-foreground">
              已记 ¥{settlement.totalAmount.toFixed(2)}
            </span>
          </div>
          {settlement.settlements.length === 0 ? (
            <p className="mt-2 text-xs text-muted-foreground">
              目前大家的账都很平，还没人需要给钱 🎉
            </p>
          ) : (
            <ul className="mt-2 space-y-1.5">
              {settlement.settlements.map((s, i) => {
                const from = memberMap.get(s.fromId);
                const to = memberMap.get(s.toId);
                return (
                  <li
                    key={i}
                    className="flex items-center gap-2 text-[12px]"
                  >
                    <span className="font-medium text-foreground">
                      {from?.name ?? "某人"}
                    </span>
                    <span className="text-muted-foreground">→</span>
                    <span className="font-medium text-foreground">
                      {to?.name ?? "某人"}
                    </span>
                    <span className="ml-auto font-medium text-[hsl(var(--coral))]">
                      ¥{s.amount.toFixed(2)}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ) : null}

      {/* 流水 */}
      <div className="space-y-2">
        <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground/70">
          记账流水
        </p>
        {loading ? (
          <div className="rounded-2xl border border-dashed border-border/60 bg-card/50 px-6 py-8 text-center text-[11px] text-muted-foreground">
            加载中…
          </div>
        ) : expenses.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border/60 bg-card/50 px-6 py-8 text-center text-[11px] text-muted-foreground">
            还没有流水，上面记一笔试试
          </div>
        ) : (
          expenses.map((exp) => {
            const payer = memberMap.get(exp.payerId);
            const splitCount = exp.splitMembers.length || 1;
            return (
              <div
                key={exp.id}
                className="flex items-center gap-3 rounded-2xl border border-border/60 bg-card p-3"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[hsl(var(--lavender))]/16 text-[hsl(var(--lavender))]">
                  <ReceiptText className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-foreground">
                    {exp.description || exp.category}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                    {payer?.name ?? "某人"} 付款 · {exp.category} · 分 {splitCount} 人
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-semibold tabular-nums text-foreground">
                    ¥{exp.amount.toFixed(2)}
                  </p>
                  <p className="mt-0.5 text-[10px] text-muted-foreground">
                    {formatRelativeTime(exp.date)}
                  </p>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
