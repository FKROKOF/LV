import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { Card, CardContent } from "@/components/ui/card";
import { PreferenceForm } from "@/components/preferences/preference-form";
import { ThemeSetting } from "@/components/preferences/theme-setting";
import { ViewModeSetting } from "@/components/preferences/view-mode-setting";

export default async function PreferencesPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect("/login");

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { theme: true, viewMode: true },
  });

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight">个性化设置</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          主题外观、行程展示方式与旅行偏好，都在这里调整
        </p>
      </div>

      <div className="space-y-5">
        <Card>
          <CardContent className="p-5 sm:p-6">
            <div className="mb-4">
              <h2 className="text-base font-semibold">主题外观</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                按季节挑选一套配色，切换时全局平滑过渡
              </p>
            </div>
            <ThemeSetting initialTheme={user?.theme ?? "spring"} />
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5 sm:p-6">
            <div className="mb-4">
              <h2 className="text-base font-semibold">显示设置</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                选择「我的行程」的默认展示方式
              </p>
            </div>
            <ViewModeSetting initialMode={user?.viewMode ?? "footprint"} />
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5 sm:p-6">
            <div className="mb-4">
              <h2 className="text-base font-semibold">旅行偏好</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                选择你喜欢的旅行方式，生成行程时会优先照顾这些偏好
              </p>
            </div>
            <PreferenceForm />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
