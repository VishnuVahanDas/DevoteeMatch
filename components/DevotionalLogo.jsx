import React from "react";

export function DevotionalLogo({ size = "default", showTagline = false }) {
  const sizes = {
    sm: { icon: 28, text: "text-xl" },
    default: { icon: 36, text: "text-2xl" },
    lg: { icon: 52, text: "text-4xl" },
  };
  const s = sizes[size] || sizes.default;

  return (
    <div className="flex items-center gap-3">
      {/* Stylized Lotus */}
      <div className="relative" style={{ width: s.icon, height: s.icon }}>
        <svg
          viewBox="0 0 48 48"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="w-full h-full"
        >
          {/* Outer petals */}
          <path
            d="M24 8 C30 14, 36 20, 36 26 C36 32, 30 38, 24 38"
            stroke="#C9A961"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <path
            d="M24 8 C18 14, 12 20, 12 26 C12 32, 18 38, 24 38"
            stroke="#C9A961"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          {/* Inner layers */}
          <path
            d="M24 13 C28 17, 31 22, 31 26 C31 30, 28 34, 24 34"
            stroke="#FF7A1A"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M24 13 C20 17, 17 22, 17 26 C17 30, 20 34, 24 34"
            stroke="#FF7A1A"
            strokeWidth="2"
            strokeLinecap="round"
          />
          {/* Center */}
          <circle cx="24" cy="26" r="4.5" fill="#9B2335" />
          <circle cx="24" cy="26" r="2" fill="#FDF8F0" />
        </svg>
      </div>

      <div>
        <div className={`font-semibold tracking-tight text-[#3F2A1E] ${s.text}`}>
          DevoteeMatch
        </div>
        {showTagline && (
          <div className="text-[10px] leading-[1.35] text-[#6B5B4F] tracking-[1.2px] font-medium max-w-[12rem]">
            BY ISKCON GORAKHPUR GRIHASTHA DEVOTEES
          </div>
        )}
      </div>
    </div>
  );
}

export function LotusIcon({ className = "", size = 20 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M12 4c3 3 5 6 5 9 0 3-2 6-5 6" />
      <path d="M12 4c-3 3-5 6-5 9 0 3 2 6 5 6" />
      <path d="M12 8c1.8 1.5 3 4 3 6" />
      <path d="M12 8c-1.8 1.5-3 4-3 6" />
      <circle cx="12" cy="14" r="1.8" />
    </svg>
  );
}
