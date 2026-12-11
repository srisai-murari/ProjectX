import React from 'react';

interface QtyStepperProps {
  itemId: string;
  itemName: string;
  qty: number;
  inStock?: boolean;
  onAdjust: (id: string, delta: number) => void;
}

export const QtyStepper: React.FC<QtyStepperProps> = ({
  itemId,
  itemName,
  qty,
  inStock = true,
  onAdjust,
}) => {
  if (!inStock) {
    return (
      <span className="inline-flex items-center px-3 py-1 rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface-variant text-xs font-semibold whitespace-nowrap shrink-0">
        Out of Stock
      </span>
    );
  }

  if (qty === 0) {
    return (
      <button
        type="button"
        onClick={() => onAdjust(itemId, 1)}
        aria-label={`Add ${itemName} to cart`}
        className="inline-flex items-center justify-center gap-1 px-4 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary hover:bg-light-surface-container-low transition-colors duration-100 whitespace-nowrap shrink-0 cursor-pointer"
      >
        <span className="font-body text-sm font-semibold">Add</span>
      </button>
    );
  }

  return (
    <div
      role="group"
      aria-label={`Quantity for ${itemName}`}
      className="inline-flex items-center rounded bg-light-primary text-light-on-primary p-1 gap-1 shrink-0"
    >
      <button
        type="button"
        onClick={() => onAdjust(itemId, -1)}
        aria-label={`Decrease quantity for ${itemName}`}
        className="inline-flex items-center justify-center w-6 h-6 rounded-sm hover:bg-light-primary-container transition-colors duration-100 cursor-pointer"
      >
        <span className="material-symbols-outlined text-base" aria-hidden="true">
          remove
        </span>
      </button>
      <span className="w-6 text-center font-mono text-[13px] font-semibold text-light-on-primary tabular-nums">
        {qty}
      </span>
      <button
        type="button"
        onClick={() => onAdjust(itemId, 1)}
        aria-label={`Increase quantity for ${itemName}`}
        className="inline-flex items-center justify-center w-6 h-6 rounded-sm hover:bg-light-primary-container transition-colors duration-100 cursor-pointer"
      >
        <span className="material-symbols-outlined text-base" aria-hidden="true">
          add
        </span>
      </button>
    </div>
  );
};
