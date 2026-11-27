import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { revalidatePath } from "next/cache";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const CHECKLIST_CATEGORIES = ["证件", "电子设备", "衣物", "其他"] as const;

const DEFAULT_CHECKLIST_CATEGORY = "其他";

async function assertTripOwner(tripId: string, userId: string) {
  return prisma.trip.findFirst({
    where: { id: tripId, userId },
    select: { id: true },
  });
}

/** 获取某个行程的准备清单 */
export async function GET(
  _request: Request,
  { params }: { params: { id: string } },
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "请先登录" }, { status: 401 });
  }

  const trip = await assertTripOwner(params.id, session.user.id);
  if (!trip) {
    return NextResponse.json({ error: "行程不存在" }, { status: 404 });
  }

  const items = await prisma.checklistItem.findMany({
    where: { tripId: params.id },
    orderBy: { createdAt: "asc" },
  });

  return NextResponse.json({ items });
}

/** 新增一条准备清单 */
export async function POST(
  request: Request,
  { params }: { params: { id: string } },
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "请先登录" }, { status: 401 });
  }

  const trip = await assertTripOwner(params.id, session.user.id);
  if (!trip) {
    return NextResponse.json({ error: "行程不存在" }, { status: 404 });
  }

  const body = (await request.json().catch(() => null)) as {
    text?: unknown;
    category?: unknown;
  } | null;

  const text = typeof body?.text === "string" ? body.text.trim() : "";
  if (!text) {
    return NextResponse.json({ error: "请输入待办内容" }, { status: 400 });
  }
  if (text.length > 60) {
    return NextResponse.json({ error: "待办内容不能超过 60 个字" }, { status: 400 });
  }

  const rawCategory = typeof body?.category === "string" ? body.category : "";
  const category = (CHECKLIST_CATEGORIES as readonly string[]).includes(rawCategory)
    ? rawCategory
    : DEFAULT_CHECKLIST_CATEGORY;

  const item = await prisma.checklistItem.create({
    data: { tripId: params.id, text, category },
  });

  revalidatePath(`/trips/${params.id}`);
  return NextResponse.json({ item });
}
