"use client";

import {
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
  type Variants,
} from "framer-motion";
import { useRef, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";

/**
 * Motion primitives for the landing page only.
 *
 * Performance rules this file follows, because the first pass broke them and
 * felt laggy:
 *
 * 1. Animate only `transform` and `opacity`. Those run on the compositor; a
 *    `filter: blur()` reveal repaints the whole element every frame.
 * 2. Scroll-linked parallax is JS-driven only on a desktop with a fine
 *    pointer. On phones, touch scrolling runs on its own thread and a JS
 *    transform on top of it lags a frame behind the finger, which reads as
 *    jitter. Phones instead get the same effect from CSS scroll-driven
 *    animations (`animation-timeline`, see `.landing-parallax-css` and
 *    friends in globals.css), which run on the compositor in lockstep with
 *    the scroll. Browsers without support simply show the still frame.
 * 3. Viewport reveals fire once and never re-run.
 *
 * Reduced motion: `MotionProvider` in the root layout sets
 * `reducedMotion="user"`, so framer skips transform animations for those
 * visitors; the parallax hooks below also bail out explicitly.
 */

const EASE = [0.22, 1, 0.36, 1] as const;
const showWithReducedMotion = "motion-reduce:opacity-100! motion-reduce:transform-none!";

/* ── Capability gate ──────────────────────────────────────────────────── */

const RICH_QUERY = "(min-width: 768px) and (hover: hover) and (pointer: fine)";

const subscribe = (cb: () => void) => {
  const mql = window.matchMedia(RICH_QUERY);
  mql.addEventListener("change", cb);
  return () => mql.removeEventListener("change", cb);
};

/** True on a desktop-class device that has not asked for reduced motion. */
const useRichMotion = () => {
  const reduce = useReducedMotion();
  const matches = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(RICH_QUERY).matches,
    () => false,
  );
  return matches && !reduce;
};

/* ── Viewport reveals ─────────────────────────────────────────────────── */

const revealVariants: Record<"rise" | "screen", Variants> = {
  rise: {
    hidden: { opacity: 0, y: 28 },
    show: { opacity: 1, y: 0, transition: { duration: 0.8, ease: EASE } },
  },
  // The live-preview window lifting into place. Deliberately no 3D rotate: the
  // window holds TradingView iframes, and a perspective transform over an
  // iframe forces it to re-rasterise every frame.
  screen: {
    hidden: { opacity: 0, y: 48, scale: 0.96 },
    show: { opacity: 1, y: 0, scale: 1, transition: { duration: 1, ease: EASE } },
  },
};

export const Reveal = ({
  children,
  className,
  variant = "rise",
}: {
  children: ReactNode;
  className?: string;
  variant?: "rise" | "screen";
}) => (
  <motion.div
    className={`${showWithReducedMotion} ${className ?? ""}`}
    variants={revealVariants[variant]}
    initial="hidden"
    whileInView="show"
    viewport={{ once: true, amount: 0.15, margin: "0px 0px -40px 0px" }}
  >
    {children}
  </motion.div>
);

const groupVariants: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.09, delayChildren: 0.05 } },
};

const itemVariants: Variants = {
  hidden: { opacity: 0, y: 32 },
  show: { opacity: 1, y: 0, transition: { duration: 0.75, ease: EASE } },
};

/** A list whose items stagger in one after another as it scrolls into view. */
export const RevealGroup = ({
  children,
  className,
  as = "ul",
}: {
  children: ReactNode;
  className?: string;
  as?: "ul" | "ol" | "div";
}) => {
  const Tag = as === "ol" ? motion.ol : as === "div" ? motion.div : motion.ul;
  return (
    <Tag
      className={className}
      variants={groupVariants}
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, amount: 0.1 }}
    >
      {children}
    </Tag>
  );
};

export const RevealItem = ({
  children,
  className,
  as = "li",
}: {
  children: ReactNode;
  className?: string;
  as?: "li" | "div";
}) => {
  const Tag = as === "div" ? motion.div : motion.li;
  return (
    <Tag className={`${showWithReducedMotion} ${className ?? ""}`} variants={itemVariants}>
      {children}
    </Tag>
  );
};

/* ── Parallax ─────────────────────────────────────────────────────────── */

const ParallaxLayer = ({ children, strength }: { children: ReactNode; strength: number }) => {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], [`-${strength / 2}%`, `${strength / 2}%`]);
  return (
    <div ref={ref} className="absolute inset-0">
      <motion.div
        className="absolute inset-x-0 will-change-transform"
        style={{ y, top: `-${strength / 2}%`, bottom: `-${strength / 2}%` }}
      >
        {children}
      </motion.div>
    </div>
  );
};

/**
 * Background art that drifts against the scroll, so image frames read as a
 * window onto something deeper than the page. Desktop only (see the file
 * header); everywhere else the art simply fills the frame.
 */
// `overflow-clip`, not `overflow-hidden`, here and on every frame that wraps
// one: a `hidden` box is a scroll container, and a CSS `view()` timeline binds
// to the nearest one — so the phone parallax would never move.
export const ParallaxImage = ({
  children,
  strength = 12,
}: {
  children: ReactNode;
  /** Total travel as a percentage of the frame height. */
  strength?: number;
}) => {
  const rich = useRichMotion();
  return (
    <div className="absolute inset-0 -z-10 overflow-clip" aria-hidden>
      {rich ? (
        <ParallaxLayer strength={strength}>{children}</ParallaxLayer>
      ) : (
        <div
          className="landing-parallax-css"
          style={{ "--px": `${Math.round(strength * 3.5)}px` } as CSSProperties}
        >
          {children}
        </div>
      )}
    </div>
  );
};

const HeroArtLayer = ({ children }: { children: ReactNode }) => {
  const { scrollY } = useScroll();
  const y = useTransform(scrollY, [0, 900], [0, 200]);
  return (
    <motion.div className="absolute inset-0 will-change-transform" style={{ y }}>
      {children}
    </motion.div>
  );
};

/** Hero art sinks slower than the page as you scroll away (desktop only). */
export const HeroArtParallax = ({ children }: { children: ReactNode }) => {
  const rich = useRichMotion();
  return rich ? (
    <HeroArtLayer>{children}</HeroArtLayer>
  ) : (
    <div className="landing-hero-sink-css absolute inset-0">{children}</div>
  );
};

const HeroContentLayer = ({ children, className }: { children: ReactNode; className?: string }) => {
  const { scrollY } = useScroll();
  const y = useTransform(scrollY, [0, 600], [0, -60]);
  const opacity = useTransform(scrollY, [0, 520], [1, 0.2]);
  return (
    <motion.div className={className} style={{ y, opacity }}>
      {children}
    </motion.div>
  );
};

/** Hero copy lifts and fades as you scroll away (desktop only). */
export const HeroContentParallax = ({ children, className }: { children: ReactNode; className?: string }) => {
  const rich = useRichMotion();
  return rich ? (
    <HeroContentLayer className={className}>{children}</HeroContentLayer>
  ) : (
    <div className={`landing-hero-lift-css ${className ?? ""}`}>{children}</div>
  );
};

/* ── Spotlight ────────────────────────────────────────────────────────── */

/**
 * A card that tracks the cursor with a soft gold spotlight. CSS variables are
 * written at most once per animation frame, and nothing re-renders. Touch
 * devices never fire the hover that reveals it, so it costs them nothing.
 */
export const SpotlightCard = ({ children, className }: { children: ReactNode; className?: string }) => {
  const ref = useRef<HTMLDivElement>(null);
  const frame = useRef(0);
  return (
    <div
      ref={ref}
      className={`landing-spotlight ${className ?? ""}`}
      onPointerMove={(e) => {
        if (e.pointerType !== "mouse") return;
        const { clientX, clientY } = e;
        cancelAnimationFrame(frame.current);
        frame.current = requestAnimationFrame(() => {
          const el = ref.current;
          if (!el) return;
          const r = el.getBoundingClientRect();
          el.style.setProperty("--mx", `${clientX - r.left}px`);
          el.style.setProperty("--my", `${clientY - r.top}px`);
        });
      }}
    >
      {children}
    </div>
  );
};
