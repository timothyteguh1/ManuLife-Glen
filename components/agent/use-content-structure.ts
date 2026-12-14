"use client";

import { useEffect, useState } from "react";
import { fetchContentStructure, type ContentSection } from "@/lib/contentStructure";

// Struktur menu materi untuk sisi agent: sub-bagian yang disembunyikan
// admin dibuang di sini, sehingga tidak muncul di menu mana pun.
export function useContentStructure() {
  const [structure, setStructure] = useState<ContentSection[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const data = await fetchContentStructure();
      if (cancelled) return;
      setStructure(
        data.map((section) => ({
          ...section,
          categories: section.categories.filter((c) => !c.is_hidden),
        }))
      );
      setIsLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return { structure, isLoading };
}
