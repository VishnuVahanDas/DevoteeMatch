"use client";

import { useCompareSelection } from "./CompareSelection";

export default function CompareCheckbox({ profileId }) {
  const { selectedIds, toggle, maxProfiles } = useCompareSelection();
  const checked = selectedIds.includes(profileId);
  const disabled = !checked && selectedIds.length >= maxProfiles;

  return (
    <label
      className={`inline-flex items-center gap-2 text-sm rounded-full border px-4 py-2 transition-colors ${
        checked
          ? "border-[#9B2335] bg-[#FFF7F5] text-[#9B2335]"
          : "border-[#E8DFD0] text-[#3F2A1E]"
      } ${disabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer hover:bg-[#FDF8F0]"}`}
    >
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={() => toggle(profileId)}
        className="h-4 w-4 rounded border-[#E8DFD0] text-[#9B2335] focus:ring-[#9B2335]"
      />
      Select to Compare
    </label>
  );
}
