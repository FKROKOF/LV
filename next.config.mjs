/** @type {import('next').NextConfig} */
const nextConfig = {
  // 允许通过环境变量切换构建产物目录，默认仍是 .next
  distDir: process.env.NEXT_DIST_DIR || ".next",
};

export default nextConfig;
