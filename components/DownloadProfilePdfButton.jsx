"use client";

import { useState } from "react";
import { FileDown, Loader2 } from "lucide-react";
import { toast } from "sonner";

export default function DownloadProfilePdfButton({ profileId, profileName }) {
  const [isDownloading, setIsDownloading] = useState(false);

  const handleDownload = async () => {
    if (isDownloading) return;
    setIsDownloading(true);

    try {
      const response = await fetch(`/api/admin/profile-pdf/${profileId}`);

      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(body?.error || "Could not generate the PDF.");
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `devotee-profile-${profileId}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (error) {
      toast.error(error.message || "Something went wrong while preparing the PDF.");
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <button
      type="button"
      onClick={handleDownload}
      disabled={isDownloading}
      aria-label={`Download PDF profile for ${profileName}`}
      className="w-full inline-flex items-center justify-center gap-2 rounded-full border border-[#D4AF37]/50 bg-[#FFFBF0] px-5 py-3 text-sm font-medium text-[#800020] hover:bg-[#FFF7E0] disabled:opacity-60 disabled:cursor-wait transition-colors"
    >
      {isDownloading ? <Loader2 size={16} className="animate-spin" /> : <FileDown size={16} />}
      {isDownloading ? "Preparing PDF..." : "Download Profile PDF"}
    </button>
  );
}
