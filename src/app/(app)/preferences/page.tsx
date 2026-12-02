import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { parsePreferences } from "@/lib/preferences";
import { Card, CardContent } from "@/components/ui/card";
import { PreferenceForm } from "@/components/preferences/preference-form";
import { ThemeSetting } from "@/components/preferences/theme-setting";
import { ViewModeSetting } from "@/components/preferences/view-mode-setting";
import { PageBackdrop } from "@/components/layout/page-backdrop";

export default async function PreferencesPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect("/login");

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { theme: true, viewMode: true, preferences: true },
  });

  return (
    <div className="relative isolate mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <PageBackdrop variant="mist" />
      <div className="mb-7">
        <p className="eyebrow">Preferences</p>
        <h1 className="page-title mt-1.5">个性化装扮</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          主题外观、行程展示方式与旅行偏好，都在这里调整
        </p>
      </div>

      <div className="space-y-6">
        <Card className="border-white/60 bg-card/70 backdrop-blur-md">
          <CardContent className="p-5 sm:p-7">
            <div className="mb-5">
              <h2 className="section-title text-[15px]">主题外观</h2>
              <p className="mt-1.5 text-[13px] text-muted-foreground">
                按季节挑选一套柔和配色，切换时全局平滑过渡
              </p>
            </div>
            <ThemeSetting initialTheme={user?.theme ?? "spring"} />
          </CardContent>
        </Card>

        <Card className="border-white/60 bg-card/70 backdrop-blur-md">
          <CardContent className="p-5 sm:p-7">
            <div className="mb-5">
              <h2 className="section-title text-[15px]">显示设置</h2>
              <p className="mt-1.5 text-[13px] text-muted-foreground">
                选择「我的行程」的默认展示方式
              </p>
            </div>
            <ViewModeSetting initialMode={user?.viewMode ?? "footprint"} />
          </CardContent>
        </Card>

        <Card className="border-white/60 bg-card/70 backdrop-blur-md">
          <CardContent className="p-5 sm:p-7">
            <div className="mb-5">
              <h2 className="section-title text-[15px]">旅行偏好</h2>
              <p className="mt-1.5 text-[13px] text-muted-foreground">
                选择你喜欢的旅行方式，生成行程时会优先照顾这些偏好
              </p>
            </div>
            <PreferenceForm
              initialPreferences={parsePreferences(user?.preferences)}
            />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
