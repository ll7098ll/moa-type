import React from 'react';

interface BrandMarkProps {
  compact?: boolean;
  dark?: boolean;
  subtitle?: string;
}

export const BrandMark: React.FC<BrandMarkProps> = ({
  compact = false,
  dark = false,
  subtitle,
}) => {
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      {/* MOA Type Em-Square Modular Hangul Symbol */}
      <svg
        width="34"
        height="34"
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-8 h-8 shrink-0 drop-shadow-[0_1px_2px_rgba(17,19,24,0.16)]"
        aria-hidden="true"
      >
        <rect
          x="2"
          y="2"
          width="60"
          height="60"
          rx="15"
          fill={dark ? '#2554FF' : '#111318'}
        />
        {/* Choseong (ㅁ block) */}
        <rect x="13" y="13" width="21" height="21" rx="5" fill="#FFFFFF" />
        <rect
          x="18.5"
          y="18.5"
          width="10"
          height="10"
          rx="2.2"
          fill={dark ? '#2554FF' : '#111318'}
        />
        {/* Jungseong (vertical vowel stroke) */}
        <rect
          x="39"
          y="13"
          width="12"
          height="27"
          rx="6"
          fill={dark ? '#93C5FD' : '#2554FF'}
        />
        {/* Jongseong (bottom batchim bar) */}
        <rect
          x="13"
          y="39"
          width="21"
          height="12"
          rx="6"
          fill={dark ? '#FF7E54' : '#FF5C28'}
        />
        {/* Bezier anchor / Style DNA node */}
        <circle
          cx="45"
          cy="45"
          r="5"
          fill={dark ? '#FFFFFF' : '#14B8A6'}
        />
      </svg>

      {!compact && (
        <div className="flex flex-col">
          <div className="flex items-baseline gap-1.5 leading-none">
            <span
              className={`font-display text-[15px] font-bold tracking-tight ${
                dark ? 'text-white' : 'text-ink'
              }`}
            >
              MOA{' '}
              <span className={dark ? 'text-blue-300' : 'text-brand'}>Type</span>
            </span>
            <span
              className={`text-[11px] font-bold ${
                dark ? 'text-slate-400' : 'text-ink-3'
              }`}
            >
              모아
            </span>
          </div>
          {subtitle && (
            <span
              className={`text-[10.5px] mt-0.5 leading-none ${
                dark ? 'text-slate-400' : 'text-ink-3'
              }`}
            >
              {subtitle}
            </span>
          )}
        </div>
      )}
    </div>
  );
};
