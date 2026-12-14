import type { Metadata } from "next";
import { RegisterForm } from "@/components/login/register-form";

export const metadata: Metadata = {
  title: "注册 · Bovue",
};

export default function RegisterPage() {
  return <RegisterForm />;
}
