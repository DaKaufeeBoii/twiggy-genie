"use client";

export function TwiggyLogo({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <rect width="64" height="64" rx="16" fill="#2A1812" />
      <circle cx="32" cy="34" r="22" fill="#FF5A1F" />
      {/* Flame tuft */}
      <path
        d="M32 7C35 12 40 15 39 22C36 19 34 18 32 18C29 18 27 20 25 22C25 15 29 11 32 7Z"
        fill="#FF5A1F"
      />
      <path
        d="M32 10.5C34 13.5 36.5 16 36 19.5C34 18 31 18 29 19.5C29 16 30.5 13 32 10.5Z"
        fill="#D8F72C"
      />
      {/* Face */}
      <ellipse cx="32" cy="36" rx="14" ry="11.5" fill="#FFF8EE" />
      {/* Left eye */}
      <circle cx="26.5" cy="34.5" r="2.3" fill="#2A1812" />
      {/* Winking right eye */}
      <path
        d="M35 34.5C36.2 32.8 38.8 32.8 40 34.5"
        stroke="#2A1812"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      {/* Smile */}
      <path
        d="M27.5 39.5C29.5 42.2 34.5 42.2 36.5 39.5"
        stroke="#FF5A1F"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      {/* Cheeks */}
      <circle cx="22.5" cy="37.5" r="1.8" fill="#FF5A1F" opacity="0.35" />
      <circle cx="41.5" cy="37.5" r="1.8" fill="#FF5A1F" opacity="0.35" />
    </svg>
  );
}
