import React, { useState } from 'react';
import { BookOpen } from 'lucide-react';

interface StudioImageProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
}

export const StudioImage: React.FC<StudioImageProps> = ({
  src,
  alt,
  className = '',
  fallbackTitle,
}) => {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-neutral-200 via-neutral-100 to-neutral-200 dark:from-[#1A1A1F] dark:via-[#121215] dark:to-[#1E1418] text-neutral-500 dark:text-neutral-400 ${className}`}
        role="img"
        aria-label={alt}
      >
        <BookOpen className="h-7 w-7 opacity-45" />
        {fallbackTitle && (
          <span className="mt-2 max-w-[80%] truncate px-2 text-center text-xs font-medium opacity-75">
            {fallbackTitle}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};
