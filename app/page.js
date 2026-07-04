import Link from "next/link";
import { DevotionalLogo, LotusIcon } from "@/components/DevotionalLogo";
import { ArrowRight, Heart, Users, Shield } from "lucide-react";

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-[#FDF8F0] text-[#3F2A1E]">
      {/* Elegant Fixed Nav */}
      <nav className="fixed top-0 left-0 right-0 z-50 bg-[#FDF8F0]/95 backdrop-blur-md border-b border-[#E8DFD0]">
        <div className="max-w-6xl mx-auto px-6 h-20 flex items-center justify-between">
          <Link href="/">
            <DevotionalLogo size="default" showTagline />
          </Link>

          <div className="flex items-center gap-8 text-sm font-medium">
            <a href="#how" className="hover:text-[#9B2335] transition-colors">How it Works</a>
            <a href="#about" className="hover:text-[#9B2335] transition-colors">About</a>
            <a href="#temples" className="hover:text-[#9B2335] transition-colors">Temples</a>
          </div>

          <div className="flex items-center gap-4">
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
        </div>
      </nav>

      {/* Hero - Sacred & Moving */}
      <div className="pt-20 pb-16 px-6">
        <div className="max-w-5xl mx-auto pt-16 pb-12 text-center">
          <div className="flex justify-center mb-6">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white border border-[#E8DFD0] text-sm text-[#6B5B4F]">
              <LotusIcon size={16} className="text-[#FF7A1A]" />
              Hare Krishna
            </div>
          </div>

          <h1 className="text-6xl md:text-7xl font-semibold tracking-tighter leading-[1.05] mb-6">
            Find Your Eternal<br />Companion in<br />
            <span className="text-[#9B2335]">Krishna Consciousness</span>
          </h1>

          <p className="max-w-2xl mx-auto text-xl text-[#6B5B4F] leading-relaxed mb-10">
            DevoteeMatch by ISKCON Grihastha Devotees — Where devotion meets destiny in grihastha-ashrama.
            A sacred space for sincere devotees to find spiritually compatible life partners.
          </p>

          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link 
              href="/signup"
              className="sacred-button sacred-button-primary inline-flex items-center justify-center gap-3 px-10 py-4 rounded-full text-lg font-medium"
            >
              Begin Your Sacred Journey <ArrowRight />
            </Link>
            <Link 
              href="/login"
              className="inline-flex items-center justify-center gap-3 px-10 py-4 rounded-full text-lg font-medium border border-[#3F2A1E]/70 hover:bg-white transition-colors"
            >
              I am already a devotee
            </Link>
          </div>

          <p className="mt-6 text-sm text-[#6B5B4F]">
            Join now, Devotees building Krishna-centered marriages
          </p>
        </div>
      </div>

      {/* Trust Bar */}
      <div className="border-y border-[#E8DFD0] bg-white/60 py-5">
        <div className="max-w-5xl mx-auto px-6 flex flex-wrap justify-center items-center gap-x-12 gap-y-3 text-sm text-[#6B5B4F]">
          <div className="flex items-center gap-2">
            <Users size={18} className="text-[#9B2335]" /> <span><strong>.</strong> Devotees Matched</span>
          </div>
          <div className="flex items-center gap-2">
            <Heart size={18} className="text-[#9B2335]" /> <span><strong>.</strong> Weddings Blessed</span>
          </div>
          <div className="flex items-center gap-2">
            <Shield size={18} className="text-[#9B2335]" /> <span><strong>95%</strong> Report Deeper Spiritual Harmony</span>
          </div>
        </div>
      </div>

      {/* How it Works */}
      <div id="how" className="max-w-6xl mx-auto px-6 py-20">
        <div className="text-center mb-12">
          <div className="text-[#9B2335] text-sm tracking-[2px] font-medium mb-2">THE PATH TO GRHASTHA-ASHRAMA</div>
          <h2 className="text-5xl font-semibold tracking-tight">How It Works</h2>
        </div>

        <div className="grid md:grid-cols-4 gap-6">
          {[
            { num: "01", title: "Create Your Sacred Profile", desc: "Share your spiritual journey, sadhana, guru parampara, and heartfelt aspirations with reverence." },
            { num: "02", title: "Get Spiritually Matched", desc: "Our transparent algorithm finds devotees aligned in temple, initiation, chanting, and values." },
            { num: "03", title: "Express Interest with Humility", desc: "Reach out respectfully. A simple note of sincerity begins the sacred conversation." },
            { num: "04", title: "Begin Your Journey Together", desc: "When interests are mutual, connect with dignity and build a life centered on Krishna." },
          ].map((step, i) => (
            <div key={i} className="sacred-card p-8 rounded-2xl group">
              <div className="text-[#C9A961] text-sm font-mono mb-6 tracking-widest">{step.num}</div>
              <h3 className="text-2xl font-semibold tracking-tight mb-4 leading-tight">{step.title}</h3>
              <p className="text-[#6B5B4F] leading-relaxed text-[15px]">{step.desc}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Testimonials */}
      <div className="bg-white border-y border-[#E8DFD0] py-16">
        <div className="max-w-4xl mx-auto px-6">
          <div className="text-center mb-10">
            <h3 className="text-3xl font-semibold tracking-tight">Stories of Devotion</h3>
          </div>
          <div className="grid md:grid-cols-2 gap-8">
            {[
              {
                quote: "Through DevoteeMatch we found each other in the most unexpected yet perfectly aligned way. Our sadhana has only deepened together.",
                name: "Radha Kanta Dasa & Sita Priya Mataji",
                detail: "Matched • Married at ISKCON Mayapur"
              },
              {
                quote: "The emphasis on spiritual compatibility first made all the difference. We both chant 16 rounds and serve in the temple. Jai Srila Prabhupada.",
                name: "Nitai Gauranga Dasa & Ananda Mayi Mataji",
                detail: "Matched • Serving in Vrindavan"
              }
            ].map((t, i) => (
              <div key={i} className="sacred-card p-8 rounded-2xl">
                <p className="italic text-lg leading-relaxed mb-8">“{t.quote}”</p>
                <div>
                  <div className="font-medium">{t.name}</div>
                  <div className="text-sm text-[#6B5B4F] mt-0.5">{t.detail}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Final CTA */}
      <div className="py-20 text-center px-6">
        <div className="max-w-xl mx-auto">
          <LotusIcon size={42} className="mx-auto mb-6 text-[#9B2335]" />
          <h2 className="text-4xl font-semibold tracking-tight mb-4">Your spiritual partner awaits.</h2>
          <p className="text-[#6B5B4F] mb-8">Begin with humility and trust in the Lord&apos;s arrangement.</p>
          <Link 
            href="/signup" 
            className="sacred-button sacred-button-primary inline-flex items-center gap-3 px-10 py-4 rounded-full text-lg font-medium"
          >
            Create Your Profile <ArrowRight />
          </Link>
        </div>
      </div>

      {/* Footer */}
      <footer className="border-t border-[#E8DFD0] py-10 bg-white/70">
        <div className="max-w-6xl mx-auto px-6 text-sm flex flex-col md:flex-row gap-y-3 items-center justify-between text-[#6B5B4F]">
          <div className="flex items-center gap-2">
            <DevotionalLogo size="sm" /> 
            <span className="text-xs">•</span>
            <span>Jai Srila Prabhupada</span>
          </div>
          <div className="flex gap-6 text-xs">
            <span>Privacy &amp; Dignity First</span>
            <span>ISKCON Values</span>
            <span>For sincere devotees only</span>
          </div>
          <div className="text-xs">© DevoteeMatch by ISKCON Grihastha Devotees</div>
        </div>
      </footer>
    </div>
  );
}
