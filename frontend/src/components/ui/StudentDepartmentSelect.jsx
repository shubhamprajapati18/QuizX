import React, { useState, useEffect } from 'react';
import { getDepartmentDetails, DEFAULT_DEPARTMENTS, normalizeDepartmentId } from '../../data/academicTaxonomy';
import { GraduationCap, ChevronDown, Check, Building2 } from 'lucide-react';

export const StudentDepartmentSelect = ({
  eligibleDepartments = ['ALL'],
  value = '',
  onChange,
  customDepartments = []
}) => {
  const isAllEligible = !eligibleDepartments || eligibleDepartments.length === 0 || eligibleDepartments.includes('ALL');

  // Compute the list of choices available to the student
  const availableChoices = React.useMemo(() => {
    if (isAllEligible) {
      // Filter out universal 'ALL' from student selection list
      const options = DEFAULT_DEPARTMENTS.filter(d => d.id !== 'ALL').map(d => ({
        id: d.id,
        name: d.name,
        shortName: d.shortName,
        label: `${d.name} (${d.shortName})`
      }));
      // Append any custom departments passed in
      customDepartments.forEach(c => {
        if (!options.some(o => o.id === c.id)) {
          options.push({
            id: c.id,
            name: c.name,
            shortName: c.shortName,
            label: `${c.name} (${c.shortName})`
          });
        }
      });
      return options;
    } else {
      // Map specific eligible IDs to metadata
      return eligibleDepartments.map(id => {
        const details = getDepartmentDetails(id, customDepartments);
        return {
          id: details.id,
          name: details.name,
          shortName: details.shortName,
          label: `${details.name} (${details.shortName})`
        };
      });
    }
  }, [eligibleDepartments, isAllEligible, customDepartments]);

  // Handle selection change
  const handleSelectChange = (e) => {
    const selectedId = e.target.value;
    const choice = availableChoices.find(c => c.id === selectedId) || getDepartmentDetails(selectedId, customDepartments);
    if (onChange) {
      onChange(choice.id, choice.name, choice.shortName);
    }
  };

  // If value is passed, resolve matching option ID
  const selectedId = value ? (availableChoices.find(c => c.id === value || c.id === normalizeDepartmentId(value))?.id || value) : '';

  return (
    <div className="space-y-1.5">
      <label className="block text-xs font-bold text-zinc-700 uppercase tracking-wider flex items-center justify-between">
        <span className="flex items-center gap-1.5">
          <GraduationCap className="w-4 h-4 text-zinc-900" /> Department / Field of Study *
        </span>
        {!isAllEligible && (
          <span className="text-[10px] font-mono font-bold text-zinc-900 bg-zinc-100 px-2 py-0.5 rounded border border-zinc-200">
            {availableChoices.length} Eligible Options
          </span>
        )}
      </label>

      <div className="relative">
        <select
          value={selectedId}
          onChange={handleSelectChange}
          required
          className="w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-zinc-900 focus:border-zinc-900 shadow-xs appearance-none pr-10"
        >
          <option value="" disabled>
            {isAllEligible ? '-- Select Your Department / Field --' : '-- Select Eligible Department --'}
          </option>
          {availableChoices.map((choice) => (
            <option key={choice.id} value={choice.id}>
              {choice.label}
            </option>
          ))}
        </select>
        <ChevronDown className="w-4 h-4 text-zinc-400 absolute right-3 top-3 pointer-events-none" />
      </div>

      {!isAllEligible && (
        <p className="text-[11px] text-zinc-500 font-mono">
          Only departments configured for this quiz by educator are shown
        </p>
      )}
    </div>
  );
};
