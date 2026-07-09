"use client";

import { useState } from "react";

export default function InitiationFields({ defaultChecked = false, defaultDikshaYear = '' }) {
  const [isInitiated, setIsInitiated] = useState(Boolean(defaultChecked));

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3 rounded-2xl border border-[#E8DFD0] bg-white px-4 py-3">
        <input
          type="checkbox"
          name="isInitiated"
          id="isInitiated"
          checked={isInitiated}
          onChange={(event) => setIsInitiated(event.target.checked)}
          className="mt-1 w-4 h-4 accent-[#9B2335]"
        />
        <div>
          <label htmlFor="isInitiated" className="text-sm font-medium">I am initiated</label>
          <p className="text-xs text-[#6B5B4F] mt-1">This helps devotees understand your spiritual background at a glance.</p>
        </div>
      </div>

      {isInitiated ? (
        <div>
          <label htmlFor="dikshaYear" className="block text-sm font-medium mb-1.5">Diksha Year</label>
          <input
            id="dikshaYear"
            name="dikshaYear"
            type="number"
            defaultValue={defaultDikshaYear}
            placeholder="e.g. 2020"
            min={1900}
            max={2100}
            step={1}
            className="sacred-input w-full rounded-xl px-4 py-3 max-w-xs"
          />
          <p className="text-xs text-[#6B5B4F] mt-1">The year you received initiation (diksha).</p>
        </div>
      ) : null}
    </div>
  );
}
