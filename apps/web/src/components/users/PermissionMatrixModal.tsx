'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { X, Check, Shield, Lock, Layers, Save, RefreshCw, Search, Eye, CheckSquare } from 'lucide-react';
import { notify as toast } from '@/utils/toastNotify';
import { apiFetch } from '@/utils/apiClient';
import { CustomCheckbox } from '@/components/ui/CustomCheckbox';
import { cn } from '@/utils/cn';

interface PermissionItem {
  id: string;
  feature: string;
  action: string;
  name: string;
  description?: string;
}

interface RoleData {
  id: string;
  name: string;
  description?: string | null;
  isSystem: boolean;
  permissions?: Array<{
    permission: PermissionItem;
  }>;
}

interface PermissionMatrixModalProps {
  isOpen: boolean;
  onClose: () => void;
  role: RoleData | null;
  onSuccess: () => void;
}

const FEATURE_CATEGORIES: Array<{
  key: string;
  label: string;
  description: string;
  features: string[];
}> = [
  {
    key: 'master',
    label: 'Master Data',
    description: 'Core entities, instruments, exchanges, and fee schedules',
    features: ['BROKERS', 'CLIENTS', 'SCRIPTS', 'EXCHANGES', 'CURRENCIES', 'EXPIRY_DATES', 'BROKERAGE', 'ACCOUNT_MASTER'],
  },
  {
    key: 'trading',
    label: 'Trading & Data Imports',
    description: 'Trade blotter, closing rates, and import parser templates',
    features: ['TRADES', 'CLOSING_RATES', 'FILE_IMPORT_RULES'],
  },
  {
    key: 'settlement',
    label: 'Settlement & Reports',
    description: 'Settlement cycles, net position, and client/broker invoices',
    features: ['SETTLEMENT', 'REPORTS'],
  },
  {
    key: 'financial',
    label: 'Financial Accounting',
    description: 'General ledger, vouchers, and trial balance',
    features: ['LEDGER', 'VOUCHERS', 'TRIAL_BALANCE'],
  },
  {
    key: 'admin',
    label: 'Administration & Security',
    description: 'Deleted record recovery and RBAC access control',
    features: ['RECYCLE_BIN', 'USER_MANAGEMENT'],
  },
];

const FEATURE_DISPLAY_NAMES: Record<string, string> = {
  BROKERS: 'Brokers',
  CLIENTS: 'Clients',
  SCRIPTS: 'Scripts',
  EXCHANGES: 'Exchanges',
  CURRENCIES: 'Currencies',
  EXPIRY_DATES: 'Expiry Dates',
  BROKERAGE: 'Brokerage Rules',
  ACCOUNT_MASTER: 'Other Accounts',
  TRADES: 'Trades & Trade Import',
  CLOSING_RATES: 'Closing Rates',
  FILE_IMPORT_RULES: 'File Import Rules',
  SETTLEMENT: 'Settlement Operations',
  REPORTS: 'Reports & Exports',
  LEDGER: 'Ledger Report',
  VOUCHERS: 'Vouchers',
  TRIAL_BALANCE: 'Trial Balance',
  RECYCLE_BIN: 'Recycle Bin',
  USER_MANAGEMENT: 'Users & Roles',
};

const ACTION_ORDER = [
  'VIEW',
  'CREATE',
  'EDIT',
  'DELETE',
  'IMPORT',
  'EXPORT',
  'PREVIEW',
  'EXECUTE',
  'RESTORE',
  'ASSIGN_ROLE',
  'MANAGE_ROLES',
];

const ACTION_LABELS: Record<string, string> = {
  VIEW: 'View',
  CREATE: 'Create',
  EDIT: 'Edit',
  DELETE: 'Delete',
  IMPORT: 'Import',
  EXPORT: 'Export',
  PREVIEW: 'Preview',
  EXECUTE: 'Execute',
  RESTORE: 'Restore',
  ASSIGN_ROLE: 'Assign Roles',
  MANAGE_ROLES: 'Manage Roles',
};

export function PermissionMatrixModal({
  isOpen,
  onClose,
  role,
  onSuccess,
}: PermissionMatrixModalProps) {
  const [catalog, setCatalog] = useState<Record<string, PermissionItem[]>>({});
  const [selectedPermIds, setSelectedPermIds] = useState<Set<string>>(new Set());
  const [loadingCatalog, setLoadingCatalog] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [roleName, setRoleName] = useState<string>('');
  const [roleDescription, setRoleDescription] = useState<string>('');
  const [filterQuery, setFilterQuery] = useState<string>('');

  const isOwnerRole = role?.name.toLowerCase() === 'owner';

  useEffect(() => {
    if (!isOpen) return;

    setRoleName(role?.name || '');
    setRoleDescription(role?.description || '');
    setFilterQuery('');

    const initialPermIds = new Set<string>();
    if (role?.permissions) {
      for (const rp of role.permissions) {
        if (rp.permission?.id) {
          initialPermIds.add(rp.permission.id);
        }
      }
    }
    setSelectedPermIds(initialPermIds);

    async function loadCatalog() {
      setLoadingCatalog(true);
      try {
        const res = await apiFetch('/roles/permissions');
        if (res.ok) {
          const data = await res.json();
          setCatalog(data.grouped || {});
        }
      } catch (err) {
        console.error('Failed to load permission catalog:', err);
      } finally {
        setLoadingCatalog(false);
      }
    }
    loadCatalog();
  }, [isOpen, role]);

  const totalCatalogCount = useMemo(() => {
    return Object.values(catalog).reduce((acc, items) => acc + items.length, 0);
  }, [catalog]);

  const sortActions = (items: PermissionItem[]) => {
    return [...items].sort((a, b) => {
      const ia = ACTION_ORDER.indexOf(a.action);
      const ib = ACTION_ORDER.indexOf(b.action);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });
  };

  const togglePermission = (item: PermissionItem) => {
    if (isOwnerRole) return;
    const next = new Set(selectedPermIds);
    const willEnable = !next.has(item.id);

    if (willEnable) {
      next.add(item.id);
      // Auto-enable VIEW for this feature when granting any operational action
      if (item.action !== 'VIEW') {
        const viewItem = (catalog[item.feature] || []).find((p) => p.action === 'VIEW');
        if (viewItem) next.add(viewItem.id);
      }
    } else {
      next.delete(item.id);
      // If VIEW is revoked, revoke dependent actions on the same feature
      if (item.action === 'VIEW') {
        for (const p of catalog[item.feature] || []) {
          next.delete(p.id);
        }
      }
    }
    setSelectedPermIds(next);
  };

  const toggleFeatureAll = (feature: string, selectAll: boolean) => {
    if (isOwnerRole) return;
    const items = catalog[feature] || [];
    const next = new Set(selectedPermIds);
    for (const item of items) {
      if (selectAll) next.add(item.id);
      else next.delete(item.id);
    }
    setSelectedPermIds(next);
  };

  const toggleCategoryAll = (features: string[], selectAll: boolean) => {
    if (isOwnerRole) return;
    const next = new Set(selectedPermIds);
    for (const f of features) {
      for (const item of catalog[f] || []) {
        if (selectAll) next.add(item.id);
        else next.delete(item.id);
      }
    }
    setSelectedPermIds(next);
  };

  const handleSelectAllRole = (selectAll: boolean) => {
    if (isOwnerRole) return;
    if (selectAll) {
      const allIds = new Set<string>();
      for (const items of Object.values(catalog)) {
        for (const item of items) allIds.add(item.id);
      }
      setSelectedPermIds(allIds);
    } else {
      setSelectedPermIds(new Set());
    }
  };

  const handleSelectViewOnly = () => {
    if (isOwnerRole) return;
    const viewIds = new Set<string>();
    for (const items of Object.values(catalog)) {
      for (const item of items) {
        if (item.action === 'VIEW') viewIds.add(item.id);
      }
    }
    setSelectedPermIds(viewIds);
  };

  const handleSave = async () => {
    if (!role) return;
    if (isOwnerRole) {
      toast.info('The Owner role has full permanent access by design.');
      onClose();
      return;
    }

    setSaving(true);
    try {
      const payload: Record<string, any> = {
        description: roleDescription.trim() || null,
        permissionIds: Array.from(selectedPermIds),
      };
      if (!role.isSystem && roleName.trim()) {
        payload.name = roleName.trim();
      }

      const res = await apiFetch(`/roles/${role.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || 'Failed to update role permissions');
      }

      toast.success(`Role "${payload.name || role.name}" permissions updated!`);
      onSuccess();
      onClose();
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || 'Error updating role permissions');
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen || !role) return null;

  const q = filterQuery.trim().toLowerCase();

  return (
    <div
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 md:p-6 bg-slate-900/50 backdrop-blur-sm animate-in fade-in duration-150"
    >
      <div className="bg-white w-full max-w-5xl max-h-[92vh] rounded-2xl shadow-2xl flex flex-col overflow-hidden border border-slate-200/90 animate-in zoom-in-95 duration-150">
        {/* Executive Modal Header */}
        <div className="px-6 py-4 bg-slate-50/80 border-b border-slate-200/80 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-blue-50 text-[#2652C8] flex items-center justify-center shrink-0 border border-blue-100/70 shadow-2xs">
              <Shield className="w-4 h-4 stroke-[2.2]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-900 tracking-tight leading-tight">
                  Configure Permissions — <span className="text-[#2652C8]">{role.name}</span>
                </h2>
                {role.isSystem && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-200/80 text-slate-700 tracking-wider uppercase">
                    System Role
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Control exactly which pages and actions (View, Create, Edit, Delete, Import, Export) this role can access.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors cursor-pointer"
            title="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5 bg-white">
          {/* Role Metadata */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 bg-slate-50/70 border border-slate-200/80 rounded-xl">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 uppercase tracking-wide mb-1">
                Role Name
              </label>
              <input
                type="text"
                value={roleName}
                onChange={(e) => setRoleName(e.target.value)}
                disabled={isOwnerRole || role.isSystem}
                className="w-full h-9 text-xs font-semibold px-3 rounded-lg border border-slate-200 bg-white text-slate-900 focus:outline-none focus:border-[#2652C8] focus:ring-2 focus:ring-[#2652C8]/15 disabled:opacity-60 disabled:bg-slate-100"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-600 uppercase tracking-wide mb-1">
                Description
              </label>
              <input
                type="text"
                value={roleDescription}
                onChange={(e) => setRoleDescription(e.target.value)}
                placeholder="Brief description of this role's responsibilities..."
                disabled={isOwnerRole}
                className="w-full h-9 text-xs px-3 rounded-lg border border-slate-200 bg-white text-slate-800 focus:outline-none focus:border-[#2652C8] focus:ring-2 focus:ring-[#2652C8]/15 disabled:opacity-60 disabled:bg-slate-100"
              />
            </div>
          </div>

          {/* Owner Notice Banner */}
          {isOwnerRole && (
            <div className="p-3.5 rounded-xl bg-blue-50/80 border border-blue-200/80 flex items-center gap-3 text-slate-800">
              <Lock className="w-4 h-4 text-[#2652C8] shrink-0" />
              <div className="text-xs">
                <strong>System Safety Rule:</strong> The <strong>Owner</strong> role retains permanent, unrestricted access to all modules and security settings to prevent lockouts.
              </div>
            </div>
          )}

          {/* Filter & Quick Presets Toolbar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-xs">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={filterQuery}
                onChange={(e) => setFilterQuery(e.target.value)}
                placeholder="Filter modules or actions..."
                className="w-full h-9 pl-8 pr-3 text-xs rounded-lg border border-slate-200 bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#2652C8] focus:ring-2 focus:ring-[#2652C8]/15"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-slate-600 mr-1">
                {isOwnerRole ? totalCatalogCount : selectedPermIds.size} / {totalCatalogCount} enabled
              </span>
              {!isOwnerRole && (
                <>
                  <button
                    type="button"
                    onClick={handleSelectViewOnly}
                    className="h-8 px-3 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 rounded-lg border border-slate-200 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Eye className="w-3.5 h-3.5 text-[#2652C8]" />
                    <span>View Only</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectAllRole(true)}
                    className="h-8 px-3 text-xs font-semibold text-[#2652C8] bg-blue-50 hover:bg-blue-100/80 rounded-lg border border-blue-200 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <CheckSquare className="w-3.5 h-3.5" />
                    <span>Grant All</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectAllRole(false)}
                    className="h-8 px-3 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200/80 rounded-lg border border-slate-200 cursor-pointer transition-colors"
                  >
                    Clear All
                  </button>
                </>
              )}
            </div>
          </div>

          {loadingCatalog ? (
            <div className="flex items-center justify-center py-12 gap-2 text-slate-500 text-xs">
              <RefreshCw className="w-4 h-4 animate-spin text-[#2652C8]" />
              <span>Loading system permission catalog…</span>
            </div>
          ) : (
            <div className="space-y-5">
              {FEATURE_CATEGORIES.map((category) => {
                const matchingFeatures = category.features.filter((fKey) => {
                  const items = catalog[fKey] || [];
                  if (items.length === 0) return false;
                  if (!q) return true;
                  const fLabel = (FEATURE_DISPLAY_NAMES[fKey] || fKey).toLowerCase();
                  return (
                    fLabel.includes(q) ||
                    fKey.toLowerCase().includes(q) ||
                    items.some(
                      (i) =>
                        i.action.toLowerCase().includes(q) ||
                        (ACTION_LABELS[i.action] || '').toLowerCase().includes(q)
                    )
                  );
                });

                if (matchingFeatures.length === 0) return null;

                return (
                  <div key={category.key} className="border border-slate-200/90 rounded-xl overflow-hidden shadow-2xs">
                    {/* Category Header */}
                    <div className="bg-slate-50/90 px-4 py-2.5 border-b border-slate-200/80 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Layers className="w-4 h-4 text-[#2652C8]" />
                        <div>
                          <span className="text-xs font-bold uppercase tracking-wider text-slate-800">
                            {category.label}
                          </span>
                          <span className="hidden sm:inline text-[11px] text-slate-500 ml-2">
                            — {category.description}
                          </span>
                        </div>
                      </div>
                      {!isOwnerRole && (
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => toggleCategoryAll(matchingFeatures, true)}
                            className="text-[11px] text-[#2652C8] hover:underline font-semibold cursor-pointer"
                          >
                            Select Section
                          </button>
                          <span className="text-slate-300">|</span>
                          <button
                            type="button"
                            onClick={() => toggleCategoryAll(matchingFeatures, false)}
                            className="text-[11px] text-slate-500 hover:text-slate-800 hover:underline cursor-pointer"
                          >
                            Clear
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Feature Rows */}
                    <div className="divide-y divide-slate-100">
                      {matchingFeatures.map((featureKey) => {
                        const featureItems = sortActions(catalog[featureKey] || []);
                        const featureName = FEATURE_DISPLAY_NAMES[featureKey] || featureKey;
                        const allSelected = featureItems.every((item) => selectedPermIds.has(item.id));

                        return (
                          <div key={featureKey} className="p-4 hover:bg-slate-50/40 transition-colors">
                            <div className="flex items-center justify-between gap-2 mb-3">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-bold text-slate-900">{featureName}</span>
                                <span className="text-[10px] text-slate-400 font-mono bg-slate-100 px-1.5 py-0.5 rounded">
                                  {featureKey}
                                </span>
                              </div>
                              {!isOwnerRole && (
                                <button
                                  type="button"
                                  onClick={() => toggleFeatureAll(featureKey, !allSelected)}
                                  className="text-[11px] font-semibold text-[#2652C8] hover:underline cursor-pointer"
                                >
                                  {allSelected ? 'Deselect All' : 'Select All'}
                                </button>
                              )}
                            </div>

                            {/* Action Checkboxes */}
                            <div className="flex flex-wrap gap-2">
                              {featureItems.map((item) => {
                                const checked = isOwnerRole || selectedPermIds.has(item.id);
                                const isDestructive = item.action === 'DELETE';
                                const actionLabel = ACTION_LABELS[item.action] || item.action;

                                return (
                                  <button
                                    key={item.id}
                                    type="button"
                                    disabled={isOwnerRole}
                                    onClick={() => togglePermission(item)}
                                    title={item.description || item.name}
                                    className={cn(
                                      'inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs transition-all select-none',
                                      checked
                                        ? isDestructive
                                          ? 'bg-rose-50/90 border-rose-300 text-rose-800 font-semibold shadow-2xs'
                                          : 'bg-blue-50/90 border-[#2652C8]/40 text-[#1E42A8] font-semibold shadow-2xs'
                                        : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300 hover:bg-slate-50',
                                      isOwnerRole ? 'cursor-not-allowed opacity-90' : 'cursor-pointer'
                                    )}
                                  >
                                    <CustomCheckbox
                                      checked={checked}
                                      onChange={() => {}}
                                      className="pointer-events-none"
                                    />
                                    <span>{actionLabel}</span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3.5 border-t border-slate-200/80 bg-slate-50/80 flex items-center justify-between shrink-0 rounded-b-2xl">
          <p className="text-[11px] text-slate-500 hidden sm:block">
            Tip: Enabling Create, Edit, or Delete automatically grants View access for that module.
          </p>
          <div className="flex items-center gap-2.5 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 text-xs font-semibold text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
            >
              {isOwnerRole ? 'Close' : 'Cancel'}
            </button>
            {!isOwnerRole && (
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="h-9 px-5 text-xs font-semibold rounded-lg text-white bg-[#2652C8] hover:bg-[#1E42A8] transition-colors shadow-xs inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {saving ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Saving…</span>
                  </>
                ) : (
                  <>
                    <Save className="w-3.5 h-3.5" />
                    <span>Save Permissions</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
