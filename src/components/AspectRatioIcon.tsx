import React from 'react';
import type { AiImageAspectRatio } from '../config/aiConfig';

export type RatioIconKind = AiImageAspectRatio | 'free';

interface AspectRatioIconProps {
  ratio: RatioIconKind;
  size?: 'sm' | 'md';
  className?: string;
}

const FRAME_DIMENSIONS: Record<'sm' | 'md', Record<RatioIconKind, { w: number; h: number }>> = {
  sm: {
    '1:1': { w: 12, h: 12 },
    '16:9': { w: 16, h: 9 },
    '9:16': { w: 9, h: 16 },
    '4:3': { w: 14, h: 10.5 },
    '3:4': { w: 10.5, h: 14 },
    free: { w: 13, h: 11 },
  },
  md: {
    '1:1': { w: 16, h: 16 },
    '16:9': { w: 22, h: 12.5 },
    '9:16': { w: 12.5, h: 22 },
    '4:3': { w: 19, h: 14.5 },
    '3:4': { w: 14.5, h: 19 },
    free: { w: 18, h: 15 },
  },
};

/**
 * Renders a proportional wireframe box matching the actual aspect ratio
 * so users can distinguish 1:1, 16:9, 9:16, 4:3, and 3:4 at a glance.
 */
export const AspectRatioIcon: React.FC<AspectRatioIconProps> = ({
  ratio,
  size = 'md',
  className = '',
}) => {
  const { w, h } = FRAME_DIMENSIONS[size][ratio] || FRAME_DIMENSIONS[size]['1:1'];
  const isFree = ratio === 'free';

  return (
    <span
      aria-hidden="true"
      className={`inline-flex items-center justify-center shrink-0 ${
        size === 'sm' ? 'w-4 h-4' : 'w-[24px] h-[22px]'
      } ${className}`}
    >
      <span
        style={{ width: `${w}px`, height: `${h}px` }}
        className={`block rounded-[2.5px] border-[1.75px] border-current transition-all ${
          isFree ? 'border-dashed' : 'border-solid'
        }`}
      />
    </span>
  );
};
