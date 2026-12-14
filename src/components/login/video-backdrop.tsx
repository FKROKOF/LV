"use client";

import { useEffect, useRef } from "react";

const VIDEO_SRC = "/videos/login-roundtrip-24s.mp4";

/**
 * 无缝往返循环背景。
 *
 * 视频由「正放 + 倒放」拼接，首尾是同一帧，循环回去零跳变。
 * 只用一个 <video>，单路解码。用 ref 强制 mute 并多重触发播放，
 * 规避 React 客户端渲染时 muted 属性不生效导致自动播放被拦的问题。
 */
export function VideoBackdrop() {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const start = () => {
      video.muted = true;
      video.defaultMuted = true;
      const p = video.play();
      if (p) void p.catch(() => {});
    };

    start();
    video.addEventListener("loadeddata", start);
    video.addEventListener("canplay", start);
    return () => {
      video.removeEventListener("loadeddata", start);
      video.removeEventListener("canplay", start);
    };
  }, []);

  return (
    <div
      className="absolute inset-0 overflow-hidden bg-[#0d4b62] bg-cover bg-center"
      style={{ backgroundImage: "url('/covers/login-poster.jpg')" }}
      aria-hidden="true"
    >
      <video
        ref={videoRef}
        src={VIDEO_SRC}
        autoPlay
        muted
        loop
        playsInline
        preload="auto"
        poster="/covers/login-poster.jpg"
        className="absolute inset-0 h-full w-full object-cover saturate-[1.06] contrast-[1.03]"
      />
    </div>
  );
}
