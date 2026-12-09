'use client';

import React, { useId } from 'react';

interface SectionWaveProps {
  /** Color of the incoming section drawn by the small top circles */
  fill?: string;
  /** Optional background color visible behind the scalloped edge */
  backdrop?: string;
  /** Diameter of each small semicircle in px */
  circleSize?: number;
  className?: string;
}

export function SectionWave({
  fill = '#EDF3F6',
  backdrop,
  circleSize = 26,
  className = '',
}: SectionWaveProps) {
  const rawId = useId().replace(/:/g, '');
  const patternId = `sadeem-scallop-${rawId}`;
  const radius = circleSize / 2;

  return (
    <div
      aria-hidden="true"
      className={`w-full overflow-hidden leading-none select-none pointer-events-none -mb-px ${className}`}
      style={backdrop ? { backgroundColor: backdrop } : undefined}
    >
      <svg
        width="100%"
        height={radius}
        className="block w-full"
        style={{ height: `${radius}px` }}
      >
        <defs>
          <pattern
            id={patternId}
            width={circleSize}
            height={radius}
            patternUnits="userSpaceOnUse"
          >
            <circle cx={radius} cy={radius} r={radius} fill={fill} />
          </pattern>
        </defs>
        <rect width="100%" height={radius} fill={`url(#${patternId})`} />
      </svg>
    </div>
  );
}
