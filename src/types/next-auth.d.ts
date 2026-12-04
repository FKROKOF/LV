import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      avatarStyle: string;
    } & DefaultSession["user"];
  }

  interface User {
    avatarStyle: string;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id?: string;
    avatarStyle?: string;
  }
}
