"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { toast } from "sonner";
import { Sparkles, ArrowRight, RotateCcw } from "lucide-react";
import { LotusIcon } from "@/components/DevotionalLogo";
import { launchSite } from "@/lib/site-actions";
import DarshanFrame from "./DarshanFrame";
import { DARSHAN, DEDICATION, LAUNCH_COPY } from "./dedication";

const PETAL_COLORS = ["#FF9F1C", "#FF7A1A", "#FFD23F", "#E0457B", "#C2185B", "#FFF8E7", "#B5179E"];
const PETAL_COUNT = 90;

function makePetals() {
  return Array.from({ length: PETAL_COUNT }, (_, i) => ({
    id: `${Date.now()}-${i}`,
    left: Math.random() * 100,
    size: 10 + Math.random() * 16,
    delay: Math.random() * 2.2,
    duration: 4.5 + Math.random() * 3.5,
    drift: (Math.random() - 0.5) * 180,
    rotate: (Math.random() - 0.5) * 720,
    color: PETAL_COLORS[i % PETAL_COLORS.length],
  }));
}

// Soft golden lights that float upward behind the darshan, like ghee lamps.
// Positions are index-based so server and client render the same markup.
const EMBERS = Array.from({ length: 14 }, (_, i) => ({
  left: (i * 37) % 100,
  delay: (i * 0.7) % 6,
  duration: 7 + (i % 5),
  size: 3 + (i % 4),
}));

const reveal = {
  hidden: { opacity: 0, y: 14, filter: "blur(4px)" },
  show: (i = 0) => ({
    opacity: 1,
    y: 0,
    filter: "blur(0px)",
    transition: { delay: 0.25 + i * 0.35, duration: 0.9, ease: "easeOut" },
  }),
};

export default function LaunchCeremony({ alreadyLaunched = false, launchedAtLabel = null }) {
  const reduceMotion = useReducedMotion();
  const [phase, setPhase] = useState(alreadyLaunched ? "launched" : "ready");
  const [petals, setPetals] = useState([]);
  const [burstKey, setBurstKey] = useState(0);
  const [isPending, startTransition] = useTransition();

  function celebrate() {
    if (!reduceMotion) {
      setPetals(makePetals());
      setBurstKey((k) => k + 1);
    }
    setPhase("done");
  }

  function handleLaunch() {
    startTransition(async () => {
      try {
        const result = await launchSite();
        if (!result?.success) {
          toast.error(result?.error || "Could not launch the site. Please try again.");
          return;
        }
        celebrate();
      } catch (err) {
        console.error(err);
        toast.error("Could not launch the site. Please try again.");
      }
    });
  }

  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-[#1E0A0D] text-[#FDF8F0]">
      {/* Temple glow */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(255,170,60,0.28),transparent_60%),radial-gradient(ellipse_at_bottom,rgba(155,35,53,0.55),transparent_65%)]" />
      <motion.div
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-[30%] h-[60vmax] w-[60vmax] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(255,200,110,0.22),transparent_60%)]"
        animate={reduceMotion ? undefined : { scale: [1, 1.08, 1], opacity: [0.7, 1, 0.7] }}
        transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
      />

      {/* Floating lamp lights */}
      {!reduceMotion &&
        EMBERS.map((e, i) => (
          <motion.span
            key={i}
            aria-hidden
            className="pointer-events-none absolute bottom-0 rounded-full bg-[#FFD27A] shadow-[0_0_12px_4px_rgba(255,190,90,0.6)]"
            style={{ left: `${e.left}%`, width: e.size, height: e.size }}
            initial={{ y: 0, opacity: 0 }}
            animate={{ y: "-105vh", opacity: [0, 0.9, 0.9, 0] }}
            transition={{ duration: e.duration, delay: e.delay, repeat: Infinity, ease: "linear" }}
          />
        ))}

      <main className="relative z-10 mx-auto flex max-w-5xl flex-col items-center px-5 pb-20 pt-12 sm:pt-16">
        <motion.div
          variants={reveal}
          initial="hidden"
          animate="show"
          custom={0}
          className="mb-8 inline-flex items-center gap-2 rounded-full border border-[#C9A961]/50 bg-white/5 px-4 py-1.5 text-sm tracking-wide text-[#F3D98B]"
        >
          <LotusIcon size={16} className="text-[#FF9F1C]" />
          {DEDICATION.eyebrow}
        </motion.div>

        {/* Darshan */}
        <div className="grid w-full max-w-3xl grid-cols-1 gap-10 sm:grid-cols-2 sm:gap-8">
          {[DARSHAN.gauraNitai, DARSHAN.prabhupada].map((d, i) => (
            <motion.div
              key={d.name}
              initial={{ opacity: 0, scale: 0.94, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ delay: 0.3 + i * 0.4, duration: 1.2, ease: "easeOut" }}
            >
              <DarshanFrame {...d} priority dark />
            </motion.div>
          ))}
        </div>

        {/* Dedication */}
        <section className="mt-14 max-w-2xl text-center">
          <motion.p variants={reveal} initial="hidden" animate="show" custom={2} className="text-sm uppercase tracking-[0.3em] text-[#E8DFD0]/70">
            {DEDICATION.opening}
          </motion.p>
          <motion.h1 variants={reveal} initial="hidden" animate="show" custom={3} className="mt-3 font-[family-name:var(--font-playfair)] text-4xl font-semibold text-[#F3D98B] sm:text-5xl">
            {DEDICATION.deities}
          </motion.h1>
          <motion.p variants={reveal} initial="hidden" animate="show" custom={4} className="mt-4 text-sm uppercase tracking-[0.3em] text-[#E8DFD0]/70">
            {DEDICATION.and}
          </motion.p>
          <motion.h2 variants={reveal} initial="hidden" animate="show" custom={5} className="mt-3 font-[family-name:var(--font-playfair)] text-2xl font-medium text-[#F3D98B] sm:text-3xl">
            {DEDICATION.acharya}
          </motion.h2>
          <motion.p variants={reveal} initial="hidden" animate="show" custom={6} className="mt-6 text-lg leading-relaxed text-[#FDF8F0]/90">
            {DEDICATION.offering}
          </motion.p>

          <motion.blockquote variants={reveal} initial="hidden" animate="show" custom={7} className="mx-auto mt-10 max-w-xl border-y border-[#C9A961]/30 py-6">
            {DEDICATION.vaishnavaPranama.map((line) => (
              <p key={line} className="font-[family-name:var(--font-playfair)] text-lg italic text-[#F3D98B]">
                {line}
              </p>
            ))}
            <p className="mt-3 text-sm leading-relaxed text-[#E8DFD0]/70">{DEDICATION.vaishnavaPranamaMeaning}</p>
          </motion.blockquote>
        </section>

        {/* Launch */}
        <motion.div variants={reveal} initial="hidden" animate="show" custom={8} className="relative mt-12 flex min-h-[180px] w-full flex-col items-center justify-start">
          <AnimatePresence mode="wait">
            {phase === "ready" && (
              <motion.div key="ready" exit={{ opacity: 0, scale: 0.9 }} className="relative">
                {!reduceMotion && (
                  <motion.span
                    aria-hidden
                    className="absolute inset-0 rounded-full bg-[#FFB347]"
                    animate={{ scale: [1, 1.35], opacity: [0.55, 0] }}
                    transition={{ duration: 1.8, repeat: Infinity, ease: "easeOut" }}
                  />
                )}
                <button
                  type="button"
                  onClick={handleLaunch}
                  disabled={isPending}
                  className="relative inline-flex items-center gap-3 rounded-full bg-gradient-to-r from-[#FF9F1C] via-[#FF7A1A] to-[#9B2335] px-10 py-5 text-lg font-semibold text-white shadow-[0_10px_40px_-5px_rgba(255,140,40,0.7)] transition-transform hover:scale-[1.03] focus:outline-none focus-visible:ring-4 focus-visible:ring-[#F3D98B]/60 disabled:cursor-wait disabled:opacity-80"
                >
                  <Sparkles className="h-5 w-5" aria-hidden />
                  {isPending ? LAUNCH_COPY.launching : LAUNCH_COPY.button}
                </button>
              </motion.div>
            )}

            {phase === "launched" && (
              <motion.div key="launched" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-col items-center gap-4 text-center">
                <p className="text-[#E8DFD0]/80">
                  DevoteeMatch is already open{launchedAtLabel ? ` (launched ${launchedAtLabel})` : ""}.
                </p>
                <div className="flex flex-wrap justify-center gap-3">
                  <button
                    type="button"
                    onClick={celebrate}
                    className="inline-flex items-center gap-2 rounded-full border border-[#C9A961]/60 px-6 py-3 text-sm text-[#F3D98B] hover:bg-white/5"
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden />
                    Replay the ceremony
                  </button>
                  <Link href="/dashboard/admin/site" className="inline-flex items-center gap-2 rounded-full bg-white/10 px-6 py-3 text-sm text-[#FDF8F0] hover:bg-white/15">
                    Site status &amp; maintenance
                  </Link>
                </div>
              </motion.div>
            )}

            {phase === "done" && (
              <motion.div
                key="done"
                initial={{ opacity: 0, y: 20, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ delay: reduceMotion ? 0 : 0.8, duration: 1, ease: "easeOut" }}
                className="flex flex-col items-center text-center"
                role="status"
              >
                <h3 className="font-[family-name:var(--font-playfair)] text-3xl font-semibold text-[#F3D98B] sm:text-4xl">
                  {LAUNCH_COPY.doneTitle}
                </h3>
                <p className="mt-3 max-w-xl text-[#FDF8F0]/90">{LAUNCH_COPY.doneSubtitle}</p>
                <Link
                  href="/"
                  className="mt-7 inline-flex items-center gap-2 rounded-full bg-[#FDF8F0] px-8 py-4 font-semibold text-[#9B2335] shadow-lg transition-transform hover:scale-[1.03]"
                >
                  {LAUNCH_COPY.enter}
                  <ArrowRight className="h-5 w-5" aria-hidden />
                </Link>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>

        <motion.footer variants={reveal} initial="hidden" animate="show" custom={9} className="mt-16 text-center text-sm text-[#E8DFD0]/60">
          {DEDICATION.mahamantra.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </motion.footer>
      </main>

      {/* Golden light burst */}
      <AnimatePresence>
        {burstKey > 0 && (
          <motion.div
            key={burstKey}
            aria-hidden
            className="pointer-events-none fixed left-1/2 top-1/2 z-20 h-[40vmax] w-[40vmax] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(255,230,160,0.95),rgba(255,170,60,0.5)_35%,transparent_70%)]"
            initial={{ scale: 0, opacity: 1 }}
            animate={{ scale: 4, opacity: 0 }}
            transition={{ duration: 2.2, ease: "easeOut" }}
          />
        )}
      </AnimatePresence>

      {/* Flower shower */}
      <div aria-hidden className="pointer-events-none fixed inset-0 z-30 overflow-hidden">
        {petals.map((p) => (
          <motion.span
            key={p.id}
            className="absolute top-0 block"
            style={{
              left: `${p.left}%`,
              width: p.size,
              height: p.size * 0.7,
              backgroundColor: p.color,
              borderRadius: "70% 0 70% 0",
              boxShadow: "inset -2px -2px 4px rgba(0,0,0,0.15)",
            }}
            initial={{ y: "-10vh", x: 0, rotate: 0, opacity: 0 }}
            animate={{ y: "110vh", x: p.drift, rotate: p.rotate, opacity: [0, 1, 1, 0.9] }}
            transition={{ delay: p.delay, duration: p.duration, ease: "easeIn" }}
          />
        ))}
      </div>
    </div>
  );
}
