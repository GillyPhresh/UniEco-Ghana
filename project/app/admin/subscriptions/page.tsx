'use client';

import { useState, useEffect, useCallback } from 'react';
import { AdminRouteGuard, AdminLayout } from '@/components/admin/admin-layout';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { getAdminSubscriptions, extendSubscription } from '@/lib/data/admin-client';
import { downloadAdminCsv } from '@/lib/data/admin-export-client';
import type { AdminSubscription } from '@/lib/types/admin';
import { CreditCard, Download, Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { toast } from 'sonner';

export default function AdminSubscriptionsPage() {
  return (
    <AdminRouteGuard><AdminLayout><Content /></AdminLayout></AdminRouteGuard>
  );
}

function Content() {
  const [loading, setLoading] = useState(true);
  const [subs, setSubs] = useState<AdminSubscription[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [filter, setFilter] = useState('all');
  const [extending, setExtending] = useState<AdminSubscription | null>(null);
  const [days, setDays] = useState(30);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const pageSize = 20;

  const loadSubs = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const result = await getAdminSubscriptions({ status: filter, limit: pageSize, offset: page * pageSize });
      setSubs(result.subscriptions);
      setTotal(result.total);
    } catch {
      setSubs([]);
      setTotal(0);
      setLoadError('Unable to load subscriptions. Please retry.');
    } finally {
      setLoading(false);
    }
  }, [filter, page]);

  useEffect(() => { void loadSubs(); }, [loadSubs]);

  const handleExtend = async () => {
    if (!extending) return;
    setSaving(true);
    const { error } = await extendSubscription(extending.id, days, note);
    if (error) { toast.error(error); } else { toast.success('Subscription extended'); setExtending(null); setNote(''); void loadSubs(); }
    setSaving(false);
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      await downloadAdminCsv('subscriptions', filter);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to create subscription export.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 space-y-4 max-w-7xl">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-foreground flex items-center gap-2">
            <CreditCard className="h-6 w-6 text-primary" /> Subscriptions
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{total} subscriptions · GH₵10 per 30 days. The Marketplace check requires an approved seller and confirmed paid coverage. Promoted alerts go only to members who follow seller offers.</p>
        </div>
        <Button variant="outline" size="sm" onClick={handleExport} disabled={exporting || loading || !!loadError}>
          <Download className="mr-2 h-4 w-4" /> {exporting ? 'Preparing…' : 'Export'}
        </Button>
      </div>

      <Tabs value={filter} onValueChange={v => { setFilter(v); setPage(0); }}>
        <TabsList>
          <TabsTrigger value="all">All</TabsTrigger>
          <TabsTrigger value="active">Active</TabsTrigger>
          <TabsTrigger value="expired">Expired</TabsTrigger>
          <TabsTrigger value="cancelled">Cancelled</TabsTrigger>
        </TabsList>
      </Tabs>

      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="space-y-2 p-4">{[1, 2, 3].map(i => <Skeleton key={i} className="h-12 rounded-lg" />)}</div>
          ) : loadError ? (
            <div className="py-8 text-center space-y-3">
              <p role="alert" className="text-sm text-destructive">{loadError}</p>
              <Button variant="outline" size="sm" onClick={() => void loadSubs()}>Retry</Button>
            </div>
          ) : subs.length === 0 ? (
            <div className="py-12 text-center text-sm text-muted-foreground">No subscriptions found</div>
          ) : (
            <>
            <div className="space-y-3 p-3 lg:hidden" aria-label="Mobile subscriptions list">
              {subs.map(s => <article key={s.id} className="rounded-xl border border-border bg-background p-4 shadow-sm">
                <div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="break-words font-semibold">{s.vendor?.business_name || 'Vendor unavailable'}</p><p className="mt-1 text-sm capitalize text-muted-foreground">{s.plan} plan</p></div><Badge className={s.status === 'active' ? 'shrink-0 bg-success/10 text-success' : s.status === 'expired' ? 'shrink-0 bg-warning/10 text-warning' : 'shrink-0 bg-destructive/10 text-destructive'}>{s.status}</Badge></div>
                <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-border pt-3 text-sm"><div><dt className="text-xs text-muted-foreground">Started</dt><dd className="mt-0.5">{new Date(s.started_at).toLocaleDateString('en-GH')}</dd></div><div><dt className="text-xs text-muted-foreground">Ends</dt><dd className="mt-0.5">{s.ends_at ? new Date(s.ends_at).toLocaleDateString('en-GH') : '—'}</dd></div><div><dt className="text-xs text-muted-foreground">Amount</dt><dd className="mt-0.5 font-semibold">{s.amount ? `GH₵${s.amount}` : '—'}</dd></div><div className="flex items-end justify-end"><Button variant="outline" size="sm" className="min-h-10" onClick={() => setExtending(s)}>Extend</Button></div></dl>
              </article>)}
            </div>
            <div className="hidden lg:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Vendor</TableHead>
                  <TableHead>Plan</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Started</TableHead>
                  <TableHead>Ends</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {subs.map(s => (
                  <TableRow key={s.id}>
                    <TableCell className="font-medium">{s.vendor?.business_name || '—'}</TableCell>
                    <TableCell><Badge variant="outline" className="capitalize">{s.plan}</Badge></TableCell>
                    <TableCell>
                      <Badge className={s.status === 'active' ? 'bg-success/10 text-success' : s.status === 'expired' ? 'bg-warning/10 text-warning' : 'bg-destructive/10 text-destructive'}>
                        {s.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">{new Date(s.started_at).toLocaleDateString('en-GH')}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{s.ends_at ? new Date(s.ends_at).toLocaleDateString('en-GH') : '—'}</TableCell>
                    <TableCell className="text-sm">{s.amount ? `GH₵${s.amount}` : '—'}</TableCell>
                    <TableCell><Button variant="ghost" size="sm" onClick={() => setExtending(s)}>Extend</Button></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            </div>
            </>
          )}
        </CardContent>
      </Card>

      {total > pageSize && (
        <div className="flex items-center justify-between">
          <p className="text-xs text-muted-foreground">Page {page + 1} of {Math.ceil(total / pageSize)}</p>
          <div className="flex gap-1">
            <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage(p => p - 1)}><ChevronLeft className="h-4 w-4" /></Button>
            <Button variant="outline" size="sm" disabled={(page + 1) * pageSize >= total} onClick={() => setPage(p => p + 1)}><ChevronRight className="h-4 w-4" /></Button>
          </div>
        </div>
      )}

      <Dialog open={!!extending} onOpenChange={open => { if (!open) setExtending(null); }}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader><DialogTitle>Extend Subscription</DialogTitle></DialogHeader>
          <div className="space-y-3 py-2">
            <p className="text-sm text-muted-foreground">Vendor: {extending?.vendor?.business_name}</p>
            <div className="space-y-1.5"><Label>Days to extend</Label><Input type="number" value={days} onChange={e => setDays(Number(e.target.value))} min={1} /></div>
            <div className="space-y-1.5"><Label>Note</Label><Input value={note} onChange={e => setNote(e.target.value)} placeholder="Reason for extension..." /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setExtending(null)}>Cancel</Button>
            <Button disabled={saving} onClick={handleExtend}><Calendar className="mr-2 h-4 w-4" /> {saving ? 'Extending...' : `Extend by ${days} days`}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
