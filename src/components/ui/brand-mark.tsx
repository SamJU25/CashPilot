import { cn } from '@/lib/utils';

interface BrandMarkProps {
  className?: string;
}

export function BrandMark({ className }: BrandMarkProps) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'w-6 h-6 rounded-md bg-ink text-canvas inline-flex items-center justify-center shrink-0',
        className,
      )}
    >
      <svg
        width="15"
        height="15"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {/* Outer origami wings */}
        <path d="M21.5 3.5L2.5 11.2L9.5 14L17.5 18.8L21.5 3.5Z" />
        {/* Center paper fold crease from nose to keel */}
        <path d="M21.5 3.5L9.5 14" />
        {/* Underside folded paper keel (unmistakably a paper plane, not a cursor) */}
        <path d="M9.5 14V19.5L13.1 16.2" />
      </svg>
    </span>
  );
}
