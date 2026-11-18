import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import Image from "next/image";
import { MapPinned, Sparkles } from "lucide-react";
import { authOptions } from "@/lib/auth";
import { LoginForm } from "@/components/login/login-form";

export default async function LoginPage() {
  const session = await getServerSession(authOptions);
  if (session?.user) redirect("/dashboard");

  return (
    <div className="flex min-h-screen">
      <div className="hidden w-1/2 flex-col justify-between bg-gradient-to-br from-[#12294b] via-[#0d4b62] to-[#0f8d99] p-12 text-white lg:flex">
        <div className="flex items-center gap-2.5 text-lg font-semibold">
          <span className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-xl bg-white shadow-sm">
            <Image
              src="/brand/bovue-mark.png"
              alt="Bovue"
              width={40}
              height={40}
              priority
              className="h-full w-full object-contain"
            />
          </span>
          Bovue
        </div>
        <div className="space-y-6">
          <h1 className="text-balance text-4xl font-semibold leading-tight">
            说出想去的地方，
            <br />
            剩下的交给 AI 规划。
          </h1>
          <ul className="space-y-3 text-sm text-white/80">
            <li className="flex items-center gap-3">
              <Sparkles className="h-4 w-4 shrink-0" />
              一次生成 3 套差异化行程，直观对比差异点
            </li>
            <li className="flex items-center gap-3">
              <MapPinned className="h-4 w-4 shrink-0" />
              逐日时间线 + 地图定位，景点路线一目了然
            </li>
          </ul>
        </div>
        <p className="text-xs text-white/60">
          © {new Date().getFullYear()} Bovue · AI Travel Planner
        </p>
      </div>

      <div className="flex flex-1 items-center justify-center px-5 py-12">
        <LoginForm callbackUrl="/dashboard" />
      </div>
    </div>
  );
}
