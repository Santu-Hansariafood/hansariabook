import {
  forwardRef,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import clsx from "clsx";

type FieldTone = "default" | "error";

interface FieldShellProps {
  label?: ReactNode;
  hint?: ReactNode;
  htmlFor?: string;
  className?: string;
  children: ReactNode;
}

export const FieldShell = ({
  label,
  hint,
  htmlFor,
  className = "",
  children,
}: FieldShellProps) => (
  <label
    htmlFor={htmlFor}
    className={clsx(
      "block text-sm font-medium text-primary-800 dark:text-ink-soft",
      className,
    )}
  >
    {label ? <span className="block">{label}</span> : null}
    {children}
    {hint ? (
      <span className="mt-1.5 block text-xs font-normal leading-5 text-primary-400 dark:text-ink-faint">
        {hint}
      </span>
    ) : null}
  </label>
);

const controlClass = (tone: FieldTone, extra = "") =>
  clsx(
    "field",
    tone === "error" &&
      "border-rose-300 focus:border-rose-400 focus:ring-rose-100 dark:border-rose-500/50 dark:focus:border-rose-400 dark:focus:ring-rose-500/20",
    extra,
  );

interface InputFieldProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "prefix"
> {
  label?: ReactNode;
  hint?: ReactNode;
  tone?: FieldTone;
  prefix?: ReactNode;
  wrapperClassName?: string;
}

export const InputField = forwardRef<HTMLInputElement, InputFieldProps>(
  (
    {
      label,
      hint,
      tone = "default",
      prefix,
      className = "",
      wrapperClassName = "",
      id,
      type,
      onKeyDown,
      onWheel,
      ...props
    },
    ref,
  ) => (
    <FieldShell
      label={label}
      hint={hint}
      htmlFor={id}
      className={wrapperClassName}
    >
      <span className={clsx("relative block", prefix && "mt-1.5")}>
        {prefix ? (
          <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-primary-400 dark:text-ink-faint">
            {prefix}
          </span>
        ) : null}
        <input
          ref={ref}
          id={id}
          className={controlClass(tone, clsx(prefix && "mt-0 pl-8", className))}
          type={type}
          onKeyDown={(event) => {
            onKeyDown?.(event);
            if (
              type === "number" &&
              !event.defaultPrevented &&
              (event.key === "ArrowUp" || event.key === "ArrowDown")
            ) {
              event.preventDefault();
            }
          }}
          onWheel={(event) => {
            onWheel?.(event);
            if (type === "number" && !event.defaultPrevented) {
              event.currentTarget.blur();
            }
          }}
          {...props}
        />
      </span>
    </FieldShell>
  ),
);
InputField.displayName = "InputField";

interface SelectFieldProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: ReactNode;
  hint?: ReactNode;
  tone?: FieldTone;
  wrapperClassName?: string;
}

export const SelectField = forwardRef<HTMLSelectElement, SelectFieldProps>(
  (
    {
      label,
      hint,
      tone = "default",
      className = "",
      wrapperClassName = "",
      id,
      children,
      ...props
    },
    ref,
  ) => (
    <FieldShell
      label={label}
      hint={hint}
      htmlFor={id}
      className={wrapperClassName}
    >
      <select
        ref={ref}
        id={id}
        className={controlClass(tone, className)}
        {...props}
      >
        {children}
      </select>
    </FieldShell>
  ),
);
SelectField.displayName = "SelectField";

interface TextareaFieldProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: ReactNode;
  hint?: ReactNode;
  tone?: FieldTone;
  wrapperClassName?: string;
}

export const TextareaField = forwardRef<
  HTMLTextAreaElement,
  TextareaFieldProps
>(
  (
    {
      label,
      hint,
      tone = "default",
      className = "",
      wrapperClassName = "",
      id,
      ...props
    },
    ref,
  ) => (
    <FieldShell
      label={label}
      hint={hint}
      htmlFor={id}
      className={wrapperClassName}
    >
      <textarea
        ref={ref}
        id={id}
        className={controlClass(tone, clsx("min-h-28 resize-y", className))}
        {...props}
      />
    </FieldShell>
  ),
);
TextareaField.displayName = "TextareaField";

interface CheckboxFieldProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "type"
> {
  label: ReactNode;
  description?: ReactNode;
}

export const CheckboxField = forwardRef<HTMLInputElement, CheckboxFieldProps>(
  ({ label, description, className = "", ...props }, ref) => (
    <label className="flex cursor-pointer items-start gap-3 text-sm leading-5 text-primary-800 dark:text-ink-soft">
      <input
        ref={ref}
        type="checkbox"
        className={clsx("check mt-0.5", className)}
        {...props}
      />
      <span>
        <span className="font-medium">{label}</span>
        {description ? (
          <span className="mt-0.5 block text-xs font-normal text-primary-500 dark:text-ink-muted">
            {description}
          </span>
        ) : null}
      </span>
    </label>
  ),
);
CheckboxField.displayName = "CheckboxField";
