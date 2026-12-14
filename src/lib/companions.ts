import { maskAccount } from "@/lib/format";

/** 轻量用户档案：搜索结果、好友列表、消息发送者共用。 */
export type CompanionProfile = {
  id: string;
  name: string;
  friendCode: string;
  avatarStyle: string;
};

/** 当前用户与目标用户的关系。 */
export type CompanionRelation = "none" | "sent" | "incoming" | "friend";

export type SearchResult = CompanionProfile & { relation: CompanionRelation };

/** 收到但尚未处理的好友申请。 */
export type IncomingRequest = {
  friendshipId: string;
  createdAt: string;
  profile: CompanionProfile;
};

/** 站内消息（好友申请 / 群邀请 / 攻略分享）。 */
export type CompanionMessage = {
  id: string;
  type: string;
  isRead: boolean;
  createdAt: string;
  sender: CompanionProfile;
  content: Record<string, unknown>;
};

/** 一对一会话里的一条私聊消息。 */
export type DirectChatMessage = {
  id: string;
  content: string;
  createdAt: string;
  senderId: string;
  sender: { id: string; name: string; avatarStyle: string } | null;
  mine: boolean;
};

/** 消息 tab 的会话条目：好友私聊或我加入的行程群。 */
export type ConversationItem = {
  key: string;
  kind: "friend" | "group";
  id: string;
  name: string;
  avatarStyle: string;
  memberCount: number;
  preview: string | null;
  previewFrom: string | null;
  createdAt: string | null;
  unread: number;
};

/** 我加入的行程群。 */
export type CompanionGroup = {
  id: string;
  name: string;
  inviteCode: string;
  role: string;
  tripId: string | null;
  tripTitle: string | null;
  memberCount: number;
  members: string[]; // 成员头像风格，最多取 4 个用于堆叠展示
  createdAt: string;
};

/** 通过口令导入的攻略（对应一条 share_guide 消息）。 */
export type CompanionGuide = {
  messageId: string;
  tripId: string;
  title: string;
  destination: string;
  days: number;
  from: string;
  createdAt: string;
};

/** 可关联到行程群的我的行程。 */
export type CompanionTripOption = {
  id: string;
  title: string;
};

// 口令格式：#ZY:<shareToken>#，与行程分享链接共用同一个 token
const GUIDE_CODE_RE = /^#ZY:([A-Za-z0-9_-]+)#$/;
const BARE_TOKEN_RE = /^[A-Za-z0-9_-]{12,}$/;

/** 解析攻略口令，兼容 #ZY:token# 与直接粘贴 token 两种形式。 */
export function parseGuideCode(input: string): string | null {
  const value = input.trim();
  const matched = value.match(GUIDE_CODE_RE);
  if (matched) return matched[1];
  return BARE_TOKEN_RE.test(value) ? value : null;
}

type NameSource = {
  nickname?: string | null;
  phone?: string | null;
  email?: string | null;
};

/** 昵称优先，缺省时脱敏手机号 / 邮箱。 */
export function displayNameOf(user: NameSource): string {
  const nickname = user.nickname?.trim();
  if (nickname) return nickname;
  return maskAccount(user.phone ?? user.email);
}

/** 安全解析 Message.content（SQLite 中以 JSON 字符串存储）。 */
export function parseMessageContent(
  value: string | null | undefined,
): Record<string, unknown> {
  if (!value) return {};
  try {
    const parsed = JSON.parse(value);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // 忽略损坏的 JSON，返回空对象
  }
  return {};
}

/** 从消息 content 中取出字符串字段。 */
export function messageText(
  content: Record<string, unknown>,
  key: string,
): string | undefined {
  const value = content[key];
  return typeof value === "string" && value.trim() ? value : undefined;
}
