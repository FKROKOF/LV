import Link from "next/link";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";

export function CreateTripFab() {
  return (
    <Button
      asChild
      size="lg"
      className="fixed bottom-[calc(6rem+env(safe-area-inset-bottom))] right-5 z-40 h-12 rounded-full px-5 shadow-lg shadow-primary/25 sm:bottom-8 sm:right-8"
    >
      <Link href="/trips/create">
        <Plus className="h-5 w-5" />
        创建行程
      </Link>
    </Button>
  );
}
