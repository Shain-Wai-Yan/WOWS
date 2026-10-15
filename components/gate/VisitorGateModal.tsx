"use client";

import React, { useEffect, useRef, useState, useId } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { Play, Pause } from "lucide-react";
import { getRandomGateVideo, type GateVideoAsset } from "@/lib/config/visitor-gate-videos";

interface VisitorGateModalProps {
  isOpen: boolean;
}

export default function VisitorGateModal({ isOpen }: VisitorGateModalProps) {
  const pathname = usePathname();
  const headingId = useId();

  // Pick one video on mount and keep it completely stable for this gate session
  const [selectedVideo] = useState<GateVideoAsset>(() => getRandomGateVideo());
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [hasPlaybackError, setHasPlaybackError] = useState<boolean>(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const modalRef = useRef<HTMLDivElement | null>(null);

  // Compute safe return path for authentication redirects
  const returnPath = React.useMemo(() => {
    if (typeof window === "undefined") return "/workstation";
    const currentPath = pathname || "/workstation";
    const query = window.location.search;
    return query ? `${currentPath}${query}` : currentPath;
  }, [pathname]);

  const signUpHref = `/sign-up?redirect=${encodeURIComponent(returnPath)}`;
  const signInHref = `/sign-in?redirect=${encodeURIComponent(returnPath)}`;

  // Ensure video element properties & check reduced-motion preferences
  useEffect(() => {
    if (!isOpen || typeof window === "undefined") return;
    if (videoRef.current) {
      videoRef.current.muted = true;
      videoRef.current.defaultMuted = true;
    }
    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (mediaQuery.matches) {
      setIsPlaying(false);
      if (videoRef.current) {
        videoRef.current.pause();
      }
    }
  }, [isOpen]);

  // Trap focus inside modal while open
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      // Prevent closing with Escape
      if (e.key === "Escape") {
        e.preventDefault();
        return;
      }

      // Tab trap
      if (e.key === "Tab" && modalRef.current) {
        const focusable = modalRef.current.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        );
        if (focusable.length === 0) return;

        const firstElement = focusable[0];
        const lastElement = focusable[focusable.length - 1];

        if (e.shiftKey) {
          if (document.activeElement === firstElement) {
            e.preventDefault();
            lastElement.focus();
          }
        } else {
          if (document.activeElement === lastElement) {
            e.preventDefault();
            firstElement.focus();
          }
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen]);

  const togglePlayback = () => {
    if (!videoRef.current) return;
    if (isPlaying) {
      videoRef.current.pause();
      setIsPlaying(false);
    } else {
      videoRef.current
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setHasPlaybackError(true));
    }
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={headingId}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/15 dark:bg-black/45 backdrop-blur-[1px] animate-in fade-in duration-200 select-none"
      onClick={(e) => e.stopPropagation()}
    >
      <div
        ref={modalRef}
        className="relative w-full max-w-[480px] sm:max-w-[560px] md:max-w-[580px] overflow-hidden rounded-2xl sm:rounded-3xl border border-black/[0.06] dark:border-white/[0.08] bg-white dark:bg-[#1a1d26] shadow-[0_24px_50px_-12px_rgba(0,0,0,0.25)] transition-all"
      >
        {/* Astronaut Loop Video Window with thin sleek frame */}
        <div className="relative aspect-video overflow-hidden rounded-xl sm:rounded-2xl bg-black border border-black/[0.04] dark:border-white/[0.06] m-2 sm:m-2.5 mb-0">
          {!hasPlaybackError ? (
            <video
              ref={videoRef}
              src={selectedVideo.videoSrc}
              poster={selectedVideo.posterSrc}
              autoPlay
              loop
              muted
              playsInline
              preload="metadata"
              onError={() => setHasPlaybackError(true)}
              className="h-full w-full object-cover object-center pointer-events-none"
              aria-label={selectedVideo.altText}
            />
          ) : (
            // Fallback image if video fails to play
            <Image
              src={selectedVideo.posterSrc}
              alt={selectedVideo.altText}
              fill
              sizes="(max-width: 640px) 100vw, 580px"
              className="object-cover object-center"
            />
          )}

          {/* Pause / Play Control Overlay */}
          {!hasPlaybackError && (
            <button
              type="button"
              onClick={togglePlayback}
              className="absolute bottom-2.5 right-2.5 flex items-center justify-center h-7 w-7 rounded-md bg-black/60 hover:bg-black/80 text-white backdrop-blur-sm border border-white/20 transition-colors focus:outline-none focus:ring-2 focus:ring-white/50"
              aria-label={isPlaying ? "Pause background video" : "Play background video"}
            >
              {isPlaying ? (
                <Pause className="h-3 w-3 fill-current" />
              ) : (
                <Play className="h-3 w-3 fill-current ml-0.5" />
              )}
            </button>
          )}
        </div>

        {/* Modal Copy & Actions */}
        <div className="p-5 sm:p-7 pt-4 sm:pt-5 text-center sm:text-left">
          <h2
            id={headingId}
            className="text-2xl sm:text-[28px] font-bold tracking-tight text-[#131722] dark:text-[#f0f3fa] mb-2"
          >
            Look global / Trade precise.
          </h2>

          <p className="text-[14px] sm:text-[15px] leading-relaxed text-[#50535e] dark:text-[#b2b5be] mb-6">
            Make every move count. Create a free account for{" "}
            <span className="text-[#2962ff] dark:text-[#2962ff] font-semibold">real-time streaming</span>,
            macroeconomic intelligence, and your $100,000 virtual desk.
          </p>

          <div className="flex flex-col items-center gap-3">
            <Link
              href={signUpHref}
              className="inline-flex w-full sm:w-auto sm:min-w-[240px] items-center justify-center rounded-xl bg-[#222631] text-white hover:bg-[#131722] dark:bg-[#f0f3fa] dark:text-[#131722] dark:hover:bg-white px-8 py-3 text-sm sm:text-base font-semibold shadow-md transition-all focus:outline-none focus:ring-2 focus:ring-[#222631] dark:focus:ring-white active:scale-[0.99]"
            >
              Launch your free terminal
            </Link>

            <div className="text-center mt-1">
              <span className="text-xs sm:text-sm text-[#787b86] dark:text-[#868993]">
                Already have an account?{" "}
                <Link
                  href={signInHref}
                  className="font-medium text-[#2962ff] hover:underline transition-colors ml-1"
                >
                  Log in
                </Link>
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
