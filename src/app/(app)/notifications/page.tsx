import { NotificationList } from "@/components/notifications/notification-list";

export default function NotificationsPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight">通知中心</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          AI 生成结果、方案变更与系统公告都会汇总在这里
        </p>
      </div>

      <NotificationList />
    </div>
  );
}
