"use client";

import { MotionConfig, motion, Variants } from "framer-motion";
import { ReactNode } from "react";

/**
 * Honours the OS "reduce motion" setting for every framer-motion element in the
 * tree. The CSS `prefers-reduced-motion` block in globals.css can't reach these
 * — Framer animates via inline styles, so it needs to be told separately.
 */
export const MotionProvider = ({ children }: { children: ReactNode }) => (
  <MotionConfig reducedMotion="user">{children}</MotionConfig>
);

export const StaggerContainer = ({ children, className }: { children: ReactNode, className?: string }) => {
  const containerVariants: Variants = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: { staggerChildren: 0.15, delayChildren: 0.1 }
    }
  };

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="show"
      className={className}
    >
      {children}
    </motion.div>
  );
};

export const MotionSection = ({ children, className }: { children: ReactNode, className?: string }) => {
  const sectionVariants: Variants = {
    hidden: { opacity: 0, y: 30 },
    show: { opacity: 1, y: 0, transition: { type: "spring", stiffness: 200, damping: 20 } }
  };

  return (
    <motion.section
      variants={sectionVariants}
      className={className}
    >
      {children}
    </motion.section>
  );
};
