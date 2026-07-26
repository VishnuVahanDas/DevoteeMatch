"use client";

import Link from "next/link";
import { Columns3, X } from "lucide-react";
import { useCompareSelection } from "./CompareSelection";

export default function CompareSelectedBar() {
  const { selectedIds, clear } = useCompareSelection();

  if (selectedIds.length < 2) return null;

  const href = `/dashboard/admin/compare?ids=${selectedIds.map(encodeURIComponent).join(",")}`;

  return (
    <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 sacred-card w-[calc(100vw-2rem)] max-w-md sm:w-auto sm:max-w-none px-6 py-4 rounded-2xl sm:rounded-full shadow-lg flex flex-wrap items-center justify-center gap-3 sm:gap-4">
      <span className="text-sm font-medium">
        {selectedIds.length} profile{selectedIds.length > 1 ? "s" : ""} selected
      </span>
      <Link
        href={href}
        className="sacred-button sacred-button-primary px-5 py-2 rounded-full text-sm inline-flex items-center gap-2"
      >
        <Columns3 size={16} /> Compare Selected
      </Link>
      <button
        type="button"
        onClick={clear}
        className="text-sm text-[#6B5B4F] hover:underline inline-flex items-center gap-1"
      >
        <X size={14} /> Clear
      </button>
    </div>
  );
}
