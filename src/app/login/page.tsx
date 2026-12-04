import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { AuthShell } from "@/components/login/auth-shell";
import { LoginForm } from "@/components/login/login-form";

export default async function LoginPage() {
  const session = await getServerSession(authOptions);
  if (session?.user) redirect("/dashboard");

  return (
    <AuthShell>
      <LoginForm callbackUrl="/dashboard" />
    </AuthShell>
  );
}
