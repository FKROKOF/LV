import { randomInt } from "node:crypto";
import { prisma } from "@/lib/prisma";

const CODE_PREFIX = "ZY-";
// 去掉容易混淆的 I / O / 0 / 1
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 6;

/** 生成形如 ZY-GBSMZG 的好友码（不保证唯一）。 */
export function createFriendCode(): string {
  let body = "";
  for (let index = 0; index < CODE_LENGTH; index += 1) {
    body += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  }
  return `${CODE_PREFIX}${body}`;
}

/** 统一格式：去空格转大写，自动补上 ZY- 前缀。 */
export function normalizeFriendCode(input: string): string {
  const raw = input.trim().toUpperCase().replace(/\s+/g, "");
  return raw.startsWith(CODE_PREFIX) ? raw : `${CODE_PREFIX}${raw}`;
}

/** 生成全站唯一的群邀请码（与好友码同格式），碰撞时最多重试 5 次。 */
export async function generateUniqueGroupInviteCode(): Promise<string> {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const code = createFriendCode();
    const existing = await prisma.tripGroup.findUnique({
      where: { inviteCode: code },
      select: { id: true },
    });
    if (!existing) return code;
  }
  throw new Error("群邀请码生成失败，请稍后重试");
}

/** 生成全站唯一的好友码，碰撞时最多重试 5 次。 */
export async function generateUniqueFriendCode(): Promise<string> {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const code = createFriendCode();
    const existing = await prisma.user.findUnique({
      where: { friendCode: code },
      select: { id: true },
    });
    if (!existing) return code;
  }
  throw new Error("好友码生成失败，请稍后重试");
}
