import React, { useState, useRef, useEffect } from "react";
import { Button } from "../ui/Button";

/**
 * Clean Shadcn-style Black & White Dropdown
 * Displays exactly two minimalist options:
 * - PDF
 * - CSV
 */
export const DownloadReportDropdown = ({
  onDownloadPdf,
  onExportCsv,
  disabled = false,
  loadingFormat = null,
  buttonText = "Download Result",
  className = "",
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef(null);

  // Close dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen]);

  const handleSelect = async (actionFn) => {
    setIsOpen(false);
    if (actionFn) {
      await actionFn();
    }
  };

  const isLoading = Boolean(loadingFormat);

  return (
    <div className={`relative inline-block text-left ${className}`} ref={dropdownRef}>
      <Button
        variant="outline"
        size="sm"
        disabled={disabled || isLoading}
        onClick={() => setIsOpen((prev) => !prev)}
        className="font-medium border-zinc-200 text-zinc-900 hover:bg-zinc-100 hover:text-zinc-900"
      >
        <span className="text-xs font-semibold">
          {isLoading ? `Generating ${loadingFormat?.toUpperCase()}...` : buttonText}
        </span>
      </Button>

      {isOpen && (
        <div className="absolute right-0 mt-1 w-24 origin-top-right rounded-md bg-white p-1 shadow-md border border-zinc-200 focus:outline-none z-50">
          <div className="space-y-0.5">
            {/* Option 1: PDF */}
            {onDownloadPdf && (
              <button
                type="button"
                onClick={() => handleSelect(onDownloadPdf)}
                className="w-full px-2.5 py-1.5 rounded text-xs font-semibold text-zinc-700 hover:text-zinc-900 hover:bg-zinc-100 transition-colors text-left"
              >
                PDF
              </button>
            )}

            {/* Option 2: CSV */}
            {onExportCsv && (
              <button
                type="button"
                onClick={() => handleSelect(onExportCsv)}
                className="w-full px-2.5 py-1.5 rounded text-xs font-semibold text-zinc-700 hover:text-zinc-900 hover:bg-zinc-100 transition-colors text-left"
              >
                CSV
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
