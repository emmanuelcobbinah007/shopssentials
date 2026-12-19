"use client";

import React from "react";
import type { VariantOption } from "@/lib/variantView";

interface VariantPickerProps {
  /** The heading, e.g. "Size" or "Colour". */
  label: string;
  options: VariantOption[];
  selectedId: string | null;
  onSelect: (option: VariantOption) => void;
}

/**
 * The Product's Variants as buttons. Sold-out ones stay visible but can't be
 * chosen, so Customers can see what the Product comes in.
 */
const VariantPicker: React.FC<VariantPickerProps> = ({ label, options, selectedId, onSelect }) => {
  const selected = options.find((option) => option.id === selectedId);
  return (
    <fieldset className="space-y-3">
      <legend className="font-medium text-gray-900">
        {label}:{" "}
        <span className="font-normal text-gray-600">{selected ? selected.name : `Choose a ${label.toLowerCase()}`}</span>
      </legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => {
          const soldOut = option.stock <= 0;
          const isSelected = option.id === selectedId;
          return (
            <button
              key={option.id}
              type="button"
              onClick={() => onSelect(option)}
              disabled={soldOut}
              aria-pressed={isSelected}
              className={`px-4 py-2 rounded-lg border text-sm font-medium transition-colors ${
                soldOut
                  ? "border-gray-200 bg-gray-50 text-gray-400 line-through cursor-not-allowed"
                  : isSelected
                  ? "border-[#3474c0] bg-[#3474c0] text-white"
                  : "border-gray-300 bg-white text-gray-800 hover:border-[#3474c0]"
              }`}
            >
              {option.name}
              {soldOut && <span className="sr-only"> (sold out)</span>}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
};

export default VariantPicker;
