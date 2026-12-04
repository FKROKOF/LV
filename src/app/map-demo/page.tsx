import Link from "next/link";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AmapDemo } from "@/components/map/amap-demo";

export default function MapDemoPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
      <Button asChild variant="ghost" size="sm" className="-ml-2 mb-6">
        <Link href="/dashboard">
          <ArrowLeft className="h-4 w-4" />
          返回行程列表
        </Link>
      </Button>

      <h1 className="text-2xl font-semibold tracking-tight">
        高德地图接入 Demo
      </h1>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
        按官方文档
        <a
          href="https://lbs.amap.com/api/javascript-api-v2/getting-started"
          target="_blank"
          rel="noreferrer"
          className="mx-1 inline-flex items-center gap-0.5 text-primary hover:underline"
        >
          JS API 2.0 快速上手
          <ExternalLink className="h-3 w-3" />
        </a>
        实现：加载地图、添加点标记、点击标记打开信息窗体、绘制折线，并附带比例尺与缩放工具条。
      </p>

      <div className="mt-6">
        <AmapDemo />
      </div>

      <div className="mt-5 rounded-xl border bg-background p-4 text-xs leading-relaxed text-muted-foreground">
        <p className="font-medium text-foreground">平台统一提供两个 Key</p>
        <p className="mt-1.5">
          <code className="rounded bg-secondary px-1">AMAP_JS_KEY</code>{" "}
          用于地图渲染（服务平台选「Web端(JS API)」）；
          <code className="ml-1 rounded bg-secondary px-1">AMAP_WEB_SERVICE_KEY</code>{" "}
          用于行程详情页的地点定位与路线规划（服务平台选「Web服务」），两者不能混用。
          两者均由平台在服务端配置，登录用户直接使用，无需自行申请。
        </p>
      </div>
    </div>
  );
}
