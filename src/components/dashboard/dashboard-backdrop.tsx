/**
 * 首页氛围背景层。
 * 纯装饰：绝对定位、不参与文档流、不接收交互，放在页面根容器的首个子节点。
 * 由三部分组成：极浅蓝紫渐变、弥散柔光、虚线飞行轨迹 + 发光航点。
 */
export function DashboardBackdrop() {
  return (
    <div
      className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
      aria-hidden
    >
      {/* 弥散柔光 */}
      <span className="absolute -left-24 -top-20 h-72 w-72 rounded-full bg-[hsl(var(--sky)/0.16)] blur-3xl" />
      <span className="absolute -right-24 top-1/4 h-80 w-80 rounded-full bg-violet-200/25 blur-3xl" />
      <span className="absolute bottom-0 left-1/3 h-64 w-64 rounded-full bg-emerald-100/30 blur-3xl" />

      {/* 虚线飞行轨迹 + 发光航点 */}
      <svg
        className="absolute inset-0 h-full w-full"
        viewBox="0 0 1200 900"
        preserveAspectRatio="xMidYMin slice"
        fill="none"
      >
        <defs>
          <linearGradient id="dash-route-a" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="hsl(var(--sky))" stopOpacity="0.32" />
            <stop offset="100%" stopColor="hsl(var(--mint))" stopOpacity="0.12" />
          </linearGradient>
          <linearGradient id="dash-route-b" x1="0" y1="1" x2="1" y2="0">
            <stop offset="0%" stopColor="hsl(var(--lavender))" stopOpacity="0.22" />
            <stop offset="100%" stopColor="hsl(var(--sky))" stopOpacity="0.08" />
          </linearGradient>
          <filter id="dash-glow" x="-300%" y="-300%" width="700%" height="700%">
            <feGaussianBlur stdDeviation="4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        <path
          d="M-60 232C150 128 320 336 540 286S840 118 1260 208"
          stroke="url(#dash-route-a)"
          strokeWidth="1.6"
          strokeDasharray="2 12"
          strokeLinecap="round"
        />
        <path
          d="M-80 706C160 612 280 768 500 690S800 512 1240 604"
          stroke="url(#dash-route-b)"
          strokeWidth="1.4"
          strokeDasharray="2 14"
          strokeLinecap="round"
        />
        <path
          d="M980 940c-40-140-40-260 60-330s160-140 180-260"
          stroke="url(#dash-route-a)"
          strokeWidth="1"
          strokeDasharray="2 16"
          strokeLinecap="round"
          opacity="0.7"
        />

        <circle cx="540" cy="286" r="3.5" fill="hsl(var(--mint))" filter="url(#dash-glow)" opacity="0.75" />
        <circle cx="980" cy="176" r="2.6" fill="hsl(var(--sky))" filter="url(#dash-glow)" opacity="0.65" />
        <circle cx="500" cy="690" r="3.2" fill="hsl(var(--sky))" filter="url(#dash-glow)" opacity="0.6" />
        <circle cx="1180" cy="588" r="2.6" fill="hsl(var(--mint))" filter="url(#dash-glow)" opacity="0.6" />
        <circle cx="196" cy="176" r="2.4" fill="hsl(var(--lavender))" filter="url(#dash-glow)" opacity="0.55" />
      </svg>
    </div>
  );
}
