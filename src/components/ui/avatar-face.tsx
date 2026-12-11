import type { ResolvedAvatar } from "@/lib/avatars";
import { cn } from "@/lib/utils";

/**
 * 渲染头像内容：有自定义图片就用图片，否则退回 emoji。
 *
 * 尺寸与圆角由外层容器决定（各处的头像框大小不同）；
 * 这里的 className 用于给 emoji 设置字号。
 */
export function AvatarFace({
  avatar,
  className,
}: {
  avatar: ResolvedAvatar;
  className?: string;
}) {
  if (avatar.photoUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={avatar.photoUrl}
        alt=""
        className="h-full w-full rounded-[inherit] object-cover"
      />
    );
  }
  return <span className={cn(className)}>{avatar.emoji}</span>;
}
