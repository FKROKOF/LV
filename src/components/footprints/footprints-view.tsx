"use client";

import { useCallback, useState } from "react";
import { FootprintsMap } from "@/components/footprints/footprints-map";
import { FootprintSheet } from "@/components/footprints/footprint-sheet";
import type { FootprintPlace, FootprintRoute } from "@/components/footprints/types";

export function FootprintsView({
  places,
  routes,
  stats,
  active = true,
}: {
  places: FootprintPlace[];
  routes: FootprintRoute[];
  stats: { stations: number; distance: number; photos: number };
  active?: boolean;
}) {
  const [selected, setSelected] = useState<FootprintPlace | null>(null);
  const close = useCallback(() => setSelected(null), []);

  return (
    <>
      <FootprintsMap
        places={places}
        routes={routes}
        stats={stats}
        active={active}
        onSelect={setSelected}
      />
      <FootprintSheet place={selected} onClose={close} />
    </>
  );
}
