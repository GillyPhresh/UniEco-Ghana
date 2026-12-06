'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { AdminRouteGuard, AdminLayout } from '@/components/admin/admin-layout';
import { useAuth } from '@/lib/auth/auth-context';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { getAdminUsers, suspendUser, reactivateUser, assignUserRole } from '@/lib/data/admin-client';
import type { AdminUserDirectoryItem } from '@/lib/types/admin';
import { ROLE_LABELS } from '@/lib/auth/permissions';
import { ROLE_IDS, type UserRole } from '@/lib/types';
import { Search, Ban, CheckCircle, ChevronLeft, ChevronRight, UserPlus } from 'lucide-react';
import { RegistrationDetails } from '@/components/admin/registration-details';
import { getRegistrationDetails, signupTypeLabel, type RegistrationDetails as Detail } from '@/lib/data/admin-registration-details';
import { toast } from 'sonner';
import { DecisionReasonPicker, decisionReasonOptions } from '@/components/admin/decision-reason-picker';

function formatAccountStatus(status: string) {
  return status.replaceAll('_', ' ');
}

function accountStatusClass(status: string) {
  if (status === 'active') return 'bg-success/10 text-success';
  if (status === 'suspended' || status === 'inactive') return 'bg-destructive/10 text-destructive';
  return 'bg-warning/10 text-warning';
}

export default function AdminUsersPage() {
  return (
    <AdminRouteGuard><AdminLayout><UsersContent /></AdminLayout></AdminRouteGuard>
  );
}

function UsersContent() {
  const { user } = useAuth();
  const isSuperAdmin = user?.role === 'super_admin';
  const [loading, setLoading] = useState(true);
  const [users, setUsers] = useState<AdminUserDirectoryItem[]>([]);
  const [details, setDetails] = useState<Map<string, Detail> | null>(null);
  const [total, setTotal] = useState(0);
  const [contactDetailsAvailable, setContactDetailsAvailable] = useState(true);
  const [page, setPage] = useState(0);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedUser, setSelectedUser] = useState<AdminUserDirectoryItem | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<{ kind: 'suspend' | 'reactivate' | 'role'; roleId?: number; roleLabel?: string } | null>(null);
  const pageSize = 20;

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await getAdminUsers({ search: search || undefined, role: roleFilter !== 'all' ? Number(roleFilter) : undefined, status: statusFilter, limit: pageSize, offset: page * pageSize });
      setDetails(isSuperAdmin ? await getRegistrationDetails(result.users.map(row => row.id)) : null);
      setUsers(result.users);
      setTotal(result.total);
      setContactDetailsAvailable(result.contactDetailsAvailable);
    } catch (loadError) {
      setUsers([]); setTotal(0);
      setContactDetailsAvailable(false);
      setError(loadError instanceof Error ? loadError.message : 'Unable to load user directory. Please try again.');
    } finally { setLoading(false); }
  }, [page, roleFilter, search, statusFilter, isSuperAdmin]);

  useEffect(() => { void loadUsers(); }, [loadUsers]);

  function handleSearch() {
    setPage(0);
    setSearch(searchInput.trim());
  }

  const requestUserAction = (action: NonNullable<typeof pendingAction>) => {
    if (!selectedUser) return;
    if (reason.trim().length < 10 || reason.trim().length > 500) { toast.error('Provide a reason between 10 and 500 characters'); return; }
    setPendingAction(action);
  };

  const confirmUserAction = async () => {
    if (!selectedUser || !pendingAction) return;
    setActionLoading(true);
    try {
      const result = pendingAction.kind === 'suspend'
        ? await suspendUser(selectedUser.id, reason.trim())
        : pendingAction.kind === 'reactivate'
          ? await reactivateUser(selectedUser.id, reason.trim())
          : await assignUserRole(selectedUser.id, pendingAction.roleId!, reason.trim());
      if (result.error) {
        toast.error(result.error);
      } else {
        toast.success(pendingAction.kind === 'role' ? `Role updated to ${pendingAction.roleLabel}` : `User ${pendingAction.kind === 'suspend' ? 'suspended' : 'reactivated'}`);
        setSelectedUser(null);
        setReason('');
        void loadUsers();
      }
    } catch {
      toast.error('Unable to complete this user action. Please retry.');
    } finally {
      setPendingAction(null);
      setActionLoading(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 space-y-4 max-w-7xl">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-foreground">User Management</h1>
          <p className="mt-1 text-sm text-muted-foreground">{total} total users</p>
        </div>
        {isSuperAdmin && <Button asChild variant="outline"><Link href="/admin/universities"><UserPlus className="mr-2 h-4 w-4" /> Invite institution administrator</Link></Button>}
      </div>

      {isSuperAdmin && !contactDetailsAvailable && <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950" role="status">
        Phone contacts are not available yet. Apply the user-contact database migration to enable this super-admin-only view.
      </div>}

      {/* Filters */}
      <div className="flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-48">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-9" placeholder="Search by name or email..." value={searchInput} inputMode="search" enterKeyHint="search" aria-label="Search users by name or email" onChange={e => setSearchInput(e.target.value)} onKeyDown={e => e.key === 'Enter' && handleSearch()} />
        </div>
        <Button variant="outline" className="min-h-11" onClick={handleSearch}>Search</Button>
        <Select value={roleFilter} onValueChange={v => { setRoleFilter(v); setPage(0); }}>
          <SelectTrigger aria-label="Filter by access role" className="min-h-11 w-40"><SelectValue placeholder="All roles" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All roles</SelectItem>
            {Object.entries(ROLE_LABELS).map(([key, label]) => (
              <SelectItem key={key} value={String(ROLE_IDS[key as keyof typeof ROLE_IDS])}>{label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={statusFilter} onValueChange={v => { setStatusFilter(v); setPage(0); }}>
          <SelectTrigger aria-label="Filter by account status" className="min-h-11 w-36"><SelectValue placeholder="All status" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All status</SelectItem>
            <SelectItem value="active">Active</SelectItem>
            <SelectItem value="suspended">Suspended</SelectItem>
            <SelectItem value="pending">Pending</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Table */}
      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="space-y-2 p-4">{[1, 2, 3, 4, 5].map(i => <Skeleton key={i} className="h-12 rounded-lg" />)}</div>
          ) : error ? (
            <div className="space-y-3 py-12 text-center text-sm text-muted-foreground"><p role="alert">{error}</p><Button variant="outline" size="sm" onClick={() => void loadUsers()}>Retry</Button></div>
          ) : users.length === 0 ? (
            <div className="py-12 text-center text-sm text-muted-foreground">No users found</div>
          ) : (
            <>
            <div className="space-y-3 p-3 lg:hidden" aria-label="Mobile user directory">
              {users.map(u => {
                const roleName = (u.role as { name?: string })?.name || 'Unassigned';
                return (
                  <article key={u.id} className="rounded-xl border border-border bg-background p-4 shadow-sm">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h2 className="break-words font-semibold text-foreground">{u.full_name || 'Name unavailable'}</h2>
                        <a className="mt-1 block break-all text-sm text-muted-foreground underline-offset-2 hover:underline" href={`mailto:${u.email}`}>{u.email}</a>
                        {isSuperAdmin && u.phone && <a className="mt-1 inline-flex min-h-11 items-center text-sm font-medium text-primary underline-offset-2 hover:underline" href={`tel:${encodeURIComponent(u.phone)}`}>Call {u.phone}</a>}
                      </div>
                      <Badge variant="outline" className="shrink-0 capitalize">{roleName.replaceAll('_', ' ')}</Badge>
                    </div>
                    {isSuperAdmin && <p className="mt-2 text-sm"><span className="text-muted-foreground">Registered as: </span>{details ? signupTypeLabel(details.get(u.id)?.signup_type ?? null) : 'Details unavailable'}</p>}
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <Badge className={accountStatusClass(u.status)}>
                        {formatAccountStatus(u.status)}
                      </Badge>
                      {u.university?.name && <span className="text-xs text-muted-foreground">{u.university.name}</span>}
                    </div>
                    <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-border pt-3 text-sm">
                      <div className="min-w-0"><dt className="text-xs text-muted-foreground">University</dt><dd className="mt-0.5 break-words font-medium">{u.university?.name || 'Unassigned'}</dd></div>
                      <div><dt className="text-xs text-muted-foreground">Joined</dt><dd className="mt-0.5 font-medium">{new Date(u.created_at).toLocaleDateString('en-GH')}</dd></div>
                    </dl>
                    <Button className="mt-4 min-h-11 w-full" variant="outline" onClick={() => { setSelectedUser(u); setReason(''); }}>
                      Manage user
                    </Button>
                  </article>
                );
              })}
            </div>
            <div className="hidden w-full overflow-x-auto lg:block">
            <Table className="min-w-[58rem]">
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  {isSuperAdmin && <TableHead>Phone</TableHead>}
                  {isSuperAdmin && <TableHead>Registered as</TableHead>}
                  <TableHead>Access role</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>University</TableHead>
                  <TableHead>Joined</TableHead>
                  <TableHead></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.map(u => (
                  <TableRow key={u.id}>
                    <TableCell className="font-medium">{u.full_name || '—'}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{u.email}</TableCell>
                    {isSuperAdmin && <TableCell className="text-sm text-muted-foreground">{u.phone ? <a className="underline-offset-2 hover:underline" href={`tel:${encodeURIComponent(u.phone)}`}>{u.phone}</a> : '—'}</TableCell>}
                    {isSuperAdmin && <TableCell>{details ? signupTypeLabel(details.get(u.id)?.signup_type ?? null) : 'Details unavailable'}</TableCell>}
                    <TableCell><Badge variant="outline">{(u.role as { name?: string })?.name || 'Unassigned'}</Badge></TableCell>
                    <TableCell>
                      <Badge className={accountStatusClass(u.status)}>
                        {formatAccountStatus(u.status)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">{u.university?.name || '—'}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{new Date(u.created_at).toLocaleDateString('en-GH')}</TableCell>
                    <TableCell><Button variant="ghost" size="sm" onClick={() => { setSelectedUser(u); setReason(''); }}>Manage</Button></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Pagination */}
      {total > pageSize && (
        <div className="flex items-center justify-between">
          <p className="text-xs text-muted-foreground">Page {page + 1} of {Math.ceil(total / pageSize)}</p>
          <div className="flex gap-1">
            <Button variant="outline" size="sm" aria-label="Previous page" disabled={page === 0} onClick={() => setPage(p => p - 1)}><ChevronLeft className="h-4 w-4" /></Button>
            <Button variant="outline" size="sm" aria-label="Next page" disabled={(page + 1) * pageSize >= total} onClick={() => setPage(p => p + 1)}><ChevronRight className="h-4 w-4" /></Button>
          </div>
        </div>
      )}

      {/* User detail dialog */}
      <Dialog open={!!selectedUser} onOpenChange={open => { if (!open) setSelectedUser(null); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>Registration &amp; account details</DialogTitle></DialogHeader>
          {selectedUser && (
            <div className="space-y-4 py-2">
              <div>
                <p className="text-sm font-semibold text-foreground">{selectedUser.full_name || 'No name'}</p>
                <p className="text-xs text-muted-foreground">{selectedUser.email}</p>
                {isSuperAdmin && <p className="mt-1 text-sm">{selectedUser.phone ? <a className="inline-flex min-h-11 items-center font-medium text-primary underline-offset-2 hover:underline" href={`tel:${encodeURIComponent(selectedUser.phone)}`}>Call {selectedUser.phone}</a> : <span className="text-muted-foreground">No phone number on file</span>}</p>}
                <div className="mt-2 flex gap-2">
                  <Badge variant="outline">{(selectedUser.role as { name?: string })?.name || 'Unassigned'}</Badge>
                  <Badge className={accountStatusClass(selectedUser.status)}>{formatAccountStatus(selectedUser.status)}</Badge>
                </div>
              </div>

              <div className="space-y-1.5">
                {isSuperAdmin && (details?.get(selectedUser.id) ? <RegistrationDetails value={details.get(selectedUser.id)!} /> : <p className="text-sm text-muted-foreground">Additional registration details are currently unavailable.</p>)}
                <DecisionReasonPicker id="user-action-reason-preset" value={reason} onChange={setReason} options={decisionReasonOptions.userAction} disabled={actionLoading} />
                <label htmlFor="user-action-reason" className="text-xs font-semibold text-muted-foreground">Reason for this privileged action</label>
                <Input id="user-action-reason" value={reason} onChange={event => setReason(event.target.value)} placeholder="At least 10 characters" maxLength={500} />
              </div>

              {/* Role assignment */}
              <div>
                <p className="text-xs font-semibold text-muted-foreground mb-2">Assign Role</p>
                <div className="flex flex-wrap gap-1.5">
                  {Object.entries(ROLE_LABELS).filter(([key]) => !['university_admin', 'super_admin'].includes(key)).map(([key, label]) => (
                    <Button
                      key={key}
                      size="sm"
                      variant={selectedUser.role_id === ROLE_IDS[key as keyof typeof ROLE_IDS] ? 'default' : 'outline'}
                      className="min-h-11 text-sm"
                      disabled={actionLoading}
                      onClick={() => requestUserAction({ kind: 'role', roleId: ROLE_IDS[key as keyof typeof ROLE_IDS], roleLabel: label })}
                    >
                      {label}
                    </Button>
                  ))}
                </div>
              </div>

              {/* Actions */}
              <div className="flex gap-2 pt-2">
                {selectedUser.status === 'active' ? (
                  <Button variant="destructive" size="sm" className="flex-1" disabled={actionLoading} onClick={() => requestUserAction({ kind: 'suspend' })}>
                    <Ban className="mr-2 h-4 w-4" /> Suspend
                  </Button>
                ) : selectedUser.status === 'suspended' || selectedUser.status === 'inactive' ? (
                  <Button size="sm" className="flex-1" disabled={actionLoading} onClick={() => requestUserAction({ kind: 'reactivate' })}>
                    <CheckCircle className="mr-2 h-4 w-4" /> Reactivate
                  </Button>
                ) : (
                  <p className="flex-1 rounded-md border border-border bg-muted/30 px-3 py-2 text-center text-xs text-muted-foreground">
                    This account is not suspended. Verification is managed separately.
                  </p>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
      <AlertDialog open={pendingAction !== null} onOpenChange={open => { if (!open && !actionLoading) setPendingAction(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirm user {pendingAction?.kind === 'role' ? 'role change' : pendingAction?.kind === 'suspend' ? 'suspension' : 'reactivation'}</AlertDialogTitle>
            <AlertDialogDescription>
              {pendingAction?.kind === 'role'
                ? `Change ${selectedUser?.full_name || selectedUser?.email || 'this user'} to the ${pendingAction.roleLabel} role? The change will be recorded with your required reason.`
                : `${pendingAction?.kind === 'suspend' ? 'Suspend' : 'Reactivate'} ${selectedUser?.full_name || selectedUser?.email || 'this user'}? The account status will change and the decision will be audited.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <p className="whitespace-pre-wrap text-sm text-muted-foreground">Reason: {reason.trim()}</p>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={actionLoading}>Cancel</AlertDialogCancel>
            <AlertDialogAction disabled={actionLoading} onClick={event => { event.preventDefault(); void confirmUserAction(); }}>
              {actionLoading ? 'Saving…' : pendingAction?.kind === 'role' ? `Confirm ${pendingAction.roleLabel} role` : pendingAction?.kind === 'suspend' ? 'Confirm suspension' : 'Confirm reactivation'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

    </div>
  );
}
