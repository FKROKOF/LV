import { NotificationList } from "@/components/notifications/notification-list";
import { PageBackdrop } from "@/components/layout/page-backdrop";

export default function NotificationsPage() {
  return (
    <div className="relative isolate mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
      <PageBackdrop variant="mist" />
      <div className="mb-7">
        <p className="eyebrow">Notifications</p>
        <h1 className="page-title mt-1.5">通知中心</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          AI 生成结果、方案变更与系统公告都会汇总在这里
        </p>
      </div>

      <NotificationList />
    </div>
  );
}
