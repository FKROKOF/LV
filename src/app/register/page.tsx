import type { Metadata } from "next";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { AuthShell } from "@/components/login/auth-shell";
import { RegisterForm } from "@/components/login/register-form";

export const metadata: Metadata = {
  title: "注册 · Bovue",
};

export default async function RegisterPage() {
  const session = await getServerSession(authOptions);
  if (session?.user) redirect("/dashboard");

  return (
    <AuthShell>
      <RegisterForm />
    </AuthShell>
  );
}
