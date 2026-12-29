import { useState } from 'react';
import { Film } from 'lucide-react';

interface SafeMediaProps {
  src: string | null | undefined;
  alt: string;
  className?: string;
}

export function SafeMedia({ src, alt, className = 'h-full w-full object-cover' }: SafeMediaProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-zinc-900 via-zinc-950 to-zinc-900 text-zinc-500 ${className}`}
        role="img"
        aria-label={alt}
      >
        <Film className="h-7 w-7 stroke-[1.5] text-zinc-600" />
        <span className="mt-2 max-w-[200px] truncate px-3 text-xs text-zinc-500">{alt}</span>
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
}
