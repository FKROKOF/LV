import type { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";

export const authOptions: NextAuthOptions = {
  session: { strategy: "jwt" },
  pages: { signIn: "/login" },
  providers: [
    CredentialsProvider({
      name: "credentials",
      credentials: {
        account: { label: "手机号或邮箱", type: "text" },
        password: { label: "密码", type: "password" },
      },
      async authorize(credentials) {
        const account = credentials?.account?.trim();
        const password = credentials?.password;
        if (!account || !password) return null;

        const user = await prisma.user.findFirst({
          where: {
            OR: [{ phone: account }, { email: account.toLowerCase() }],
          },
        });
        if (!user) return null;

        const passwordMatched = await bcrypt.compare(password, user.passwordHash);
        if (!passwordMatched) return null;

        return {
          id: user.id,
          name: user.phone ?? user.email ?? "旅行者",
          email: user.email,
          avatarStyle: user.avatarStyle,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user, trigger, session }) {
      if (user) {
        token.id = user.id;
        token.avatarStyle = user.avatarStyle;
        token.name = user.name;
      }
      if (trigger === "update" && session?.avatarStyle) {
        token.avatarStyle = session.avatarStyle;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = (token.id as string) ?? token.sub ?? "";
        session.user.avatarStyle = token.avatarStyle ?? "sunset";
      }
      return session;
    },
  },
};
