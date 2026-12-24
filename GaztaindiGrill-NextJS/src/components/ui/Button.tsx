"use client";

import React from "react";

export interface ButtonProps {
  children: React.ReactNode;
  onClick?: () => void;
  // Optional: forwarded as-is for press-and-hold controls (e.g. ControlPad's holdToMove).
  onPointerDown?: (e: React.PointerEvent<HTMLButtonElement>) => void;
  onPointerUp?: () => void;
  onPointerCancel?: () => void;
  variant?: "primary" | "secondary" | "primarylight" | "danger";
  size?: "sm" | "md" | "lg";
  className?: string;
  type?: "button" | "submit";
  disabled?: boolean;
  // Looks disabled, but a press calls this instead, to say why. The other handlers are ignored.
  onBlocked?: () => void;
  ariaLabel?: string;
}

export const Button: React.FC<ButtonProps> = ({
  children,
  onClick,
  onPointerDown,
  onPointerUp,
  onPointerCancel,
  variant = "primary",
  size = "md",
  className = "",
  type = "button",
  disabled = false,
  onBlocked,
  ariaLabel,
}) => {
  const baseClasses =
    "inline-flex items-center justify-center rounded-md font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 dark:focus:ring-offset-gray-50 disabled:opacity-50 disabled:cursor-not-allowed aria-disabled:opacity-50 aria-disabled:cursor-not-allowed";

  const variants: Record<NonNullable<ButtonProps["variant"]>, string> = {
    primary: "bg-blue-600 text-white hover:bg-blue-700 focus:ring-blue-500",
    secondary: "bg-gray-200 text-gray-900 hover:bg-gray-300 focus:ring-gray-500",
    danger: "bg-red-600 text-white hover:bg-red-700 focus:ring-red-500",
    primarylight: "bg-blue-400 text-white hover:bg-blue-600 focus:ring-blue-400",
  };

  const sizes: Record<NonNullable<ButtonProps["size"]>, string> = {
    sm: "px-3 py-2 text-sm",
    md: "px-4 py-2 text-base",
    lg: "px-6 py-3 text-lg",
  };

  return (
    <button
      type={type}
      onClick={onBlocked ?? onClick}
      onPointerDown={onBlocked ? undefined : onPointerDown}
      onPointerUp={onBlocked ? undefined : onPointerUp}
      onPointerCancel={onBlocked ? undefined : onPointerCancel}
      disabled={disabled}
      aria-disabled={onBlocked ? true : undefined}
      aria-label={ariaLabel}
      className={`${baseClasses} ${variants[variant]} ${sizes[size]} ${className}`}
    >
      {children}
    </button>
  );
};
