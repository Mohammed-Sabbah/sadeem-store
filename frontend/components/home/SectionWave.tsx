'use client';

import React, { useId } from 'react';

interface SectionWaveProps {
  /** Color of the wavy section */
  fill?: string;
  /** Optional background color visible behind the scalloped edge */
  backdrop?: string;
  /** Diameter of each small semicircle in px */
  circleSize?: number;
  /** 'top' curves upward into the space above; 'bottom' curves downward into the space below */
  direction?: 'top' | 'bottom';
  className?: string;
}

export function SectionWave({
  fill = '#D6EEF7',
  backdrop,
  circleSize = 26,
  direction = 'top',
  className = '',
}: SectionWaveProps) {
  const rawId = useId().replace(/:/g, '');
  const patternId = `sadeem-scallop-${direction}-${rawId}`;
  const radius = circleSize / 2;
  const isBottom = direction === 'bottom';

  return (
    <div
      aria-hidden="true"
      className={`w-full overflow-hidden leading-none select-none pointer-events-none ${
        isBottom ? '-mt-px' : '-mb-px'
      } ${className}`}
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
            <circle
              cx={radius}
              cy={isBottom ? 0 : radius}
              r={radius}
              fill={fill}
            />
          </pattern>
        </defs>
        <rect width="100%" height={radius} fill={`url(#${patternId})`} />
      </svg>
    </div>
  );
}
