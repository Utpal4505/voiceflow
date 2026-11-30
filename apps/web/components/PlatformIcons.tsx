"use client";

import React, { useId, useSyncExternalStore } from "react";

function subscribe() {
  return () => {};
}

export function useDetectedOS(): "windows" | "mac" {
  return useSyncExternalStore(
    subscribe,
    () => (/Mac|iPhone|iPad|iPod/i.test(navigator.userAgent) ? "mac" : "windows"),
    () => "windows"
  );
}

export function WindowsIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" className={className} fill="none" aria-hidden="true">
      <path fill="#0078d4" d="M0 36.635L102.502 22.4v100.865H0zm102.449 95.839v101.07L0 219.42V132.474zm15.423-112.56L256 0v123.265H117.872zm138.128 112.56V256l-138.128-19.78v-103.746z" />
    </svg>
  );
}

export function AppleIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 26 26" fill="currentColor" className={className} aria-hidden="true">
      <path d="M0 0h26v26H0z" fill="none" />
      <path d="M23.934 18.947c-.598 1.324-.884 1.916-1.652 3.086c-1.073 1.634-2.588 3.673-4.461 3.687c-1.666.014-2.096-1.087-4.357-1.069c-2.261.011-2.732 1.089-4.4 1.072c-1.873-.017-3.307-1.854-4.381-3.485c-3.003-4.575-3.32-9.937-1.464-12.79C4.532 7.425 6.61 6.237 8.561 6.237c1.987 0 3.236 1.092 4.879 1.092c1.594 0 2.565-1.095 4.863-1.095c1.738 0 3.576.947 4.889 2.581c-4.296 2.354-3.598 8.49.742 10.132M16.559 4.408c.836-1.073 1.47-2.587 1.24-4.131c-1.364.093-2.959.964-3.891 2.092c-.844 1.027-1.544 2.553-1.271 4.029c1.488.048 3.028-.839 3.922-1.99" />
    </svg>
  );
}

export function MicrosoftStoreIcon({ className = "h-4 w-4" }: { className?: string }) {
  const uid = useId().replace(/:/g, "");
  const bgId = `ms-store-bg-${uid}`;
  const handleId = `ms-store-handle-${uid}`;
  const topId = `ms-store-top-${uid}`;

  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" className={className} aria-hidden="true">
      <path d="M0 0h512v512H0z" fill="none" />
      <linearGradient
        id={bgId}
        x1="-339.756"
        x2="-338.098"
        y1="695.866"
        y2="594.059"
        gradientTransform="matrix(4.8452 0 0 -4.8452 1899.61 3470.54)"
        gradientUnits="userSpaceOnUse"
      >
        <stop offset="0" stopColor="#0669bc" />
        <stop offset=".5" stopColor="#15528e" />
        <stop offset="1" stopColor="#243a5f" />
      </linearGradient>
      <path
        fill={`url(#${bgId})`}
        d="M480 74H42c-31.1 0-31.1 18.1-31.1 18.1v324.5c0 89.4 94.4 95.4 94.4 95.4h291.3c108.5 0 104.5-89.4 104.5-89.4V97.1C501.1 69 480 74 480 74"
      />
      <path fill="#f25022" d="M244.8 181.5h-96.1v96.1h96.1z" />
      <path fill="#7fba00" d="M362.3 181.5h-96.1v96.1h96.1z" />
      <path fill="#ffb900" d="M362.3 298.9h-96.1V395h96.1z" />
      <path fill="#00a4ef" d="M244.8 298.9h-96.1V395h96.1z" />
      <linearGradient
        id={handleId}
        x1="-420.195"
        x2="-420.195"
        y1="643.765"
        y2="630.08"
        gradientTransform="matrix(4.8452 0 0 -4.8452 2291.46 3167.53)"
        gradientUnits="userSpaceOnUse"
      >
        <stop offset="0" stopColor="#30daff" />
        <stop offset=".5" stopColor="#18b7ea" />
        <stop offset="1" stopColor="#0094d4" />
      </linearGradient>
      <path
        fill={`url(#${handleId})`}
        fillRule="evenodd"
        d="M106.1 96.1c0 11.8 9.6 21.4 21.4 21.4s21.3-9.6 21.3-21.4zm256.2 0c0 11.8 9.6 21.4 21.3 21.4c11.8 0 21.4-9.6 21.4-21.4zm-213.5 0V42.7h-42.7v53.4zm0-53.4h213.5V0H148.8zm213.5 0v53.4H405V42.7zm0 0H405C405 19.1 385.8 0 362.3 0zm-213.5 0V0c-23.6 0-42.7 19.1-42.7 42.7z"
      />
      <linearGradient
        id={topId}
        x1="-456.468"
        x2="-456.468"
        y1="654.936"
        y2="644.154"
        gradientTransform="matrix(4.8452 0 0 -4.8452 2467.21 3167.54)"
        gradientUnits="userSpaceOnUse"
      >
        <stop offset="0" stopColor="#22bcff" />
        <stop offset=".5" stopColor="#11a2f8" />
        <stop offset="1" stopColor="#0088f0" />
      </linearGradient>
      <path fill={`url(#${topId})`} d="M148.8 0h213.5v42.7H148.8z" />
    </svg>
  );
}

export const DOWNLOAD_URLS = {
  windows: "https://github.com/Utpal4505/voiceflow/releases/latest/download/VoiceFlow-Setup.exe",
  mac: "https://github.com/Utpal4505/voiceflow/releases/latest/download/VoiceFlow.dmg",
  microsoftStore: "https://apps.microsoft.com/detail/9PGG99RDFKM7",
  microsoftStoreProtocol: "ms-windows-store://pdp/?productid=9PGG99RDFKM7",
};
