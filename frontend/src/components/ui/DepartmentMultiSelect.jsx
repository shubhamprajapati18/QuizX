import React, { useState, useRef, useEffect } from 'react';
import { 
  ACADEMIC_PROGRAMS, 
  DEFAULT_DEPARTMENTS, 
  filterDepartments, 
  getDepartmentDetails, 
  createCustomDepartment 
} from '../../data/academicTaxonomy';
import { Search, Plus, X, Check, Globe, GraduationCap, ChevronDown, Sparkles } from 'lucide-react';
import { Modal } from './Modal';
import { Input } from './Input';
import { Button } from './Button';

export const DepartmentMultiSelect = ({
  selectedDepartments = ['ALL'],
  selectedProgram = 'btech',
  onChangeDepartments,
  onChangeProgram,
  customDepartments = [],
  onAddCustomDepartment
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [showCustomModal, setShowCustomModal] = useState(false);
  const [customForm, setCustomForm] = useState({ name: '', shortName: '' });
  const [customError, setCustomError] = useState('');

  const containerRef = useRef(null);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const isAllSelected = selectedDepartments.length === 1 && selectedDepartments[0] === 'ALL';

  const availableOptions = filterDepartments(selectedProgram, searchQuery, customDepartments);

  const handleToggleAll = () => {
    if (isAllSelected) {
      // Switch from ALL to default first department for the program
      const firstDept = availableOptions[0] ? availableOptions[0].id : 'computer_science';
      onChangeDepartments([firstDept]);
    } else {
      // Switch to ALL
      onChangeDepartments(['ALL']);
    }
  };

  const handleSelectDepartment = (deptId) => {
    if (isAllSelected) {
      onChangeDepartments([deptId]);
      return;
    }

    if (selectedDepartments.includes(deptId)) {
      // Remove
      const next = selectedDepartments.filter(id => id !== deptId);
      if (next.length === 0) {
        onChangeDepartments(['ALL']);
      } else {
        onChangeDepartments(next);
      }
    } else {
      // Add
      onChangeDepartments([...selectedDepartments.filter(id => id !== 'ALL'), deptId]);
    }
  };

  const handleRemoveChip = (deptId, e) => {
    e.stopPropagation();
    const next = selectedDepartments.filter(id => id !== deptId);
    if (next.length === 0) {
      onChangeDepartments(['ALL']);
    } else {
      onChangeDepartments(next);
    }
  };

  const handleCreateCustom = (e) => {
    e.preventDefault();
    setCustomError('');

    if (!customForm.name.trim()) {
      setCustomError('Please provide a department display name.');
      return;
    }

    const newDept = createCustomDepartment(customForm.name, customForm.shortName);
    
    if (onAddCustomDepartment) {
      onAddCustomDepartment(newDept);
    }

    // Auto-select the newly created custom department
    if (isAllSelected) {
      onChangeDepartments([newDept.id]);
    } else if (!selectedDepartments.includes(newDept.id)) {
      onChangeDepartments([...selectedDepartments.filter(id => id !== 'ALL'), newDept.id]);
    }

    setCustomForm({ name: '', shortName: '' });
    setShowCustomModal(false);
    setSearchQuery('');
  };

  return (
    <div className="space-y-4">
      {/* 1. Academic Program / Degree Selector */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-bold text-zinc-700 uppercase tracking-wider mb-1 flex items-center gap-1.5">
            <GraduationCap className="w-4 h-4 text-zinc-900" /> Academic Program / Degree
          </label>
          <div className="relative">
            <select
              value={selectedProgram || 'btech'}
              onChange={(e) => onChangeProgram(e.target.value)}
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs sm:text-sm font-semibold text-zinc-900 focus:border-zinc-900 shadow-xs appearance-none"
            >
              {ACADEMIC_PROGRAMS.map(prog => (
                <option key={prog.id} value={prog.id}>
                  {prog.name}
                </option>
              ))}
            </select>
            <ChevronDown className="w-4 h-4 text-zinc-400 absolute right-3 top-2.5 pointer-events-none" />
          </div>
          <p className="text-[11px] text-zinc-500 mt-1 font-mono">
            Sets the context for department suggestions
          </p>
        </div>

        {/* 2. Open to All Toggle */}
        <div>
          <label className="block text-xs font-bold text-zinc-700 uppercase tracking-wider mb-1 flex items-center gap-1.5">
            <Globe className="w-4 h-4 text-zinc-900" /> Target Access Scope
          </label>
          <button
            type="button"
            onClick={handleToggleAll}
            className={`w-full py-2 px-3 rounded-lg border text-xs font-bold transition-all flex items-center justify-between shadow-xs ${
              isAllSelected 
                ? 'border-zinc-900 bg-zinc-900 text-white' 
                : 'border-zinc-300 bg-white text-zinc-700 hover:border-zinc-400'
            }`}
          >
            <span className="flex items-center gap-2">
              <Globe className="w-4 h-4" />
              {isAllSelected ? 'Open to All Departments' : 'Restricted to Selected Departments'}
            </span>
            <span className="text-[10px] font-mono uppercase bg-white/20 px-2 py-0.5 rounded">
              {isAllSelected ? 'ALL' : `${selectedDepartments.length} Selected`}
            </span>
          </button>
          <p className="text-[11px] text-zinc-500 mt-1 font-mono">
            {isAllSelected ? 'Any student can attempt regardless of branch' : 'Only students matching selected departments can attempt'}
          </p>
        </div>
      </div>

      {/* 3. Searchable Multi-Select Component for Departments */}
      {!isAllSelected && (
        <div ref={containerRef} className="relative space-y-2">
          <label className="block text-xs font-bold text-zinc-700 uppercase tracking-wider">
            Eligible Departments / Fields of Study *
          </label>

          {/* Input Box displaying Selected Chips */}
          <div
            onClick={() => setIsOpen(true)}
            className="min-h-[46px] p-2 rounded-lg border border-zinc-300 bg-white focus-within:border-zinc-900 flex flex-wrap items-center gap-1.5 cursor-pointer shadow-xs"
          >
            {selectedDepartments.map(deptId => {
              const info = getDepartmentDetails(deptId, customDepartments);
              return (
                <span
                  key={deptId}
                  className="inline-flex items-center gap-1 bg-zinc-900 text-white text-xs font-mono font-bold px-2.5 py-1 rounded-md shadow-2xs"
                >
                  <span>{info.shortName}</span>
                  <span className="text-zinc-400 text-[10px] max-w-[120px] truncate hidden sm:inline">({info.name})</span>
                  <button
                    type="button"
                    onClick={(e) => handleRemoveChip(deptId, e)}
                    className="hover:bg-zinc-700 rounded p-0.5 ml-0.5 text-zinc-300 hover:text-white"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </span>
              );
            })}

            <input
              type="text"
              placeholder={selectedDepartments.length === 0 ? "Search & add departments..." : "Add more..."}
              value={searchQuery}
              onFocus={() => setIsOpen(true)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setIsOpen(true);
              }}
              className="flex-1 min-w-[120px] text-xs font-medium border-0 focus:ring-0 p-1 text-zinc-900 placeholder-zinc-400 bg-transparent"
            />

            <ChevronDown className="w-4 h-4 text-zinc-400 ml-auto shrink-0" />
          </div>

          {/* Search Dropdown Popup */}
          {isOpen && (
            <div className="absolute left-0 right-0 top-full mt-1 bg-white border border-zinc-300 rounded-xl shadow-lg z-50 max-h-64 overflow-y-auto divide-y divide-zinc-100">
              <div className="p-2 bg-zinc-50 border-b border-zinc-200 flex items-center justify-between">
                <span className="text-[10px] font-mono font-bold uppercase text-zinc-500">
                  Select Departments ({availableOptions.length} available)
                </span>
                <button
                  type="button"
                  onClick={() => setShowCustomModal(true)}
                  className="text-[11px] font-mono font-bold text-zinc-900 hover:underline flex items-center gap-1 bg-white px-2 py-1 rounded border border-zinc-300"
                >
                  <Plus className="w-3.5 h-3.5 text-zinc-900" /> Add Custom
                </button>
              </div>

              {availableOptions.length === 0 ? (
                <div className="p-4 text-center">
                  <p className="text-xs text-zinc-500">No matching department found for "{searchQuery}"</p>
                  <button
                    type="button"
                    onClick={() => {
                      setCustomForm({ name: searchQuery, shortName: searchQuery.slice(0, 4).toUpperCase() });
                      setShowCustomModal(true);
                    }}
                    className="mt-2 text-xs font-bold text-zinc-900 hover:underline inline-flex items-center gap-1"
                  >
                    <Plus className="w-4 h-4" /> Add "{searchQuery}" as Custom Department
                  </button>
                </div>
              ) : (
                <div className="p-1">
                  {availableOptions.map((dept) => {
                    const isSelected = selectedDepartments.includes(dept.id);
                    return (
                      <div
                        key={dept.id}
                        onClick={() => handleSelectDepartment(dept.id)}
                        className={`p-2.5 rounded-lg flex items-center justify-between cursor-pointer text-xs transition-colors ${
                          isSelected ? 'bg-zinc-100 font-bold text-zinc-900' : 'hover:bg-zinc-50 text-zinc-700'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span className="w-12 text-center font-mono font-bold bg-zinc-900 text-white text-[10px] px-1.5 py-0.5 rounded">
                            {dept.shortName}
                          </span>
                          <span className="font-semibold text-zinc-900">{dept.name}</span>
                          {dept.isCustom && (
                            <span className="text-[9px] font-mono font-bold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200">
                              Custom
                            </span>
                          )}
                        </div>

                        {isSelected && <Check className="w-4 h-4 text-zinc-900" />}
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="p-2 bg-zinc-50 border-t border-zinc-200 text-center">
                <button
                  type="button"
                  onClick={() => setShowCustomModal(true)}
                  className="w-full py-1.5 text-xs font-bold text-zinc-900 hover:bg-zinc-200/60 rounded flex items-center justify-center gap-1 font-mono"
                >
                  <Sparkles className="w-3.5 h-3.5" /> Don't see your department? Add Custom Department
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 4. Modal to Add Custom Department */}
      <Modal
        isOpen={showCustomModal}
        onClose={() => setShowCustomModal(false)}
        title="Add Custom Department / Field of Study"
        description="Define a custom academic department if it is not present in the default catalog:"
      >
        <form onSubmit={handleCreateCustom} className="space-y-4 py-2">
          {customError && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-800 text-xs rounded-lg">
              {customError}
            </div>
          )}

          <Input
            label="Department Full Display Name *"
            placeholder="e.g. Robotics & Automation Engineering"
            value={customForm.name}
            onChange={(e) => setCustomForm({ ...customForm, name: e.target.value })}
            required
          />

          <Input
            label="Short Name / Abbreviation (Optional)"
            placeholder="e.g. ROB / RAE"
            value={customForm.shortName}
            onChange={(e) => setCustomForm({ ...customForm, shortName: e.target.value })}
            helperText="Used as a tag chip in filters and analytics"
          />

          <div className="flex justify-end gap-3 pt-4 border-t border-zinc-100">
            <Button variant="outline" type="button" onClick={() => setShowCustomModal(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" icon={Plus}>
              Add & Select Department
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
