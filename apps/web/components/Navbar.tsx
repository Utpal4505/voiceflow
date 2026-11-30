"use client";

import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronDown, Download, ExternalLink, Menu, X } from "lucide-react";
import { triggerDownloadToast } from "./DownloadToast";
import { VoiceFlowLogo } from "./VoiceFlowLogo";
import { WindowsIcon, MicrosoftStoreIcon, DOWNLOAD_URLS } from "./PlatformIcons";
import { trackDownloadClicked, trackEvent, trackExternalLinkClicked } from "../lib/analytics";

export default function Navbar() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [downloadMenuOpen, setDownloadMenuOpen] = useState(false);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const navLinks = [
    { label: "Features", href: "#features" },
    { label: "How It Works", href: "#how-it-works" },
    { label: "Comparison", href: "#comparison" },
    { label: "Security", href: "#smartscreen" },
    { label: "FAQ", href: "#faq" },
  ];

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 20);
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    if (!downloadMenuOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDownloadMenuOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setDownloadMenuOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [downloadMenuOpen]);

  return (
    <header
      className={`sticky top-0 z-50 w-full transition-all duration-300 ${
        scrolled ? "pt-2 sm:pt-3 pb-2" : "pt-3 sm:pt-4 pb-2"
      }`}
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        {/* Floating Glass Capsule Nav Container */}
        <div
          className={`flex items-center justify-between rounded-2xl border border-white/10 bg-[#181818]/90 backdrop-blur-xl px-4 sm:px-5 py-2.5 shadow-2xl transition-all duration-300 ${
            scrolled
              ? "shadow-[0_8px_32px_rgba(0,0,0,0.65)] border-white/15"
              : "shadow-xl"
          }`}
        >
          {/* Left: Brand Identity */}
          <a href="#" className="flex items-center gap-2.5 group">
            <div className="transition-transform group-hover:scale-105 filter drop-shadow-md">
              <VoiceFlowLogo className="h-8 w-8" />
            </div>
            <span className="text-sm sm:text-base font-bold tracking-tight text-white font-sans">
              VoiceFlow
            </span>
          </a>

          {/* Center: Interactive Nav Links with Framer Motion Sliding Pill */}
          <nav
            onMouseLeave={() => setHoveredIdx(null)}
            className="hidden md:flex items-center gap-1 relative"
          >
            {navLinks.map((link, idx) => {
              const isHovered = hoveredIdx === idx;
              return (
                <a
                  key={link.label}
                  href={link.href}
                  onClick={() => trackEvent("nav_link_clicked", { label: link.label, href: link.href })}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  className="relative px-3.5 py-1.5 text-xs font-medium transition-colors font-sans"
                >
                  {isHovered && (
                    <motion.div
                      layoutId="navbarHoverPill"
                      className="absolute inset-0 rounded-xl bg-white/10 border border-white/10 shadow-xs"
                      transition={{ type: "spring", stiffness: 400, damping: 30 }}
                    />
                  )}
                  <span
                    className={`relative z-10 transition-colors ${
                      isHovered ? "text-white font-semibold" : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    {link.label}
                  </span>
                </a>
              );
            })}
          </nav>

          {/* Right: Split Microsoft Store Primary CTA + GitHub Download Dropdown */}
          <div ref={dropdownRef} className="hidden sm:flex items-center relative">
            <div className="inline-flex items-center rounded-xl bg-white shadow-[0_2px_14px_rgba(255,255,255,0.14)] ring-1 ring-white/25 overflow-hidden">
              <a
                href={DOWNLOAD_URLS.microsoftStore}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  setDownloadMenuOpen(false);
                  trackExternalLinkClicked("Microsoft Store (Navbar)", DOWNLOAD_URLS.microsoftStore);
                }}
                className="flex items-center gap-2 pl-3.5 pr-3 py-1.5 text-xs font-semibold text-[#111827] hover:bg-slate-100 transition-colors cursor-pointer font-sans"
              >
                <MicrosoftStoreIcon className="h-3.5 w-3.5 shrink-0" />
                <span>Download</span>
              </a>

              <div className="h-4 w-px bg-slate-900/15" />

              <button
                type="button"
                onClick={() => setDownloadMenuOpen((prev) => !prev)}
                aria-expanded={downloadMenuOpen}
                aria-haspopup="menu"
                aria-label="More download options"
                className="flex items-center justify-center px-2 py-1.5 text-[#111827] hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform duration-200 ${
                    downloadMenuOpen ? "rotate-180" : ""
                  }`}
                />
              </button>
            </div>

            <AnimatePresence>
              {downloadMenuOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 6, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 6, scale: 0.97 }}
                  transition={{ duration: 0.16, ease: "easeOut" }}
                  role="menu"
                  className="absolute right-0 top-full mt-2.5 w-72 rounded-2xl border border-white/12 bg-[#161618]/95 backdrop-blur-2xl p-1.5 shadow-[0_24px_56px_rgba(0,0,0,0.85)] z-50"
                >
                  <a
                    href={DOWNLOAD_URLS.microsoftStore}
                    target="_blank"
                    rel="noopener noreferrer"
                    role="menuitem"
                    onClick={() => {
                      setDownloadMenuOpen(false);
                      trackExternalLinkClicked(
                        "Microsoft Store (Navbar Dropdown)",
                        DOWNLOAD_URLS.microsoftStore
                      );
                    }}
                    className="flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-white/[0.08] transition-colors group"
                  >
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.05]">
                      <MicrosoftStoreIcon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-semibold text-white">Microsoft Store</span>
                        <span className="rounded bg-emerald-500/15 border border-emerald-500/25 px-1.5 py-0.5 text-[10px] font-medium text-emerald-400 leading-none">
                          Recommended
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-400 truncate">
                        Signed MSIX • Automatic updates
                      </p>
                    </div>
                    <ExternalLink className="h-3.5 w-3.5 text-slate-500 group-hover:text-slate-300 shrink-0" />
                  </a>

                  <a
                    href={DOWNLOAD_URLS.windows}
                    download
                    role="menuitem"
                    onClick={() => {
                      setDownloadMenuOpen(false);
                      triggerDownloadToast("windows");
                      trackDownloadClicked({
                        platform: "windows",
                        location: "navbar",
                        url: DOWNLOAD_URLS.windows,
                      });
                    }}
                    className="flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-white/[0.08] transition-colors group"
                  >
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.05]">
                      <WindowsIcon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-semibold text-white">GitHub Installer</span>
                        <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-slate-300 leading-none">
                          .exe
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-400 truncate">
                        Direct Windows setup (~25 MB)
                      </p>
                    </div>
                    <Download className="h-3.5 w-3.5 text-slate-500 group-hover:text-slate-300 shrink-0" />
                  </a>

                  <div className="my-1.5 h-px bg-white/[0.08]" />

                  <a
                    href={DOWNLOAD_URLS.releases}
                    target="_blank"
                    rel="noopener noreferrer"
                    role="menuitem"
                    onClick={() => {
                      setDownloadMenuOpen(false);
                      trackExternalLinkClicked("GitHub Releases (Navbar Dropdown)", DOWNLOAD_URLS.releases);
                    }}
                    className="flex items-center justify-between rounded-xl px-3 py-2 text-[11px] font-medium text-slate-400 hover:text-white hover:bg-white/[0.06] transition-colors"
                  >
                    <span>All GitHub Releases &amp; Portable .zip</span>
                    <ExternalLink className="h-3 w-3 shrink-0" />
                  </a>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Mobile Hamburger & Direct Store Button */}
          <div className="flex items-center gap-2 sm:hidden">
            <a
              href={DOWNLOAD_URLS.microsoftStore}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() =>
                trackExternalLinkClicked("Microsoft Store (Mobile Header)", DOWNLOAD_URLS.microsoftStore)
              }
              className="flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1 text-xs font-bold text-[#111827]"
            >
              <MicrosoftStoreIcon className="h-3.5 w-3.5 shrink-0" />
              <span>Download</span>
            </a>
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-slate-300 hover:text-white cursor-pointer"
              aria-label="Toggle Navigation"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              initial={{ opacity: 0, y: -8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.98 }}
              transition={{ duration: 0.2 }}
              className="mt-2 rounded-2xl border border-white/10 bg-[#181818]/95 backdrop-blur-xl sm:hidden p-4 space-y-2 shadow-2xl"
            >
              {navLinks.map((link) => (
                <a
                  key={link.label}
                  href={link.href}
                  onClick={() => {
                    trackEvent("nav_link_clicked", { label: link.label, href: link.href, source: "mobile_drawer" });
                    setMobileMenuOpen(false);
                  }}
                  className="block px-3 py-2 rounded-xl text-sm font-medium text-slate-300 hover:text-white hover:bg-white/5 transition-colors font-sans"
                >
                  {link.label}
                </a>
              ))}
              <div className="pt-2 border-t border-white/10 space-y-2">
                <a
                  href={DOWNLOAD_URLS.microsoftStore}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => {
                    trackExternalLinkClicked(
                      "Microsoft Store (Mobile Drawer)",
                      DOWNLOAD_URLS.microsoftStore
                    );
                    setMobileMenuOpen(false);
                  }}
                  className="flex items-center justify-center gap-2 rounded-xl bg-white py-2.5 text-xs font-bold text-[#111827] shadow-sm font-sans"
                >
                  <MicrosoftStoreIcon className="h-3.5 w-3.5 shrink-0" />
                  <span>Get from Microsoft Store</span>
                </a>
                <a
                  href={DOWNLOAD_URLS.windows}
                  download
                  onClick={() => {
                    triggerDownloadToast("windows");
                    trackDownloadClicked({
                      platform: "windows",
                      location: "mobile_drawer",
                      url: DOWNLOAD_URLS.windows,
                    });
                    setMobileMenuOpen(false);
                  }}
                  className="flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 py-2.5 text-xs font-semibold text-white hover:bg-white/10 transition-colors font-sans"
                >
                  <WindowsIcon className="h-3.5 w-3.5 shrink-0" />
                  <span>Download GitHub Installer (.exe)</span>
                </a>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </header>
  );
}
