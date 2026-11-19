"use server";

import { revalidatePath } from "next/cache";

/**
 * 打卡 / 足迹数据变更后调用，让足迹页、时间轴与行程列表的路由缓存失效。
 * 避免只刷新当前页导致 /footprints 仍命中旧数据。
 */
export async function revalidateFootprintViews() {
  revalidatePath("/footprints");
  revalidatePath("/footprints/timeline");
  revalidatePath("/dashboard");
}
