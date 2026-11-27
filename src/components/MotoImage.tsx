import React, { useState } from 'react';
import { Bike } from 'lucide-react';

interface MotoImageProps {
  src?: string;
  alt: string;
  className?: string;
  compact?: boolean;
}

export const MotoImage: React.FC<MotoImageProps> = ({
  src,
  alt,
  className = '',
  compact = false,
}) => {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[#ECEEF0] text-[#5A6169] ${className}`}
        aria-label={alt}
      >
        <Bike className={compact ? 'w-5 h-5' : 'w-10 h-10 opacity-70'} aria-hidden="true" />
        {!compact && <span className="text-xs font-medium mt-2 px-3 text-center">{alt}</span>}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-cover bg-[#ECEEF0] ${className}`}
    />
  );
};
