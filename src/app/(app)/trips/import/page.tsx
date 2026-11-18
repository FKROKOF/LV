import { getServerSession } from "next-auth";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { Button } from "@/components/ui/button";
import { PhotoImporter } from "@/components/photos/photo-importer";

export default async function ImportPhotosPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect("/login");

  const trips = await prisma.trip.findMany({
    where: { userId: session.user.id },
    orderBy: { startDate: "desc" },
    select: {
      id: true,
      title: true,
      destination: true,
      startDate: true,
      endDate: true,
    },
  });

  return (
    <div className="mx-auto max-w-2xl px-4 pb-24 pt-6 sm:px-6 sm:py-8">
      <Button
        asChild
        variant="ghost"
        size="sm"
        className="-ml-2 mb-4 h-8 text-muted-foreground"
      >
        <Link href="/trips">
          <ArrowLeft className="h-4 w-4" />
          返回我的行程
        </Link>
      </Button>

      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight">导入相册</h1>
        <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
          按拍摄时间自动归档到行程，照片只保存在本机。
        </p>
      </div>

      <PhotoImporter
        trips={trips.map((trip) => ({
          id: trip.id,
          title: trip.title,
          destination: trip.destination,
          startDate: trip.startDate?.toISOString() ?? null,
          endDate: trip.endDate?.toISOString() ?? null,
        }))}
      />
    </div>
  );
}
