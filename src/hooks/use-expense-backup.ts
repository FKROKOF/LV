"use client";

import { useCallback, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { toast } from "sonner";
import { toDateKey } from "@/lib/format";
import {
  MAX_BACKUP_ROWS,
  parseExpenseBackup,
  toBackupCsv,
  toBackupJson,
  type BackupExpense,
} from "@/lib/expense-backup";

export type ExpenseBackupFormat = "json" | "csv";

export type ImportBackupResult = {
  inserted: number;
  skipped: number;
  errors: { row: number; error: string }[];
};

function sanitizeFileName(value: string) {
  return value.replace(/[\\/:*?"<>|]/g, "-").replace(/\s+/g, " ").slice(0, 40);
}

function isCancelled(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return /cancel|abort/i.test(message);
}

/**
 * 旅行记账备份导出 / 导入。
 * Web：Blob 下载；原生：写入 Capacitor 缓存并唤起系统分享面板。
 */
export function useExpenseBackup() {
  const [exporting, setExporting] = useState<ExpenseBackupFormat | null>(null);
  const [importing, setImporting] = useState(false);

  const exportBackup = useCallback(
    async (
      expenses: BackupExpense[],
      meta: { tripId: string; tripTitle: string },
      format: ExpenseBackupFormat,
    ) => {
      if (exporting) return;
      setExporting(format);
      try {
        const date = toDateKey(new Date());
        const title = sanitizeFileName(meta.tripTitle || "trip");
        const fileName = `bovue-expenses-${title}-${date}.${format}`;
        const content =
          format === "json"
            ? toBackupJson(expenses, meta)
            : toBackupCsv(expenses);
        const mime = format === "json" ? "application/json" : "text/csv";

        if (Capacitor.isNativePlatform()) {
          const [{ Filesystem, Directory, Encoding }, { Share }] =
            await Promise.all([
              import("@capacitor/filesystem"),
              import("@capacitor/share"),
            ]);
          const path = `bovue-backups/${fileName}`;

          await Filesystem.writeFile({
            path,
            data: content,
            directory: Directory.Cache,
            recursive: true,
            encoding: Encoding.UTF8,
          });
          const { uri } = await Filesystem.getUri({
            path,
            directory: Directory.Cache,
          });

          await Share.share({
            title: "导出旅行记账",
            text: "Bovue 旅行记账备份",
            files: [uri],
            dialogTitle: "导出旅行记账",
          });
          return;
        }

        const blob = new Blob([content], { type: `${mime};charset=utf-8` });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);
        toast.success(`备份已导出（${format.toUpperCase()}）`);
      } catch (error) {
        if (!isCancelled(error)) {
          toast.error("导出备份失败，请稍后重试");
        }
      } finally {
        setExporting(null);
      }
    },
    [exporting],
  );

  const importBackup = useCallback(
    async (tripId: string, file: File): Promise<ImportBackupResult | null> => {
      if (importing) return null;
      setImporting(true);
      try {
        const text = await file.text();
        const parsed = parseExpenseBackup(text, file.name);
        if ("error" in parsed) {
          throw new Error(parsed.error);
        }
        if (parsed.rows.length > MAX_BACKUP_ROWS) {
          throw new Error(`单次最多导入 ${MAX_BACKUP_ROWS} 笔`);
        }

        const response = await fetch(
          `/api/trips/${tripId}/expenses/import`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ rows: parsed.rows }),
          },
        );
        const data = await response.json().catch(() => null);
        if (!response.ok) {
          throw new Error(data?.error ?? "导入失败");
        }

        return data as ImportBackupResult;
      } finally {
        setImporting(false);
      }
    },
    [importing],
  );

  return { exporting, importing, exportBackup, importBackup };
}
