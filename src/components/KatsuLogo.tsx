import React from 'react';

interface KatsuLogoProps {
  className?: string;
}

export const KatsuLogo: React.FC<KatsuLogoProps> = ({ className = 'w-9 h-9' }) => (
  <svg
    viewBox="0 0 40 40"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    role="img"
    aria-label="Katsu logo"
    className={`rounded shrink-0 select-none ${className}`}
  >
    <rect width="40" height="40" rx="6" fill="#96180C" />
    <rect
      x="3"
      y="3"
      width="34"
      height="34"
      rx="4"
      stroke="#FFF8F6"
      strokeOpacity="0.35"
      strokeWidth="1.25"
    />
    {/* Stylized Japanese Katsu emblem: minimalist K mark + golden katsu cut lines */}
    <path
      d="M12 10.5V29.5M12.5 20.5L24.5 10.5M16.8 17L26.5 29.5"
      stroke="#FFF8F6"
      strokeWidth="2.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <circle cx="28.5" cy="12" r="2.2" fill="#FDE1D5" />
  </svg>
);
