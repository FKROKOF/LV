import type { CapacitorConfig } from "@capacitor/cli";

/**
 * 该应用依赖服务端（NextAuth / API 路由 / Prisma），无法静态导出，
 * 因此 App 壳通过 server.url 加载部署好的 Web 端。
 * 打包前设置环境变量 CAPACITOR_SERVER_URL，例如 https://app.bovue.com。
 */
const serverUrl = process.env.CAPACITOR_SERVER_URL?.trim();

const config: CapacitorConfig = {
  appId: "com.bovue.trip",
  appName: "Bovue",
  webDir: "capacitor/www",
  backgroundColor: "#0B1220",
  ...(serverUrl
    ? {
        server: {
          url: serverUrl,
          cleartext: serverUrl.startsWith("http://"),
        },
      }
    : {}),
  android: {
    allowMixedContent: false,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1000,
      launchAutoHide: true,
      backgroundColor: "#0B1220",
      androidScaleType: "CENTER_CROP",
      showSpinner: false,
      splashFullScreen: false,
      splashImmersive: false,
    },
    StatusBar: {
      style: "DARK",
      backgroundColor: "#ffffff",
      overlaysWebView: false,
    },
    Keyboard: {
      resize: "native",
      resizeOnFullScreen: true,
    },
  },
};

export default config;
