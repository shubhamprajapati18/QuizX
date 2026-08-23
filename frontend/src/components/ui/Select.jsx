import React, { useState, useRef, useEffect, useCallback } from 'react';
import { ChevronDown, Check } from 'lucide-react';

export const Select = ({
  value,
  onValueChange,
  options = [],
  placeholder = 'Select...',
  className = '',
  triggerClassName = '',
  label,
  icon: Icon,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const containerRef = useRef(null);
  const listRef = useRef(null);

  const selectedOption = options.find((opt) => opt.value === value);

  // Close on outside click
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Scroll highlighted item into view
  useEffect(() => {
    if (isOpen && listRef.current && highlightedIndex >= 0) {
      const items = listRef.current.querySelectorAll('[data-select-item]');
      if (items[highlightedIndex]) {
        items[highlightedIndex].scrollIntoView({ block: 'nearest' });
      }
    }
  }, [highlightedIndex, isOpen]);

  // Reset highlight when opened
  useEffect(() => {
    if (isOpen) {
      const idx = options.findIndex((opt) => opt.value === value);
      setHighlightedIndex(idx >= 0 ? idx : 0);
    }
  }, [isOpen]);

  const handleSelect = useCallback(
    (optionValue) => {
      onValueChange(optionValue);
      setIsOpen(false);
    },
    [onValueChange]
  );

  const handleKeyDown = useCallback(
    (e) => {
      if (!isOpen) {
        if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
          e.preventDefault();
          setIsOpen(true);
        }
        return;
      }

      switch (e.key) {
        case 'ArrowDown':
          e.preventDefault();
          setHighlightedIndex((prev) =>
            prev < options.length - 1 ? prev + 1 : 0
          );
          break;
        case 'ArrowUp':
          e.preventDefault();
          setHighlightedIndex((prev) =>
            prev > 0 ? prev - 1 : options.length - 1
          );
          break;
        case 'Enter':
        case ' ':
          e.preventDefault();
          if (highlightedIndex >= 0 && options[highlightedIndex] && !options[highlightedIndex].separator) {
            handleSelect(options[highlightedIndex].value);
          }
          break;
        case 'Escape':
          e.preventDefault();
          setIsOpen(false);
          break;
        default:
          break;
      }
    },
    [isOpen, highlightedIndex, options, handleSelect]
  );

  return (
    <div
      className={`relative inline-block ${className}`}
      ref={containerRef}
      onKeyDown={handleKeyDown}
    >
      {label && (
        <span className="text-xs font-mono font-bold text-zinc-700 mr-2">
          {label}
        </span>
      )}

      {/* Trigger Button - Shadcn Style */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className={`
          inline-flex items-center justify-between gap-2.5
          min-w-[180px] max-w-[320px]
          rounded-xl border border-zinc-200
          bg-white px-3.5 py-2
          text-xs font-semibold text-zinc-800
          shadow-xs
          transition-all duration-150
          hover:border-zinc-400 hover:bg-zinc-50/50
          focus:outline-none focus:ring-2 focus:ring-zinc-900/10 focus:border-zinc-900
          ${isOpen ? 'border-zinc-900 shadow-sm ring-2 ring-zinc-900/10' : ''}
          ${triggerClassName}
        `}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
      >
        <span className="flex items-center gap-2 truncate">
          {Icon && <Icon className="w-3.5 h-3.5 text-zinc-400 shrink-0" />}
          <span className="truncate">
            {selectedOption ? selectedOption.label : placeholder}
          </span>
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-zinc-400 shrink-0 transition-transform duration-200 ${
            isOpen ? 'rotate-180 text-zinc-700' : ''
          }`}
        />
      </button>

      {/* Popover Menu */}
      {isOpen && (
        <div
          className="
            absolute z-50 mt-1.5 w-full min-w-[220px] max-w-[340px]
            rounded-xl border border-zinc-200
            bg-white shadow-xl shadow-zinc-900/10
            py-1.5
            animate-in fade-in slide-in-from-top-1 duration-150
            max-h-[300px] overflow-y-auto
          "
          role="listbox"
          ref={listRef}
        >
          {options.map((opt, index) => {
            if (opt.separator) {
              return (
                <div
                  key={`sep-${index}`}
                  className="my-1.5 mx-2 border-t border-zinc-100"
                />
              );
            }

            const isSelected = opt.value === value;
            const isHighlighted = index === highlightedIndex;

            return (
              <button
                key={opt.value}
                type="button"
                data-select-item
                onClick={() => handleSelect(opt.value)}
                onMouseEnter={() => setHighlightedIndex(index)}
                className={`
                  w-full flex items-center justify-between gap-2.5
                  px-3 py-2 text-xs font-medium
                  transition-colors duration-75 cursor-pointer text-left
                  ${isHighlighted ? 'bg-zinc-100 text-zinc-900' : 'text-zinc-600'}
                  ${isSelected ? 'text-zinc-900 font-bold bg-zinc-50' : ''}
                `}
                role="option"
                aria-selected={isSelected}
              >
                <span className="flex items-center gap-2 truncate">
                  {opt.icon && (
                    <opt.icon className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                  )}
                  <span className="truncate">{opt.label}</span>
                </span>
                {isSelected && (
                  <Check className="w-3.5 h-3.5 text-zinc-900 shrink-0" />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

Select.displayName = 'Select';
