/**
 * 页面装饰背景层。
 * 纯装饰：绝对定位、不参与文档流、不接收交互，放在页面根容器的首个子节点。
 */
type BackdropVariant = "coast" | "map" | "mist" | "routes";

function MapTexture() {
  return (
    <svg
      className="absolute inset-0 h-full w-full text-primary/[0.06]"
      viewBox="0 0 1200 800"
      preserveAspectRatio="xMidYMid slice"
      fill="none"
      aria-hidden
    >
      <defs>
        <pattern id="backdrop-grid" width="56" height="56" patternUnits="userSpaceOnUse">
          <path d="M56 0H0V56" stroke="currentColor" strokeWidth="0.7" />
        </pattern>
      </defs>
      <rect width="1200" height="800" fill="url(#backdrop-grid)" opacity="0.55" />
      <path
        d="M-60 640C140 520 280 660 470 570S760 610 980 470s170-60 280-30"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeDasharray="7 9"
      />
      <path
        d="M-40 260c200-90 320 40 520-30s340 70 540-10 200 20 260 40"
        stroke="currentColor"
        strokeWidth="1"
        strokeDasharray="4 10"
        opacity="0.7"
      />
      <path
        d="M120 820c60-160 210-240 390-230s330-90 470-190 190-110 260-120"
        stroke="currentColor"
        strokeWidth="1"
        strokeDasharray="3 9"
        opacity="0.55"
      />
    </svg>
  );
}

function RouteLines() {
  return (
    <svg
      className="absolute inset-0 h-full w-full text-primary/[0.16]"
      viewBox="0 0 1200 760"
      preserveAspectRatio="xMidYMid slice"
      fill="none"
      aria-hidden
    >
      <path
        d="M80 700C210 610 260 470 420 420s250-10 330-120"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeDasharray="6 9"
        strokeLinecap="round"
      />
      <circle cx="80" cy="700" r="3.5" fill="currentColor" opacity="0.7" />
      <circle cx="750" cy="300" r="3.5" fill="currentColor" opacity="0.7" />
      <path
        d="M1120 120c-120 40-180 140-300 150s-180-40-300 30"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeDasharray="5 11"
        strokeLinecap="round"
        opacity="0.8"
      />
      <circle cx="1120" cy="120" r="3" fill="currentColor" opacity="0.55" />
      <path
        d="M960 740c-40-120-140-150-150-250"
        stroke="currentColor"
        strokeWidth="1"
        strokeDasharray="4 10"
        strokeLinecap="round"
        opacity="0.5"
      />
    </svg>
  );
}

export function PageBackdrop({ variant }: { variant: BackdropVariant }) {
  return (
    <div
      className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
      aria-hidden
    >
      <span className="absolute -left-24 top-10 h-72 w-72 rounded-full bg-sky/[0.07] blur-3xl" />
      <span className="absolute -right-20 top-1/3 h-64 w-64 rounded-full bg-coral/[0.06] blur-3xl" />

      {variant === "coast" ? (
        <>
          <div className="absolute inset-x-0 top-0 h-[560px] bg-[url('/covers/xiamen.jpg')] bg-cover bg-center opacity-25 [filter:blur(64px)_saturate(0.78)]" />
          <div className="absolute inset-0 bg-gradient-to-b from-background/35 via-background/80 to-background" />
        </>
      ) : null}

      {variant === "map" ? <MapTexture /> : null}

      {variant === "mist" ? (
        <>
          <span className="absolute left-1/4 top-24 h-64 w-[420px] -translate-x-1/2 rounded-full bg-white/45 blur-3xl" />
          <span className="absolute right-0 top-1/2 h-64 w-80 rounded-full bg-white/35 blur-3xl" />
          <span className="absolute bottom-10 left-1/3 h-56 w-[380px] rounded-full bg-mint/[0.05] blur-3xl" />
        </>
      ) : null}

      {variant === "routes" ? <RouteLines /> : null}
    </div>
  );
}
