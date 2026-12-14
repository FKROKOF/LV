import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { maskAccount } from "@/lib/format";
import { isTripFinished } from "@/lib/constants";
import { resolveTripDestinations } from "@/lib/region";
import { PageBackdrop } from "@/components/layout/page-backdrop";
import { ProfileView } from "@/components/profile/profile-view";
import pkg from "../../../../package.json";

export default async function ProfilePage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect("/login");

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      phone: true,
      email: true,
      nickname: true,
      bio: true,
      avatarStyle: true,
      contactEmail: true,
      contactPhone: true,
    },
  });
  if (!user) redirect("/login");

  const [checkIns, trips, photoMetaCount] = await Promise.all([
    prisma.checkIn.findMany({
      where: { userId: session.user.id },
      select: { tripId: true, city: true, photos: true },
    }),
    prisma.trip.findMany({
      where: { userId: session.user.id },
      select: {
        id: true,
        destination: true,
        destinations: true,
        destRegions: true,
        status: true,
        endDate: true,
      },
    }),
    prisma.photoMeta.count({ where: { trip: { userId: session.user.id } } }),
  ]);

  // 与「拾光」保持一致：手动完成的行程 + 结束日期已过的行程都算走完的旅程
  const finishedTrips = trips.filter((trip) =>
    isTripFinished(trip.status, trip.endDate),
  );

  const cities = new Set<string>();
  // 和足迹地图同一口径：行程结束后，这次行程里的打卡才算「去过」
  const finishedTripIds = new Set(finishedTrips.map((trip) => trip.id));
  checkIns
    .filter((item) => finishedTripIds.has(item.tripId))
    .forEach((item) => {
      const city = item.city?.trim();
      if (city) cities.add(city);
    });
  finishedTrips.forEach((trip) => {
    // 门店 / 景区这类目的地名字推不出城市，走 destRegions 里存好的省市
    resolveTripDestinations(trip).forEach((region) => {
      if (region.city) cities.add(region.city);
    });
  });

  // 照片 = 相册导入（PhotoMeta）+ 打卡随手上传（CheckIn.photos JSON）
  let checkInPhotoCount = 0;
  checkIns.forEach((item) => {
    try {
      const list = JSON.parse(item.photos || "[]");
      if (Array.isArray(list)) checkInPhotoCount += list.length;
    } catch {
      // 历史脏数据忽略即可
    }
  });

  return (
    <div className="relative isolate mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <PageBackdrop variant="mist" />
      <div className="mb-6">
        <p className="eyebrow">Profile</p>
        <h1 className="page-title mt-1.5">我的</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          把旅途、票根与偏好，安放在属于你的角落
        </p>
      </div>

      <ProfileView
        nickname={user.nickname ?? ""}
        bio={user.bio ?? ""}
        account={maskAccount(user.phone ?? user.email)}
        avatarStyle={user.avatarStyle}
        contactEmail={user.contactEmail ?? ""}
        contactPhone={user.contactPhone ?? ""}
        stats={{
          cities: cities.size,
          photos: photoMetaCount + checkInPhotoCount,
          trips: finishedTrips.length,
        }}
        version={pkg.version}
      />
    </div>
  );
}
