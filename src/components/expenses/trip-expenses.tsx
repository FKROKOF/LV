"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { ChevronDown, Download, Loader2, Plus, Upload } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  EXPENSE_CATEGORIES,
  formatCurrency,
  summarizeExpenses,
  type ExpenseType,
} from "@/lib/expenses";
import {
  useExpenseBackup,
  type ExpenseBackupFormat,
} from "@/hooks/use-expense-backup";
import type { BackupExpense } from "@/lib/expense-backup";

export type ExpenseRecord = {
  id: string;
  type: string;
  title: string;
  amount: number;
  category: string;
  region: string;
  payer: string;
  date: string;
  note: string | null;
};

type FormState = {
  type: ExpenseType;
  amount: string;
  title: string;
  category: string;
  region: string;
  payer: string;
  date: string;
  note: string;
};

const SELECT_CLASS =
  "h-9 rounded-full border border-border/70 bg-card px-3 text-xs text-foreground outline-none transition-colors focus:border-primary/40 focus:ring-2 focus:ring-ring";

function Field({
  label,
  htmlFor,
  children,
  className,
}: {
  label: string;
  htmlFor: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <label
        htmlFor={htmlFor}
        className="text-[11px] font-medium text-muted-foreground"
      >
        {label}
      </label>
      {children}
    </div>
  );
}

function SummaryCard({
  label,
  value,
  hint,
  tone = "default",
}: {
  label: string;
  value: string;
  hint: string;
  tone?: "default" | "primary" | "danger" | "muted";
}) {
  return (
    <div className="rounded-2xl border border-border/60 bg-card/80 px-3 py-3">
      <p className="text-[10px] text-muted-foreground sm:text-[11px]">{label}</p>
      <p
        className={cn(
          "mt-1 truncate text-base font-bold tabular-nums sm:text-xl",
          tone === "primary" && "text-primary",
          tone === "danger" && "text-destructive",
          tone === "muted" && "text-muted-foreground",
        )}
      >
        {value}
      </p>
      <p className="mt-1 truncate text-[10px] text-muted-foreground">{hint}</p>
    </div>
  );
}

export function TripExpenses({
  tripId,
  tripTitle,
  expenses,
  headcount,
  budgetAmount,
  defaultRegion,
  defaultPayer,
  defaultDate,
}: {
  tripId: string;
  tripTitle: string;
  expenses: ExpenseRecord[];
  headcount: number;
  budgetAmount: number | null;
  defaultRegion: string;
  defaultPayer: string;
  defaultDate: string;
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const importInputRef = useRef<HTMLInputElement>(null);
  const { exporting, importing, exportBackup, importBackup } = useExpenseBackup();

  const [categoryFilter, setCategoryFilter] = useState("all");
  const [regionFilter, setRegionFilter] = useState("all");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [deleting, setDeleting] = useState<ExpenseRecord | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const emptyForm = (): FormState => ({
    type: "expense",
    amount: "",
    title: "",
    category: EXPENSE_CATEGORIES[0],
    region: defaultRegion,
    payer: defaultPayer,
    date: defaultDate,
    note: "",
  });

  const [form, setForm] = useState<FormState>(emptyForm);

  const regions = useMemo(
    () => Array.from(new Set(expenses.map((expense) => expense.region))).sort(),
    [expenses],
  );

  const filtered = useMemo(
    () =>
      expenses.filter(
        (expense) =>
          (categoryFilter === "all" || expense.category === categoryFilter) &&
          (regionFilter === "all" || expense.region === regionFilter),
      ),
    [expenses, categoryFilter, regionFilter],
  );

  const summary = useMemo(
    () => summarizeExpenses(expenses, headcount, budgetAmount),
    [expenses, headcount, budgetAmount],
  );

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function resetForm() {
    setEditingId(null);
    setForm(emptyForm());
  }

  function startEdit(expense: ExpenseRecord) {
    setEditingId(expense.id);
    setForm({
      type: expense.type === "refund" ? "refund" : "expense",
      amount: expense.amount.toFixed(2),
      title: expense.title,
      category: expense.category,
      region: expense.region,
      payer: expense.payer,
      date: expense.date.slice(0, 10),
      note: expense.note ?? "",
    });
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    const amount = Number(form.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      toast.error("请填写大于 0 的金额");
      return;
    }
    if (!form.title.trim()) {
      toast.error("请填写消费项目");
      return;
    }
    if (!form.region.trim()) {
      toast.error("请填写区域");
      return;
    }
    if (!form.payer.trim()) {
      toast.error("请填写付款人");
      return;
    }
    if (!form.date) {
      toast.error("请选择付款日期");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch(
        editingId
          ? `/api/trips/${tripId}/expenses/${editingId}`
          : `/api/trips/${tripId}/expenses`,
        {
          method: editingId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            type: form.type,
            amount,
            title: form.title.trim(),
            category: form.category,
            region: form.region.trim(),
            payer: form.payer.trim(),
            date: form.date,
            note: form.note.trim() || null,
          }),
        },
      );
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(data?.error ?? "记账保存失败");
      }

      toast.success(editingId ? "账目已更新" : "已记下这笔");
      resetForm();
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "记账保存失败");
    } finally {
      setSubmitting(false);
    }
  }

  async function confirmDelete() {
    if (!deleting || deletingBusy) return;
    setDeletingBusy(true);
    try {
      const response = await fetch(
        `/api/trips/${tripId}/expenses/${deleting.id}`,
        { method: "DELETE" },
      );
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(data?.error ?? "删除失败");
      }
      toast.success("账目已删除");
      if (editingId === deleting.id) resetForm();
      setDeleting(null);
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "删除失败");
    } finally {
      setDeletingBusy(false);
    }
  }

  function handleExport(format: ExpenseBackupFormat) {
    if (expenses.length === 0) {
      toast.info("当前行程还没有账目可导出");
      return;
    }

    const rows: BackupExpense[] = expenses.map((expense) => ({
      type: expense.type === "refund" ? "refund" : "expense",
      title: expense.title,
      amount: expense.amount,
      category: expense.category,
      region: expense.region,
      payer: expense.payer,
      date: expense.date,
      note: expense.note,
    }));

    void exportBackup(rows, { tripId, tripTitle }, format);
  }

  async function handleImportFile(file: File) {
    try {
      const result = await importBackup(tripId, file);
      if (!result) return;

      if (result.inserted === 0) {
        const first = result.errors[0];
        toast.error(
          first
            ? `第 ${first.row} 条：${first.error}`
            : "备份中没有可导入的账目",
        );
        return;
      }

      toast.success(
        result.skipped > 0
          ? `已导入 ${result.inserted} 笔，跳过 ${result.skipped} 笔`
          : `已导入 ${result.inserted} 笔`,
      );
      if (result.skipped > 0 && result.errors[0]) {
        toast.info(
          `首条问题：第 ${result.errors[0].row} 条 ${result.errors[0].error}`,
        );
      }
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "导入失败");
    } finally {
      if (importInputRef.current) {
        importInputRef.current.value = "";
      }
    }
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="section-title">旅行记账</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            净支出 = 支出合计 − 退款合计，人均按 {Math.max(1, headcount)} 人计算
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="gap-1.5"
                disabled={exporting !== null}
              >
                {exporting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                导出备份
                <ChevronDown className="h-3.5 w-3.5 opacity-60" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => handleExport("json")}>
                导出 JSON（完整备份）
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => handleExport("csv")}>
                导出 CSV（Excel 可读）
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <Button
            type="button"
            size="sm"
            variant="outline"
            className="gap-1.5"
            disabled={importing}
            onClick={() => importInputRef.current?.click()}
          >
            {importing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Upload className="h-3.5 w-3.5" />
            )}
            导入备份
          </Button>

          <Button
            type="button"
            size="sm"
            variant="outline"
            className="gap-1.5 lg:hidden"
            onClick={() =>
              formRef.current?.scrollIntoView({
                behavior: "smooth",
                block: "start",
              })
            }
          >
            <Plus className="h-3.5 w-3.5" />
            记一笔
          </Button>
        </div>
      </div>

      <input
        ref={importInputRef}
        type="file"
        accept=".json,.csv,application/json,text/csv"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void handleImportFile(file);
        }}
      />

      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <SummaryCard
          label="实际净支出"
          value={formatCurrency(summary.net)}
          hint={`支出 ${formatCurrency(summary.totalExpense)} · 退款 ${formatCurrency(summary.totalRefund)}`}
          tone="primary"
        />
        <SummaryCard
          label="人均花费"
          value={formatCurrency(summary.perPerson)}
          hint={`${Math.max(1, headcount)} 人同行`}
        />
        <SummaryCard
          label="预算剩余"
          value={
            summary.remaining == null
              ? "未设置"
              : formatCurrency(summary.remaining)
          }
          hint={
            summary.budget == null
              ? "行程未设置预算"
              : `预算 ${formatCurrency(summary.budget)}`
          }
          tone={
            summary.remaining == null
              ? "muted"
              : summary.remaining < 0
                ? "danger"
                : "default"
          }
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        <div className="surface-card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 px-4 py-3">
            <p className="text-sm font-medium">
              旅行流水
              <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                {filtered.length} 笔
              </span>
            </p>
            <div className="flex items-center gap-2">
              <select
                aria-label="按分类筛选"
                value={categoryFilter}
                onChange={(event) => setCategoryFilter(event.target.value)}
                className={SELECT_CLASS}
              >
                <option value="all">全部分类</option>
                {EXPENSE_CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
              <select
                aria-label="按区域筛选"
                value={regionFilter}
                onChange={(event) => setRegionFilter(event.target.value)}
                className={SELECT_CLASS}
              >
                <option value="all">全部区域</option>
                {regions.map((region) => (
                  <option key={region} value={region}>
                    {region}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="min-w-[120px]">日期 / 项目</TableHead>
                <TableHead className="min-w-[96px]">分类 / 区域</TableHead>
                <TableHead className="min-w-[80px]">付款 / 收款人</TableHead>
                <TableHead className="min-w-[96px] text-right">金额</TableHead>
                <TableHead className="w-[88px] text-right">操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={5}
                    className="py-10 text-center text-sm text-muted-foreground"
                  >
                    还没有账目，先记下第一笔
                  </TableCell>
                </TableRow>
              ) : (
                filtered.map((expense) => {
                  const isRefund = expense.type === "refund";
                  return (
                    <TableRow key={expense.id}>
                      <TableCell>
                        <p className="text-[11px] tabular-nums text-muted-foreground">
                          {format(new Date(expense.date), "MM.dd")}
                        </p>
                        <p className="mt-0.5 max-w-[160px] truncate text-sm font-medium">
                          {expense.title}
                        </p>
                      </TableCell>
                      <TableCell>
                        <p className="text-xs">{expense.category}</p>
                        <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                          {expense.region}
                        </p>
                      </TableCell>
                      <TableCell className="text-xs">
                        {expense.payer}
                      </TableCell>
                      <TableCell className="text-right">
                        <p
                          className={cn(
                            "font-semibold tabular-nums",
                            isRefund ? "text-destructive" : "text-foreground",
                          )}
                        >
                          {isRefund ? "- " : ""}
                          {formatCurrency(expense.amount)}
                        </p>
                        {isRefund ? (
                          <span className="mt-0.5 inline-flex rounded-full border border-destructive/30 bg-destructive/10 px-1.5 py-0.5 text-[9px] text-destructive">
                            退款
                          </span>
                        ) : null}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-2 text-xs">
                          <button
                            type="button"
                            onClick={() => startEdit(expense)}
                            className="text-muted-foreground transition-colors hover:text-primary"
                          >
                            修改
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleting(expense)}
                            className="text-muted-foreground transition-colors hover:text-destructive"
                          >
                            删除
                          </button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>

        <form
          ref={formRef}
          onSubmit={handleSubmit}
          className="surface-card space-y-3 p-4 lg:sticky lg:top-20"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-sm font-semibold">
                {editingId ? "修改这笔" : "记一笔"}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                {editingId ? "保存后立即更新汇总" : "只写入本行程账目"}
              </p>
            </div>
            {editingId ? (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs text-muted-foreground transition-colors hover:text-foreground"
              >
                取消修改
              </button>
            ) : null}
          </div>

          <Field label="收支类型" htmlFor="expense-type">
            <select
              id="expense-type"
              value={form.type}
              onChange={(event) =>
                update("type", event.target.value as ExpenseType)
              }
              className={cn(SELECT_CLASS, "h-10 w-full")}
            >
              <option value="expense">支出</option>
              <option value="refund">退款</option>
            </select>
          </Field>

          <Field label="金额" htmlFor="expense-amount">
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
                ¥
              </span>
              <Input
                id="expense-amount"
                type="number"
                inputMode="decimal"
                min="0.01"
                step="0.01"
                placeholder="0.00"
                value={form.amount}
                onChange={(event) => update("amount", event.target.value)}
                className="h-10 pl-7 tabular-nums"
                required
              />
            </div>
          </Field>

          <Field label="消费项目" htmlFor="expense-title">
            <Input
              id="expense-title"
              value={form.title}
              onChange={(event) => update("title", event.target.value)}
              placeholder="如：宽窄巷子晚餐"
              maxLength={60}
              className="h-10"
              required
            />
          </Field>

          <div className="grid grid-cols-2 gap-2">
            <Field label="分类" htmlFor="expense-category">
              <select
                id="expense-category"
                value={form.category}
                onChange={(event) => update("category", event.target.value)}
                className={cn(SELECT_CLASS, "h-10 w-full")}
              >
                {EXPENSE_CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="区域" htmlFor="expense-region">
              <Input
                id="expense-region"
                value={form.region}
                onChange={(event) => update("region", event.target.value)}
                placeholder="如：成都"
                list="expense-region-options"
                maxLength={40}
                className="h-10"
                required
              />
            </Field>
          </div>

          <datalist id="expense-region-options">
            {regions.map((region) => (
              <option key={region} value={region} />
            ))}
          </datalist>

          <div className="grid grid-cols-2 gap-2">
            <Field label="付款日期" htmlFor="expense-date">
              <Input
                id="expense-date"
                type="date"
                value={form.date}
                onChange={(event) => update("date", event.target.value)}
                className="h-10 text-[13px]"
                required
              />
            </Field>
            <Field label="付款人" htmlFor="expense-payer">
              <Input
                id="expense-payer"
                value={form.payer}
                onChange={(event) => update("payer", event.target.value)}
                placeholder="如：我"
                maxLength={30}
                className="h-10"
                required
              />
            </Field>
          </div>

          <Field label="备注（选填）" htmlFor="expense-note">
            <Textarea
              id="expense-note"
              value={form.note}
              onChange={(event) => update("note", event.target.value)}
              placeholder="补充说明，最多 200 字"
              maxLength={200}
              rows={2}
              className="resize-none text-[13px]"
            />
          </Field>

          <Button
            type="submit"
            className="h-10 w-full rounded-xl"
            disabled={submitting}
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                保存中…
              </>
            ) : editingId ? (
              "保存修改"
            ) : (
              "保存这笔"
            )}
          </Button>
        </form>
      </div>

      <Dialog
        open={Boolean(deleting)}
        onOpenChange={(open) => {
          if (!open) setDeleting(null);
        }}
      >
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>删除这笔账目？</DialogTitle>
            <DialogDescription>
              {deleting
                ? `${deleting.title} · ${formatCurrency(deleting.amount)}，删除后无法恢复。`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleting(null)}
              disabled={deletingBusy}
            >
              取消
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => void confirmDelete()}
              disabled={deletingBusy}
            >
              {deletingBusy ? "删除中…" : "删除"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
