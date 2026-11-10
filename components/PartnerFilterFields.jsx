// Shared "Must match / Preferred / No preference" partner-filter inputs.
// Rendered inside a <form> on both Discover and the profile's Partner
// Preferences section; parsed by parsePartnerFiltersFromFormData.
// No hooks, so it works in server and client trees alike.

import {
  PRIORITY_OPTIONS,
  PRIORITIES,
  HEIGHT_OPTIONS,
  PARTNER_MARITAL_STATUS_OPTIONS,
  DIET_OPTIONS,
  MOTHER_TONGUE_OPTIONS,
  INITIATION_OPTIONS,
  MIN_COMPATIBILITY_OPTIONS,
} from "@/lib/partner-filters";

function PriorityPicker({ name, value }) {
  return (
    <div className="flex flex-wrap gap-1.5" role="radiogroup">
      {PRIORITY_OPTIONS.map((option) => (
        <label
          key={option.value}
          className="cursor-pointer rounded-full border border-[#E8DFD0] px-3 py-1 text-xs text-[#6B5B4F] hover:bg-[#FDF8F0] has-[:checked]:border-[#9B2335] has-[:checked]:bg-[#FFF0F1] has-[:checked]:text-[#9B2335] has-[:checked]:font-medium has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[#9B2335]/40"
        >
          <input
            type="radio"
            name={name}
            value={option.value}
            defaultChecked={(value || PRIORITIES.NONE) === option.value}
            className="sr-only"
          />
          {option.label}
        </label>
      ))}
    </div>
  );
}

function FilterRow({ title, hint, priorityName, priority, children }) {
  return (
    <div className="rounded-2xl border border-[#E8DFD0] bg-[#FFFDF8] p-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-3">
        <div>
          <div className="text-sm font-medium">{title}</div>
          {hint ? <div className="text-xs text-[#6B5B4F]">{hint}</div> : null}
        </div>
        <PriorityPicker name={priorityName} value={priority} />
      </div>
      {children}
    </div>
  );
}

function ChipCheckboxes({ name, options, selected }) {
  const chosen = new Set(selected || []);
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((option) => (
        <label
          key={option.value}
          className="cursor-pointer rounded-full border border-[#E8DFD0] bg-white px-3 py-1 text-xs text-[#6B5B4F] hover:bg-[#FDF8F0] has-[:checked]:border-[#C9A961] has-[:checked]:bg-[#FFF7E6] has-[:checked]:text-[#3E2C22] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[#9B2335]/40"
        >
          <input
            type="checkbox"
            name={name}
            value={option.value}
            defaultChecked={chosen.has(option.value)}
            className="sr-only"
          />
          {option.label}
        </label>
      ))}
    </div>
  );
}

function RangeSelects({ minName, maxName, minValue, maxValue, options, unit }) {
  const select = (name, value, placeholder) => (
    <select
      name={name}
      defaultValue={value ?? ""}
      aria-label={`${placeholder} ${unit}`}
      className="sacred-input w-full rounded-xl px-3 py-2 text-sm"
    >
      <option value="">{placeholder}</option>
      {options.map((o) => (
        <option key={o.value} value={o.value}>{o.label}</option>
      ))}
    </select>
  );

  return (
    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
      {select(minName, minValue, "From")}
      <span className="text-xs text-[#6B5B4F]">to</span>
      {select(maxName, maxValue, "To")}
    </div>
  );
}

const AGE_OPTIONS = Array.from({ length: 82 }, (_, i) => ({ value: String(18 + i), label: `${18 + i} yrs` }));

export default function PartnerFilterFields({ filters, viewerHasGotra = false }) {
  const f = filters;

  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <FilterRow title="Age" priorityName="pf_age_priority" priority={f.age.priority}>
        <RangeSelects
          minName="pf_age_min"
          maxName="pf_age_max"
          minValue={f.age.min}
          maxValue={f.age.max}
          options={AGE_OPTIONS}
          unit="age"
        />
      </FilterRow>

      <FilterRow title="Height" priorityName="pf_height_priority" priority={f.height.priority}>
        <RangeSelects
          minName="pf_height_min"
          maxName="pf_height_max"
          minValue={f.height.min}
          maxValue={f.height.max}
          options={HEIGHT_OPTIONS}
          unit="height"
        />
      </FilterRow>

      <FilterRow title="Marital status" priorityName="pf_marital_priority" priority={f.maritalStatus.priority}>
        <ChipCheckboxes name="pf_marital" options={PARTNER_MARITAL_STATUS_OPTIONS} selected={f.maritalStatus.values} />
      </FilterRow>

      <FilterRow title="Diet" priorityName="pf_diet_priority" priority={f.diet.priority}>
        <ChipCheckboxes name="pf_diet" options={DIET_OPTIONS} selected={f.diet.values} />
      </FilterRow>

      <FilterRow title="Initiation status" priorityName="pf_initiation_priority" priority={f.initiation.priority}>
        <ChipCheckboxes name="pf_initiation" options={INITIATION_OPTIONS} selected={f.initiation.values} />
      </FilterRow>

      <div className="rounded-2xl border border-[#E8DFD0] bg-[#FFFDF8] p-4">
        <label htmlFor="pf_min_compat" className="block text-sm font-medium">Minimum compatibility</label>
        <div className="text-xs text-[#6B5B4F] mb-3">Hide profiles below this compatibility score.</div>
        <select
          id="pf_min_compat"
          name="pf_min_compat"
          defaultValue={String(f.minCompatibility || 0)}
          className="sacred-input w-full rounded-xl px-3 py-2 text-sm"
        >
          {MIN_COMPATIBILITY_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </div>

      <FilterRow title="Mother tongue" priorityName="pf_tongue_priority" priority={f.motherTongue.priority}>
        <ChipCheckboxes name="pf_tongue" options={MOTHER_TONGUE_OPTIONS} selected={f.motherTongue.values} />
      </FilterRow>

      <div className="grid gap-3">
        <FilterRow
          title="Education"
          hint="Keywords, comma separated — e.g. B.Tech, MBA, Doctor"
          priorityName="pf_education_priority"
          priority={f.education.priority}
        >
          <input
            type="text"
            name="pf_education"
            defaultValue={f.education.keywords}
            maxLength={200}
            placeholder="B.Tech, M.A., MBBS..."
            className="sacred-input w-full rounded-xl px-3 py-2 text-sm"
          />
        </FilterRow>

        <FilterRow
          title="Community / caste"
          hint="Keywords, comma separated — e.g. Yadav, Brahmin"
          priorityName="pf_community_priority"
          priority={f.community.priority}
        >
          <input
            type="text"
            name="pf_community"
            defaultValue={f.community.keywords}
            maxLength={200}
            placeholder="Yadav, Agarwal..."
            className="sacred-input w-full rounded-xl px-3 py-2 text-sm"
          />
        </FilterRow>
      </div>

      <FilterRow
        title="Different gotra"
        hint={
          viewerHasGotra
            ? "Avoid profiles with the same gotra as yours."
            : "Add your gotra in My Profile → Social & Astrological for this to take effect."
        }
        priorityName="pf_gotra_priority"
        priority={f.gotra.priority}
      />

      <p className="lg:col-span-2 text-xs text-[#6B5B4F]">
        <strong className="font-medium">Must match</strong> hides profiles that don&apos;t match or haven&apos;t filled in that detail.{" "}
        <strong className="font-medium">Preferred</strong> hides no one, but profiles matching more of your preferences appear first.
      </p>
    </div>
  );
}
