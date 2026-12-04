import Link from "next/link";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";

export function CreateTripFab() {
  return (
    <Button
      asChild
      size="lg"
      className="fixed bottom-[calc(6rem+env(safe-area-inset-bottom))] right-5 z-40 h-12 rounded-full bg-gradient-to-r from-primary via-primary to-sky px-5 shadow-[0_18px_40px_-16px_hsl(var(--primary)/0.75)] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_22px_46px_-16px_hsl(var(--primary)/0.8)] sm:bottom-8 sm:right-8"
    >
      <Link href="/trips/create">
        <Plus className="h-5 w-5" />
        创建行程
      </Link>
    </Button>
  );
}
