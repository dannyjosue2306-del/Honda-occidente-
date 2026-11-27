import React from 'react';

export const HondaWingSvg: React.FC<{ className?: string }> = ({ className = 'w-9 h-6' }) => (
  <svg
    viewBox="0 0 248 168"
    className={className}
    fill="currentColor"
    shapeRendering="geometricPrecision"
    aria-hidden="true"
  >
    {/* Plinth bar */}
    <path d="M20 138 L228 138 L216 154 L30 154 Z" />
    {/* Left upright leading crest */}
    <path d="M20 130 C22 86 34 46 54 18 C58 13 66 16 63 24 C53 56 48 92 50 130 Z" />
    {/* Primary top wing feather */}
    <path d="M58 130 C64 92 120 46 224 14 C231 12 234 19 226 25 C168 62 118 96 82 130 Z" />
    {/* Second wing feather */}
    <path d="M91 130 C116 100 158 72 210 47 C217 44 219 51 212 56 C172 84 138 108 114 130 Z" />
    {/* Third wing feather */}
    <path d="M123 130 C143 110 170 93 198 78 C204 75 206 81 199 86 C176 102 158 117 144 130 Z" />
    {/* Fourth inner wing feather */}
    <path d="M153 130 C166 119 178 111 188 106 C193 104 194 109 189 113 C180 119 174 125 170 130 Z" />
  </svg>
);

export const HondaBackgroundMark: React.FC = () => {
  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none select-none z-0 flex items-center justify-center overflow-hidden"
    >
      <div className="flex flex-col items-center justify-center opacity-[0.065] -rotate-6 scale-110 sm:scale-125">
        <HondaWingSvg className="w-[380px] sm:w-[540px] h-auto text-[#CC0000]" />
      </div>
    </div>
  );
};
