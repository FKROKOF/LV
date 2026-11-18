import Link from "next/link";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { ArrowLeft, Sparkles } from "lucide-react";
import { authOptions } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { CreateTripForm } from "@/components/trip/create-trip-form";

export default async function CreateTripPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect("/login");

  return (
    <div className="mx-auto max-w-4xl px-4 pb-10 pt-8 sm:px-6 lg:px-8">
      <Button asChild variant="ghost" size="sm" className="-ml-2 mb-6">
        <Link href="/trips">
          <ArrowLeft className="h-4 w-4" />
          返回行程列表
        </Link>
      </Button>

      <div className="mb-7">
        <div className="flex items-center gap-2 text-xs font-medium text-primary">
          <Sparkles className="h-3.5 w-3.5" />
          AI 行程规划
        </div>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
          创建行程
        </h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          填写出发地、日期与偏好，AI 会生成 3 套差异明显的方案供你对比
        </p>
      </div>

      <CreateTripForm />
    </div>
  );
}
