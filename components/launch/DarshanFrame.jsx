import Image from "next/image";

/**
 * An arched, gold-bordered temple frame around a darshan photo, with the name
 * and pranama mantra beneath it.
 */
export default function DarshanFrame({ src, alt, name, title, pranama, objectPosition = "center", priority = false, dark = false }) {
  const lines = Array.isArray(pranama) ? pranama : pranama ? [pranama] : [];

  return (
    <figure className="flex flex-col items-center text-center">
      <div className="relative w-full rounded-t-[999px] rounded-b-3xl p-[3px] bg-gradient-to-b from-[#F3D98B] via-[#C9A961] to-[#8C6A2B] shadow-[0_0_60px_-10px_rgba(255,190,90,0.55)]">
        <div className={`relative w-full aspect-[3/4] overflow-hidden rounded-t-[999px] rounded-b-[22px] bg-[#2A0E12]`}>
          <Image
            src={src}
            alt={alt}
            fill
            priority={priority}
            sizes="(max-width: 768px) 90vw, 40vw"
            className="object-cover"
            style={{ objectPosition }}
          />
          <div className="pointer-events-none absolute inset-0 rounded-t-[999px] rounded-b-[22px] ring-1 ring-inset ring-white/20" />
        </div>
      </div>
      <figcaption className="mt-4 space-y-1">
        <p className={`font-[family-name:var(--font-playfair)] text-xl sm:text-2xl font-semibold ${dark ? "text-[#F3D98B]" : "text-[#9B2335]"}`}>
          {name}
        </p>
        {title ? (
          <p className={`text-xs uppercase tracking-[0.2em] ${dark ? "text-[#E8DFD0]/70" : "text-[#6B5B4F]"}`}>{title}</p>
        ) : null}
        {lines.map((line) => (
          <p key={line} className={`text-sm italic ${dark ? "text-[#E8DFD0]/80" : "text-[#6B5B4F]"}`}>
            {line}
          </p>
        ))}
      </figcaption>
    </figure>
  );
}
