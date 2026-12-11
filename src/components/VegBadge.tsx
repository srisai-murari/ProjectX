import React from 'react';

interface VegBadgeProps {
  veg: boolean;
  size?: 'sm' | 'md';
}

export const VegBadge: React.FC<VegBadgeProps> = ({ veg, size = 'md' }) => {
  const dim = size === 'sm' ? 'w-3 h-3' : 'w-3.5 h-3.5';
  return (
    <span
      className={`${dim} rounded-sm border ${
        veg ? 'border-success' : 'border-light-primary'
      } flex items-center justify-center shrink-0`}
      title={veg ? 'Vegetarian' : 'Non-vegetarian'}
      aria-label={veg ? 'Vegetarian' : 'Non-vegetarian'}
    >
      <span
        className={`w-1.5 h-1.5 rounded-full ${
          veg ? 'bg-success' : 'bg-light-primary'
        }`}
      />
    </span>
  );
};
