import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { maskAccount } from "@/lib/format";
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

  const [checkIns, completedTrips, photos] = await Promise.all([
    prisma.checkIn.findMany({
      where: { userId: session.user.id },
      select: { city: true },
    }),
    prisma.trip.count({
      where: { userId: session.user.id, status: "completed" },
    }),
    prisma.photoMeta.count({ where: { trip: { userId: session.user.id } } }),
  ]);

  const cities = new Set(
    checkIns
      .map((item) => item.city?.trim())
      .filter((city): city is string => Boolean(city)),
  ).size;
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
        stats={{ cities, photos, trips: completedTrips }}
        version={pkg.version}
      />
    </div>
  );
}
