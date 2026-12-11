import React from 'react';

interface SchoolLogoBadgeProps {
  logoDataUrl?: string;
  schoolName?: string;
  sizeClass?: string;
  variant?: 'light' | 'dark';
}

export function SchoolLogoBadge({
  logoDataUrl,
  schoolName,
  sizeClass = 'h-12 w-12',
  variant = 'light',
}: SchoolLogoBadgeProps) {
  if (logoDataUrl) {
    return (
      <div
        className={`${sizeClass} shrink-0 overflow-hidden rounded-lg border ${
          variant === 'dark'
            ? 'border-slate-700 bg-white p-1'
            : 'border-slate-200 bg-white p-1'
        } flex items-center justify-center`}
      >
        <img
          src={logoDataUrl}
          alt={schoolName ? `Logo ${schoolName}` : 'Logo Sekolah'}
          referrerPolicy="no-referrer"
          className="h-full w-full object-contain"
        />
      </div>
    );
  }

  return (
    <div
      className={`${sizeClass} shrink-0 rounded-lg border flex items-center justify-center ${
        variant === 'dark'
          ? 'border-slate-700 bg-slate-800 text-blue-400'
          : 'border-slate-200 bg-blue-50 text-blue-700'
      }`}
      aria-label="Logo DIGDAYA 1.0"
    >
      <svg
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="h-3/4 w-3/4"
      >
        <path
          d="M18 4L6 9.5V17.5C6 25.1 11.1 31.8 18 33.5C24.9 31.8 30 25.1 30 17.5V9.5L18 4Z"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <path
          d="M12.5 16.5L16.5 20.5L24 13"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}
