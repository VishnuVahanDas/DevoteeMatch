import { Sparkles } from 'lucide-react';

export default function TempleRecommendationBadge({ className }) {
  return (
    <span
      className={
        className ||
        'inline-flex items-center gap-1 rounded-full border border-[#C9A961]/40 bg-[#FFF7E6] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[1.2px] text-[#9B2335]'
      }
    >
      <Sparkles size={11} /> Recommended by Temple
    </span>
  );
}
