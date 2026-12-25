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
      <rect width="64" height="64" rx="16" fill="#FF5A1F" />
      <path
        d="M32 10L34.3 15.7L40 18L34.3 20.3L32 26L29.7 20.3L24 18L29.7 15.7L32 10Z"
        fill="#FAF7F2"
      />
      <path
        d="M16 40C16 31.163 23.163 24 32 24C40.837 24 48 31.163 48 40H16Z"
        fill="#FAF7F2"
      />
      <path
        d="M46 39C50 38 52.5 34.5 53 31C51 33 48.5 34.5 45.5 35.5"
        stroke="#174C3A"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x="13" y="42.5" width="38" height="4.5" rx="2.25" fill="#FAF7F2" />
      <rect x="23" y="49" width="18" height="3" rx="1.5" fill="#174C3A" />
    </svg>
  );
}
