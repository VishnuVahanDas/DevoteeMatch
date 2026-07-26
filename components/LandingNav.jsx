"use client";

import { useState } from "react";
import Link from "next/link";
import { DevotionalLogo } from "@/components/DevotionalLogo";
import { ArrowRight, Menu, X } from "lucide-react";

export function LandingNav() {
  const [open, setOpen] = useState(false);

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 bg-[#FDF8F0]/95 backdrop-blur-md border-b border-[#E8DFD0]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 sm:h-20 flex items-center justify-between">
        <Link href="/">
          <DevotionalLogo size="default" showTagline />
        </Link>

        <div className="hidden md:flex items-center gap-8 text-sm font-medium">
          <a href="#how" className="hover:text-[#9B2335] transition-colors">How it Works</a>
          <a href="#about" className="hover:text-[#9B2335] transition-colors">About</a>
          <a href="#temples" className="hover:text-[#9B2335] transition-colors">Temples</a>
        </div>

        <div className="hidden md:flex items-center gap-4">
          <Link
            href="/login"
            className="px-5 py-2 text-sm font-medium hover:text-[#9B2335] transition-colors"
          >
            Login
          </Link>
          <Link
            href="/signup"
            className="sacred-button px-6 py-2.5 rounded-full bg-[#9B2335] text-white text-sm font-medium hover:bg-[#7a1c29] flex items-center gap-2"
          >
            Begin Your Journey <ArrowRight size={16} />
          </Link>
        </div>

        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="md:hidden inline-flex items-center justify-center w-11 h-11 rounded-full border border-[#E8DFD0] text-[#3F2A1E]"
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
        >
          {open ? <X size={20} /> : <Menu size={20} />}
        </button>
      </div>

      {open && (
        <div className="md:hidden border-t border-[#E8DFD0] bg-[#FDF8F0] px-4 py-4 flex flex-col gap-1">
          <a href="#how" onClick={() => setOpen(false)} className="px-3 py-3 text-sm font-medium rounded-lg hover:bg-white">How it Works</a>
          <a href="#about" onClick={() => setOpen(false)} className="px-3 py-3 text-sm font-medium rounded-lg hover:bg-white">About</a>
          <a href="#temples" onClick={() => setOpen(false)} className="px-3 py-3 text-sm font-medium rounded-lg hover:bg-white">Temples</a>
          <div className="h-px bg-[#E8DFD0] my-2" />
          <Link href="/login" onClick={() => setOpen(false)} className="px-3 py-3 text-sm font-medium rounded-lg hover:bg-white">
            Login
          </Link>
          <Link
            href="/signup"
            onClick={() => setOpen(false)}
            className="sacred-button px-6 py-3 rounded-full bg-[#9B2335] text-white text-sm font-medium hover:bg-[#7a1c29] flex items-center justify-center gap-2 mt-1"
          >
            Begin Your Journey <ArrowRight size={16} />
          </Link>
        </div>
      )}
    </nav>
  );
}
