import type { ComponentPropsWithoutRef, ElementType, ReactNode } from "react";
import clsx from "clsx";
import { motion } from "framer-motion";

type CardVariant = "surface" | "input" | "interactive";

type CardProps<T extends ElementType = "div"> = {
  children: ReactNode;
  className?: string;
  variant?: CardVariant;
  as?: T;
  padded?: boolean;
} & Omit<ComponentPropsWithoutRef<T>, "as" | "children" | "className">;

const variantClasses: Record<CardVariant, string> = {
  surface: "surface",
  input: "input-card",
  interactive: "input-card cursor-pointer",
};

const Card = <T extends ElementType = "div">({
  children,
  className = "",
  variant = "surface",
  as,
  padded = true,
  ...props
}: CardProps<T>) => {
  const Tag = (as || "div") as ElementType;
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
    >
      <Tag
        className={clsx(
          variantClasses[variant],
          padded && variant === "surface" && "p-5 sm:p-6",
          className,
        )}
        {...props}
      >
        {children}
      </Tag>
    </motion.div>
  );
};

export default Card;
export type { CardProps, CardVariant };
