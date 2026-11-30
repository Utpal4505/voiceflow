"use client";

import React from "react";
import { motion } from "framer-motion";
import { triggerDownloadToast } from "./DownloadToast";
import { WindowsIcon, MicrosoftStoreIcon, DOWNLOAD_URLS } from "./PlatformIcons";
import { trackDownloadClicked, trackExternalLinkClicked } from "../lib/analytics";

export default function Hero() {
  return (
    <section className="relative pt-16 pb-12 sm:pt-24 sm:pb-16 lg:pt-32 lg:pb-20 text-center text-white">
      <div className="relative mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
        {/* Bold Confident Headline with Living Animated Underline (0 to 100%) */}
        <motion.h1
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="mx-auto max-w-4xl text-5xl sm:text-7xl lg:text-8xl font-black tracking-tight text-white leading-[1.08]"
        >
          Stop typing. <br className="hidden sm:inline" />
          <span className="relative inline-block mt-1 sm:mt-2">
            Start speaking.
            <motion.svg
              className="absolute -bottom-2 sm:-bottom-3 left-0 w-full overflow-visible pointer-events-none"
              viewBox="0 0 320 14"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <motion.path
                d="M3 11C75 4 240 3 317 10"
                stroke="#FF5722"
                strokeWidth="4"
                strokeLinecap="round"
                initial={{ pathLength: 0, opacity: 0 }}
                animate={{ pathLength: 1, opacity: 1 }}
                transition={{ duration: 0.9, delay: 0.4, ease: "easeInOut" }}
              />
            </motion.svg>
          </span>
        </motion.h1>

        {/* Clear Universal Subtitle (Clean & Balanced Typography with Tactile Keycaps) */}
        <motion.p
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.15 }}
          className="mx-auto mt-6 sm:mt-8 max-w-2xl text-base sm:text-lg lg:text-xl leading-relaxed text-slate-400"
        >
          Just press{" "}
          <kbd className="inline-flex items-center justify-center rounded-md border border-white/20 bg-white/10 px-2 py-0.5 font-mono text-xs sm:text-sm font-semibold text-white shadow-xs align-baseline">
            Ctrl
          </kbd>{" "}
          +{" "}
          <kbd className="inline-flex items-center justify-center rounded-md border border-white/20 bg-white/10 px-2.5 py-0.5 font-mono text-xs sm:text-sm font-semibold text-white shadow-xs align-baseline">
            Space
          </kbd>{" "}
          and talk. VoiceFlow instantly types right at your cursor in any Windows app —
          100% offline, private, and lightning fast.
        </motion.p>

        {/* Inline Dual Windows Download CTAs (Microsoft Store + Direct GitHub Installer) */}
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.25 }}
          className="mt-8 sm:mt-10 flex flex-col items-center justify-center gap-4"
        >
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3.5 w-full sm:w-auto">
            <motion.a
              href={DOWNLOAD_URLS.microsoftStore}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() =>
                trackExternalLinkClicked("Microsoft Store (Hero)", DOWNLOAD_URLS.microsoftStore)
              }
              whileHover={{ scale: 1.02, y: -1 }}
              whileTap={{ scale: 0.98 }}
              className="flex items-center justify-center gap-3 rounded-2xl bg-white hover:bg-slate-100 h-14 px-7 text-base font-bold text-[#111827] shadow-[0_8px_30px_rgba(255,255,255,0.16)] transition-all cursor-pointer ring-1 ring-white/20"
            >
              <MicrosoftStoreIcon className="h-5 w-5 shrink-0" />
              <span>Microsoft Store</span>
              <span className="rounded-md bg-emerald-600/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                Recommended
              </span>
            </motion.a>

            <motion.a
              href={DOWNLOAD_URLS.windows}
              download
              onClick={() => {
                triggerDownloadToast("windows");
                trackDownloadClicked({
                  platform: "windows",
                  location: "hero",
                  url: DOWNLOAD_URLS.windows,
                });
              }}
              whileHover={{ scale: 1.02, y: -1 }}
              whileTap={{ scale: 0.98 }}
              className="flex items-center justify-center gap-3 rounded-2xl border border-white/15 bg-[#1D1D20] hover:bg-[#26262B] hover:border-white/25 h-14 px-7 text-base font-semibold text-white shadow-xl transition-all cursor-pointer"
            >
              <WindowsIcon className="h-5 w-5 shrink-0" />
              <span>Download for Windows</span>
              <span className="rounded-md bg-white/10 px-2 py-0.5 font-mono text-xs font-semibold text-slate-300">
                .exe
              </span>
            </motion.a>
          </div>

          <p className="text-xs sm:text-sm text-slate-500 font-medium">
            Windows 10 &amp; 11 (64-bit) • Signed Microsoft Store &amp; Direct Installer • 100% Offline
          </p>
        </motion.div>
      </div>
    </section>
  );
}
