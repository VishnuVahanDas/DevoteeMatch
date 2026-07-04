"use client";

import React from "react";

export function Input({ className = "", ...props }) {
  return (
    <input
      className={`sacred-input w-full rounded-xl px-4 py-3 text-[15px] placeholder:text-[#6B5B4F]/70 ${className}`}
      {...props}
    />
  );
}

export function Label({ children, className = "", ...props }) {
  return (
    <label 
      className={`block text-sm font-medium text-[#3F2A1E] mb-1.5 ${className}`} 
      {...props}
    >
      {children}
    </label>
  );
}
