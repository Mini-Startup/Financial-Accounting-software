'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Users,
  Shield,
  Plus,
  Search,
  Lock,
  Layers,
  CheckCircle2,
  Trash2,
  RefreshCw,
  Sliders,
  AlertTriangle,
} from 'lucide-react';
import { notify as toast } from '@/utils/toastNotify';
import { apiFetch } from '@/utils/apiClient';
import { usePermissions } from '@/context/AuthPermissionsContext';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FormField } from '@/components/ui/FormField';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { UniversalDropdown } from '@/components/ui/UniversalDropdown';
import { PermissionMatrixModal } from './PermissionMatrixModal';
import { formatDisplayDate } from '@/utils/formatters';

interface UserRecord {
  id: string;
  name: string | null;
  email: string;
  roleId: string | null;
  createdAt: string;
  role?: {
    id: string;
    name: string;
    description: string | null;
    isSystem: boolean;
  } | null;
}

interface RoleRecord {
  id: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  _count: {
    users: number;
  };
  permissions?: Array<{
    permission: {
      id: string;
      feature: string;
      action: string;
      name: string;
    };
  }>;
}

export function UserManagementDashboard() {
  const { isOwner, isAdmin, hasPermission, userId: currentUserId } = usePermissions();

  const [activeTab, setActiveTab] = useState<'USERS' | 'ROLES'>('USERS');
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [roles, setRoles] = useState<RoleRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Role Assignment Confirmation
  const [roleChangeConfirm, setRoleChangeConfirm] = useState<{
    isOpen: boolean;
    user: UserRecord;
    newRole: RoleRecord;
  } | null>(null);
  const [isUpdatingRole, setIsUpdatingRole] = useState<boolean>(false);

  // Permission Matrix Modal
  const [selectedRoleForMatrix, setSelectedRoleForMatrix] = useState<RoleRecord | null>(null);

  // Create Role Modal
  const [createRoleModal, setCreateRoleModal] = useState<{
    isOpen: boolean;
    name: string;
    description: string;
    saving: boolean;
  }>({
    isOpen: false,
    name: '',
    description: '',
    saving: false,
  });

  // Delete Role Confirmation
  const [deleteRoleConfirm, setDeleteRoleConfirm] = useState<RoleRecord | null>(null);
  const [isDeletingRole, setIsDeletingRole] = useState<boolean>(false);

  const canManageRoles = hasPermission('USER_MANAGEMENT', 'MANAGE_ROLES');
  const canAssignRole = hasPermission('USER_MANAGEMENT', 'ASSIGN_ROLE');

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [usersRes, rolesRes] = await Promise.all([
        apiFetch('/users'),
        apiFetch('/roles'),
      ]);

      if (usersRes.ok) {
        const usersData = await usersRes.json();
        setUsers(usersData);
      }
      if (rolesRes.ok) {
        const rolesData = await rolesRes.json();
        setRoles(rolesData);
      }
    } catch (err) {
      console.error('Failed to load user management data:', err);
      toast.error('Failed to connect to the server');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Filtered users for search
  const filteredUsers = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return users;
    return users.filter(
      (u) =>
        (u.name || '').toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.role?.name || '').toLowerCase().includes(q)
    );
  }, [users, searchQuery]);

  // Roles assignable by current actor
  const assignableRoles = useMemo(() => {
    if (isOwner) return roles;
    // Admins cannot assign Owner or Admin
    return roles.filter(
      (r) => r.name.toLowerCase() !== 'owner' && r.name.toLowerCase() !== 'admin'
    );
  }, [roles, isOwner]);

  const handleRoleSelection = (user: UserRecord, targetRoleId: string) => {
    if (user.roleId === targetRoleId) return;
    const targetRole = roles.find((r) => r.id === targetRoleId);
    if (!targetRole) return;

    // Safety check: Admin cannot change Owner or another Admin
    const userIsOwner = user.role?.name.toLowerCase() === 'owner';
    const userIsAdmin = user.role?.name.toLowerCase() === 'admin';
    if ((userIsOwner || userIsAdmin) && !isOwner) {
      toast.error('Only application Owners can modify the roles of Admins and Owners.');
      return;
    }

    setRoleChangeConfirm({
      isOpen: true,
      user,
      newRole: targetRole,
    });
  };

  const handleConfirmRoleChange = async () => {
    if (!roleChangeConfirm) return;
    setIsUpdatingRole(true);
    try {
      const res = await apiFetch(`/users/${roleChangeConfirm.user.id}/role`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roleId: roleChangeConfirm.newRole.id }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || 'Failed to update user role');
      }

      toast.success(
        `Assigned "${roleChangeConfirm.newRole.name}" role to ${
          roleChangeConfirm.user.name || roleChangeConfirm.user.email
        }.`
      );
      setRoleChangeConfirm(null);
      await fetchData();
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || 'Failed to assign role');
    } finally {
      setIsUpdatingRole(false);
    }
  };

  const handleCreateRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createRoleModal.name.trim()) {
      toast.error('Role name is required');
      return;
    }

    setCreateRoleModal((prev) => ({ ...prev, saving: true }));
    try {
      const res = await apiFetch('/roles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: createRoleModal.name.trim(),
          description: createRoleModal.description.trim() || undefined,
          permissionIds: [],
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || 'Failed to create role');
      }

      const newRole = await res.json();
      toast.success(`Role "${newRole.name}" created successfully!`);
      setCreateRoleModal({ isOpen: false, name: '', description: '', saving: false });
      await fetchData();

      // Automatically open permission matrix for the newly created role
      setSelectedRoleForMatrix(newRole);
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || 'Failed to create role');
      setCreateRoleModal((prev) => ({ ...prev, saving: false }));
    }
  };

  const handleDeleteRole = async () => {
    if (!deleteRoleConfirm) return;
    setIsDeletingRole(true);
    try {
      const res = await apiFetch(`/roles/${deleteRoleConfirm.id}`, {
        method: 'DELETE',
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || 'Failed to delete role');
      }

      toast.success(`Role "${deleteRoleConfirm.name}" was deleted.`);
      setDeleteRoleConfirm(null);
      await fetchData();
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || 'Failed to delete role');
    } finally {
      setIsDeletingRole(false);
    }
  };

  const getRoleBadgeStyle = (roleName: string) => {
    switch (roleName.toLowerCase()) {
      case 'owner':
        return 'bg-purple-100 text-purple-800 border-purple-200';
      case 'admin':
        return 'bg-emerald-100 text-emerald-800 border-emerald-200';
      case 'employee':
        return 'bg-blue-100 text-blue-800 border-blue-200';
      case 'viewer':
        return 'bg-slate-100 text-slate-700 border-slate-200';
      default:
        return 'bg-amber-100 text-amber-800 border-amber-200';
    }
  };

  return (
    <div className="space-y-6">
      {/* Controls & Tab Switcher */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <SegmentedControl
          size="sm"
          value={activeTab}
          onChange={(val) => setActiveTab(val)}
          options={[
            { value: 'USERS', label: 'Users', count: users.length, icon: <Users className="w-3.5 h-3.5" /> },
            { value: 'ROLES', label: 'Roles & permissions', count: roles.length, icon: <Shield className="w-3.5 h-3.5" /> },
          ]}
        />
        <p className="text-[12px] text-[#64748B]">
          Assign team member roles and customize granular module permissions.
        </p>
      </div>

      {/* Tab 1: User Directory */}
      {activeTab === 'USERS' && (
        <div className="space-y-4">
          {/* Controls Bar */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search user by name, email, or role..."
                className="w-full h-9 text-[13px] pl-9 pr-3 rounded-[8px] border border-[#CBD5E1] bg-white focus:outline-none focus:border-[#2358D5] focus:ring-2 focus:ring-[#2358D5]/20 transition-colors"
              />
            </div>
            <Button
              variant="secondary"
              onClick={fetchData}
              disabled={loading}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </Button>
          </div>

          {/* Users Table */}
          <div className="card bg-white rounded-2xl shadow-xs border border-border-light overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/70 text-slate-600 uppercase text-[10px] tracking-wider font-semibold">
                    <th className="p-3.5">User</th>
                    <th className="p-3.5">Email</th>
                    <th className="p-3.5">Current Role</th>
                    <th className="p-3.5">Member Since</th>
                    <th className="p-3.5 text-right">Assign Role</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr>
                      <td colSpan={5} className="py-12 text-center text-slate-400">
                        <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-[#2358D5]" />
                        <span>Loading team members…</span>
                      </td>
                    </tr>
                  ) : filteredUsers.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-12 text-center text-slate-400">
                        No team members matching your search.
                      </td>
                    </tr>
                  ) : (
                    filteredUsers.map((u) => {
                      const roleName = u.role?.name || 'Unassigned';
                      const isOwnerUser = roleName.toLowerCase() === 'owner';
                      const isAdminUser = roleName.toLowerCase() === 'admin';
                      const canModifyThisUser = canAssignRole && (isOwner || (!isOwnerUser && !isAdminUser));

                      return (
                        <tr key={u.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="p-3.5 font-medium text-slate-800">
                            <div className="flex items-center gap-2.5">
                              <div className="w-8 h-8 rounded-lg bg-[#EAF0FD] text-[#2358D5] font-semibold flex items-center justify-center text-xs shrink-0">
                                {(u.name || u.email || 'U')[0].toUpperCase()}
                              </div>
                              <span className="font-semibold text-slate-900">
                                {u.name || 'Unnamed User'}
                              </span>
                              {u.id === currentUserId && (
                                <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-slate-100 text-slate-500 uppercase">
                                  You
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="p-3.5 font-mono text-slate-600">{u.email}</td>
                          <td className="p-3.5">
                            <span
                              className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-md border ${getRoleBadgeStyle(
                                roleName
                              )}`}
                            >
                              {isOwnerUser && <Lock className="w-3 h-3" />}
                              <span>{roleName}</span>
                            </span>
                          </td>
                          <td className="p-3.5 text-[#475569] tabular-nums">{formatDisplayDate(u.createdAt)}</td>
                          <td className="p-3.5 text-right">
                            {canModifyThisUser ? (
                              <div className="w-40 ml-auto text-left">
                                <UniversalDropdown
                                  value={u.roleId || ''}
                                  options={assignableRoles.map((r) => ({ value: r.id, label: r.name }))}
                                  onChange={(val) => handleRoleSelection(u, val)}
                                  searchable={false}
                                  placeholder="Assign role"
                                />
                              </div>
                            ) : (
                              <span className="text-xs text-[#94A3B8]">
                                Protected
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Roles & Permissions Matrix */}
      {activeTab === 'ROLES' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-800">Configured System Roles</h2>
              <p className="text-xs text-slate-500">
                Manage roles and assign granular function permissions across all features.
              </p>
            </div>
            {canManageRoles && (
              <button
                type="button"
                onClick={() => setCreateRoleModal({ isOpen: true, name: '', description: '', saving: false })}
                className="h-9.5 px-4 inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-[#2652C8] hover:bg-[#1E42A8] rounded-lg shadow-xs transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Create Custom Role</span>
              </button>
            )}
          </div>

          {/* Role Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {roles.map((r) => {
              const isOwnerRole = r.name.toLowerCase() === 'owner';
              const isAdminRole = r.name.toLowerCase() === 'admin';
              const permCount = r.permissions?.length ?? 0;

              return (
                <div
                  key={r.id}
                  className="card bg-white p-5 rounded-2xl border border-border-light shadow-xs flex flex-col justify-between hover:shadow-md transition-shadow"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-bold text-slate-900 font-display">{r.name}</h3>
                        {r.isSystem && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 uppercase">
                            System
                          </span>
                        )}
                      </div>
                      <span
                        className={`text-xs font-bold px-2.5 py-0.5 rounded-md border ${getRoleBadgeStyle(
                          r.name
                        )}`}
                      >
                        {r._count.users} user(s)
                      </span>
                    </div>

                    <p className="text-xs text-slate-600 min-h-9 line-clamp-2">
                      {r.description || 'No description provided.'}
                    </p>

                    <div className="flex items-center gap-1.5 text-xs text-slate-500 pt-1 border-t border-slate-100">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      <span>{isOwnerRole ? 'All permissions (Full Access)' : `${permCount} function permissions active`}</span>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center justify-between gap-2 pt-4 mt-4 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => setSelectedRoleForMatrix(r)}
                      className="h-8.5 px-3 flex-1 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-[#2652C8] bg-blue-50/70 hover:bg-blue-100/80 border border-blue-200/80 rounded-lg transition-colors cursor-pointer"
                    >
                      <Sliders className="w-3.5 h-3.5" />
                      <span>Configure Permissions</span>
                    </button>

                    {!r.isSystem && canManageRoles && r._count.users === 0 && (
                      <button
                        type="button"
                        onClick={() => setDeleteRoleConfirm(r)}
                        className="p-2 text-rose-600 hover:bg-rose-50 rounded-lg border border-rose-200 transition-colors cursor-pointer"
                        title="Delete Role"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Role Assignment Confirm Dialog */}
      {roleChangeConfirm && (
        <ConfirmDialog
          isOpen={roleChangeConfirm.isOpen}
          title="Confirm Role Change"
          message={`Are you sure you want to change the role of ${
            roleChangeConfirm.user.name || roleChangeConfirm.user.email
          } from "${roleChangeConfirm.user.role?.name || 'Unassigned'}" to "${
            roleChangeConfirm.newRole.name
          }"?`}
          confirmLabel={isUpdatingRole ? 'Updating…' : 'Yes, Update Role'}
          cancelLabel="Cancel"
          variant="info"
          onConfirm={handleConfirmRoleChange}
          onCancel={() => setRoleChangeConfirm(null)}
        />
      )}

      {/* Delete Role Confirm Dialog */}
      {deleteRoleConfirm && (
        <ConfirmDialog
          isOpen={Boolean(deleteRoleConfirm)}
          title={`Delete Role "${deleteRoleConfirm.name}"?`}
          message="Are you sure you want to permanently delete this custom role? This action cannot be undone."
          confirmLabel={isDeletingRole ? 'Deleting…' : 'Delete Role'}
          cancelLabel="Cancel"
          variant="danger"
          onConfirm={handleDeleteRole}
          onCancel={() => setDeleteRoleConfirm(null)}
        />
      )}

      {/* Permission Matrix Modal */}
      {selectedRoleForMatrix && (
        <PermissionMatrixModal
          isOpen={Boolean(selectedRoleForMatrix)}
          onClose={() => setSelectedRoleForMatrix(null)}
          role={selectedRoleForMatrix}
          onSuccess={fetchData}
        />
      )}

      {/* Create Custom Role Modal */}
      <Modal
        isOpen={createRoleModal.isOpen}
        onClose={() => setCreateRoleModal({ isOpen: false, name: '', description: '', saving: false })}
        size="sm"
        isDirty={Boolean(createRoleModal.name || createRoleModal.description)}
        preventClose={createRoleModal.saving}
        onSubmit={() => {
          const fakeEvent = { preventDefault: () => {} } as React.FormEvent;
          handleCreateRole(fakeEvent);
        }}
        title="Create new role"
        description="Define a custom role, then configure its permissions."
        footer={
          <div className="flex items-center justify-end gap-2 w-full">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setCreateRoleModal({ isOpen: false, name: '', description: '', saving: false })}
              disabled={createRoleModal.saving}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="createRoleForm"
              variant="primary"
              loading={createRoleModal.saving}
              loadingText="Creating…"
            >
              Create &amp; configure
            </Button>
          </div>
        }
      >
        <form id="createRoleForm" onSubmit={handleCreateRole} className="space-y-4">
          <FormField label="Role name" htmlFor="role-name" required>
            <Input
              id="role-name"
              required
              placeholder="Risk Manager, Senior Accountant"
              value={createRoleModal.name}
              onChange={(e) => setCreateRoleModal((prev) => ({ ...prev, name: e.target.value }))}
            />
          </FormField>
          <FormField label="Description" htmlFor="role-desc">
            <textarea
              id="role-desc"
              rows={3}
              placeholder="Summary of responsibilities"
              value={createRoleModal.description}
              onChange={(e) => setCreateRoleModal((prev) => ({ ...prev, description: e.target.value }))}
              className="w-full text-[13px] p-2.5 rounded-[8px] border border-[#CBD5E1] bg-white text-[#0F172A] focus:outline-none focus:border-[#2358D5] focus:ring-2 focus:ring-[#2358D5]/20 resize-none"
            />
          </FormField>
        </form>
      </Modal>
    </div>
  );
}
