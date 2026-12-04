"use client";

import { useEffect, useRef } from "react";
import { SessionProvider, useSession } from "next-auth/react";
import { ThemeProvider } from "@/components/theme/theme-provider";

function PhotoStorageCleanup() {
  const { data: session } = useSession();
  const userId = session?.user?.id;
  const scannedUserRef = useRef<string | null>(null);

  useEffect(() => {
    if (!userId || scannedUserRef.current === userId) return;
    scannedUserRef.current = userId;
    void import("@/lib/photo-store")
      .then(({ cleanupOrphanPhotoBlobs }) => cleanupOrphanPhotoBlobs(userId))
      .catch(() => {
        scannedUserRef.current = null;
      });
  }, [userId]);

  return null;
}

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider>
      <SessionProvider>
        <PhotoStorageCleanup />
        {children}
      </SessionProvider>
    </ThemeProvider>
  );
}
