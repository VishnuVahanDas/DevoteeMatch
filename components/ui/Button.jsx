"use client";

import React from "react";

export function Button({ 
  children, 
  variant = "primary", 
  size = "md", 
  className = "", 
  disabled = false, 
  ...props 
}) {
  const base = "sacred-button inline-flex items-center justify-center font-medium rounded-full transition-all focus:outline-none focus:ring-2 focus:ring-offset-2 disabled:opacity-60 disabled:cursor-not-allowed";

  const variants = {
    primary: "sacred-button-primary px-6 py-3 text-sm",
    accent: "sacred-button-accent px-6 py-3 text-sm text-white",
    outline: "border border-[#3F2A1E]/70 hover:bg-[#3F2A1E] hover:text-white px-6 py-3 text-sm",
    ghost: "hover:bg-[#E8DFD0] text-[#3F2A1E] px-5 py-2 text-sm",
  };

  const sizes = {
    sm: "text-sm py-2 px-5",
    md: "",
    lg: "text-base py-3.5 px-8",
  };

  return (
    <button 
      className={`${base} ${variants[variant] || variants.primary} ${sizes[size]} ${className}`}
      disabled={disabled}
      {...props}
    >
      {children}
    </button>
  );
}
