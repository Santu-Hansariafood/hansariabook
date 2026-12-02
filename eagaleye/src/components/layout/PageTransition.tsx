import type { ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";

interface PageTransitionProps {
  children: ReactNode;
  className?: string;
}

/**
 * Wraps routed page content so every screen eases in consistently on both web
 * and mobile. The element is keyed by pathname so the entrance replays on each
 * navigation, and it is skipped entirely when the user prefers reduced motion.
 */
const PageTransition = ({ children, className = "" }: PageTransitionProps) => {
  const { pathname } = useLocation();
  const reduceMotion = useReducedMotion();

  if (reduceMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      key={pathname}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
};

export default PageTransition;
