"use client";

export function ShinyText({
  text,
  className = "",
}: {
  text: string;
  className?: string;
}) {
  return (
    <span className={`animate-shiny-text font-medium ${className}`}>
      {text}
    </span>
  );
}
