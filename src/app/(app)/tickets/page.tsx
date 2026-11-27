import { redirect } from "next/navigation";

/** 票根已并入「拾光」模块，旧路由保留为兼容重定向 */
export default function TicketsPage({
  searchParams,
}: {
  searchParams: { city?: string | string[] };
}) {
  const city = Array.isArray(searchParams.city)
    ? searchParams.city[0]
    : searchParams.city;

  redirect(
    city
      ? `/footprints?view=tickets&city=${encodeURIComponent(city)}`
      : "/footprints?view=tickets",
  );
}
