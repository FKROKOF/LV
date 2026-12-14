import Image from "next/image";
import Link from "next/link";
import { VideoBackdrop } from "@/components/login/video-backdrop";

/** 登录 / 注册共用的品牌外壳：视频背景大卡片 + 胶囊导航 + 底部标题与表单。 */
export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-white p-3 sm:p-4 md:p-6">
      <div className="relative min-h-[calc(100vh-24px)] overflow-hidden rounded-2xl sm:min-h-[calc(100vh-32px)] sm:rounded-3xl md:min-h-[calc(100vh-48px)] lg:h-[calc(100vh-48px)]">
        <VideoBackdrop />
        <div className="absolute inset-0 bg-gradient-to-b from-black/15 via-black/5 to-black/30" />

        <div className="relative z-10 flex min-h-[calc(100vh-24px)] flex-col gap-6 p-4 sm:min-h-[calc(100vh-32px)] sm:p-6 md:min-h-[calc(100vh-48px)] md:p-8 lg:h-full">
          <nav className="flex w-full items-start">
            <Link
              href="/"
              aria-label="Bovue 首页"
              className="flex items-center gap-2 rounded-xl bg-white/85 py-1.5 pl-1.5 pr-3 shadow-sm backdrop-blur-md transition-opacity hover:opacity-85"
            >
              <span className="flex h-7 w-7 items-center justify-center overflow-hidden rounded-lg bg-white">
                <Image
                  src="/brand/bovue-mark.png"
                  alt="Bovue"
                  width={22}
                  height={22}
                  priority
                  className="h-[22px] w-[22px] object-contain"
                />
              </span>
              <span className="text-sm font-semibold tracking-tight text-gray-900">
                Bovue
              </span>
            </Link>
          </nav>

          <div className="min-h-[2rem] flex-1" />

          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="shrink-0 lg:max-w-lg xl:max-w-2xl">
              <p className="text-3xl font-medium leading-tight text-white drop-shadow-lg sm:text-4xl xl:text-5xl">
                说出想去的地方，
                <br />
                剩下的交给{" "}
                <span
                  style={{
                    fontFamily: "'Instrument Serif', serif",
                    fontStyle: "italic",
                    fontWeight: 400,
                  }}
                >
                  AI
                </span>{" "}
                规划。
              </p>
              <p className="mt-3 text-xs text-white/70">
                © {new Date().getFullYear()} Bovue · AI Travel Planner
              </p>
            </div>

            <div className="w-full shrink-0 lg:w-[min(480px,45%)]">{children}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
