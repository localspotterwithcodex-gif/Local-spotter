import React from "react";
import { cn } from "@/lib/utils";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "navy" | "yellow" | "outline" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
  isLoading?: boolean;
  fullWidth?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = "primary",
      size = "md",
      isLoading = false,
      fullWidth = false,
      children,
      disabled,
      type = "button",
      ...props
    },
    ref
  ) => {
    // Defaulting to type="button" prevents a Button used for a non-submit
    // action (upload trigger, GPS lookup, "+" controls, etc.) inside a
    // <form> from silently submitting/reloading the page — the root cause
    // of the crash described in PROMPT.md item 7. Pages that want a submit
    // button must pass type="submit" explicitly (the signup/login/
    // onboarding forms already do).
    // Logo palette: Pink fills carry Navy text (white on Pink is only 2.3:1).
    const baseStyles =
      "inline-flex items-center justify-center gap-2 font-bold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-ls-navy disabled:opacity-50 disabled:cursor-not-allowed select-none active:scale-[0.98]";

    const variantStyles = {
      primary: "bg-ls-pink text-ls-navy hover:bg-ls-pink-hover",
      secondary: "bg-ls-pink-light text-ls-navy hover:bg-ls-pink-light-hover",
      navy: "bg-ls-navy text-white hover:bg-[#152744]",
      yellow: "bg-ls-yellow text-ls-navy hover:bg-[#F4AE22]",
      outline: "border border-[#D9CCD4] bg-white text-ls-navy hover:border-ls-navy",
      ghost: "text-ls-navy hover:bg-ls-pink-light/60",
      danger: "border border-[#EBC3CC] bg-white text-[#A3243F] hover:bg-[#FBEFF2]",
    };

    const sizeStyles = {
      sm: "h-9 px-3.5 text-[13px] rounded-lg",
      md: "h-12 px-5 text-[15px] rounded-xl",
      lg: "h-14 px-7 text-base rounded-xl",
    };

    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled || isLoading}
        className={cn(
          baseStyles,
          variantStyles[variant],
          sizeStyles[size],
          fullWidth ? "w-full" : "",
          className
        )}
        {...props}
      >
        {isLoading && (
          <svg
            className="animate-spin -ml-1 mr-2 h-4 w-4 text-current"
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
          >
            <circle
              className="opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="4"
            ></circle>
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
            ></path>
          </svg>
        )}
        {children}
      </button>
    );
  }
);

Button.displayName = "Button";
