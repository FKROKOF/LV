import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { AuthShell } from "@/components/login/auth-shell";

/** 登录 / 注册共享外壳：在子路由切换时保持视频背景与导航不重挂载。 */
export default async function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getServerSession(authOptions);
  if (session?.user) redirect("/dashboard");

  return <AuthShell>{children}</AuthShell>;
}
