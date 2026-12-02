"use client";
import { useEffect } from "react";
import { useDndContext } from "@dnd-kit/core";

/**
 * Sürükleme ekrana yansımadan bırakılırsa (çok hızlı fiske veya meşgul sayfa) dnd-kit onDragStart'ı çağırır
 * ama onDragEnd ve onDragCancel'ı çağırmaz. Kütüphanede sürükleme kalmadıysa sayfadaki durum da temizlenir.
 * DndContext içine konur; reset sabit bir işlev olmalı.
 */
export function DragGuard({ dragging, reset }: { dragging: boolean; reset: () => void }) {
  const { active } = useDndContext();
  const stale = dragging && !active;
  useEffect(() => {
    if (stale) reset();
  }, [stale, reset]);
  return null;
}
