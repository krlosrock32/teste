import { useState } from "react";
import { useListReservations, useCreateReservation, useUpdateReservation, useCancelReservation, useGetTodayReservationSummary, getListReservationsQueryKey, getGetTodayReservationSummaryQueryKey } from "@workspace/api-client-react";
import type { Reservation } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Calendar, Users, Clock, Plus } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { format } from "date-fns";

const STATUS_STYLES: Record<string, string> = {
  pending: "bg-yellow-500/15 text-yellow-600 dark:text-yellow-400",
  confirmed: "bg-blue-500/15 text-blue-600 dark:text-blue-400",
  seated: "bg-green-500/15 text-green-500",
  completed: "bg-muted text-muted-foreground",
  cancelled: "bg-red-500/15 text-red-500",
  no_show: "bg-orange-500/15 text-orange-500",
};

const STATUS_FLOW: Record<string, string> = {
  pending: "confirmed",
  confirmed: "seated",
  seated: "completed",
};

const resSchema = z.object({
  customerName: z.string().min(1, "Name is required"),
  customerEmail: z.string().email().optional().or(z.literal("")),
  customerPhone: z.string().optional(),
  date: z.string().min(1, "Date is required"),
  time: z.string().min(1, "Time is required"),
  partySize: z.coerce.number().min(1),
  tableNumber: z.string().optional(),
  notes: z.string().optional(),
});

export default function Reservations() {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [dateFilter, setDateFilter] = useState(format(new Date(), "yyyy-MM-dd"));
  const [dialog, setDialog] = useState(false);

  const params = { date: dateFilter };
  const { data: reservations, isLoading } = useListReservations(params, { query: { queryKey: getListReservationsQueryKey(params) } });
  const { data: summary } = useGetTodayReservationSummary({ query: { queryKey: getGetTodayReservationSummaryQueryKey() } });

  const createRes = useCreateReservation();
  const updateRes = useUpdateReservation();
  const cancelRes = useCancelReservation();

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: getListReservationsQueryKey() });
    qc.invalidateQueries({ queryKey: getGetTodayReservationSummaryQueryKey() });
  };

  const form = useForm<z.infer<typeof resSchema>>({
    resolver: zodResolver(resSchema),
    defaultValues: { customerName: "", date: format(new Date(), "yyyy-MM-dd"), time: "19:00", partySize: 2 },
  });

  const onSubmit = (vals: z.infer<typeof resSchema>) => {
    createRes.mutate({ data: { ...vals, customerEmail: vals.customerEmail || null, customerPhone: vals.customerPhone || null, tableNumber: vals.tableNumber || null, notes: vals.notes || null } }, {
      onSuccess: () => { toast({ title: "Reservation created" }); invalidate(); setDialog(false); form.reset(); },
      onError: () => toast({ title: "Failed", variant: "destructive" }),
    });
  };

  const handleStatusUpdate = (id: string, status: string) => {
    updateRes.mutate({ id, data: { status: status as Reservation["status"] } }, {
      onSuccess: () => { toast({ title: "Reservation updated" }); invalidate(); },
      onError: () => toast({ title: "Failed", variant: "destructive" }),
    });
  };

  const today = format(new Date(), "yyyy-MM-dd");

  return (
    <div className="flex-1 overflow-y-auto p-6 md:p-8 max-w-7xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Reservations</h1>
          <p className="text-sm text-muted-foreground">Manage your dining reservations</p>
        </div>
        <Button data-testid="button-new-reservation" onClick={() => setDialog(true)}>
          <Plus className="w-4 h-4 mr-2" />New Reservation
        </Button>
      </div>

      {dateFilter === today && summary && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {[
            { label: "Total Today", value: summary.total, icon: Calendar },
            { label: "Confirmed", value: summary.confirmed, icon: Calendar },
            { label: "Pending", value: summary.pending, icon: Clock },
            { label: "Seated", value: summary.seated, icon: Users },
          ].map(({ label, value, icon: Icon }) => (
            <Card key={label}>
              <CardContent className="p-4">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-md bg-primary/10 flex items-center justify-center">
                    <Icon className="w-4 h-4 text-primary" />
                  </div>
                  <div>
                    <p className="text-2xl font-bold">{value}</p>
                    <p className="text-xs text-muted-foreground">{label}</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <div className="flex items-center gap-3">
        <Input type="date" value={dateFilter} onChange={e => setDateFilter(e.target.value)} className="w-44" data-testid="input-date-filter" />
        {dateFilter !== today && (
          <Button variant="outline" size="sm" onClick={() => setDateFilter(today)}>Today</Button>
        )}
        <span className="text-sm text-muted-foreground">{reservations?.length ?? 0} reservation{reservations?.length !== 1 ? "s" : ""}</span>
      </div>

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="space-y-px">{[1, 2, 3].map(i => <Skeleton key={i} className="h-16 rounded-none" />)}</div>
          ) : !reservations?.length ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <Calendar className="w-10 h-10 text-muted-foreground/30 mb-3" />
              <p className="font-medium">No reservations for this date</p>
              <p className="text-sm text-muted-foreground mt-1">Create a reservation to get started</p>
            </div>
          ) : (
            <table className="w-full">
              <thead>
                <tr className="border-b bg-muted/30">
                  <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground">Guest</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground">Time</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground">Party</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground">Table</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground">Status</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground">Actions</th>
                </tr>
              </thead>
              <tbody>
                {reservations.map(r => (
                  <tr key={r.id} data-testid={`row-reservation-${r.id}`} className="border-b last:border-0 hover:bg-muted/20 transition-colors">
                    <td className="px-4 py-3">
                      <p className="text-sm font-medium">{r.customerName}</p>
                      {r.customerPhone && <p className="text-xs text-muted-foreground">{r.customerPhone}</p>}
                    </td>
                    <td className="px-4 py-3 text-sm">{r.time}</td>
                    <td className="px-4 py-3 text-sm"><span className="flex items-center gap-1"><Users className="w-3 h-3 text-muted-foreground" />{r.partySize}</span></td>
                    <td className="px-4 py-3 text-sm text-muted-foreground">{r.tableNumber ?? "—"}</td>
                    <td className="px-4 py-3">
                      <span className={`text-xs font-medium px-2 py-0.5 rounded-full capitalize ${STATUS_STYLES[r.status] ?? ""}`}>{r.status.replace("_", " ")}</span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex gap-1">
                        {STATUS_FLOW[r.status] && (
                          <Button size="sm" variant="outline" className="text-xs h-7" onClick={() => handleStatusUpdate(r.id, STATUS_FLOW[r.status])}>
                            {STATUS_FLOW[r.status]}
                          </Button>
                        )}
                        {r.status !== "cancelled" && r.status !== "completed" && (
                          <Button size="sm" variant="ghost" className="text-xs h-7 text-destructive" onClick={() => cancelRes.mutate({ id: r.id }, { onSuccess: invalidate })}>
                            Cancel
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      <Dialog open={dialog} onOpenChange={setDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>New Reservation</DialogTitle></DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 mt-2">
              <FormField control={form.control} name="customerName" render={({ field }) => (
                <FormItem><FormLabel>Guest Name</FormLabel><FormControl><Input placeholder="John Smith" {...field} /></FormControl><FormMessage /></FormItem>
              )} />
              <div className="grid grid-cols-2 gap-4">
                <FormField control={form.control} name="date" render={({ field }) => (
                  <FormItem><FormLabel>Date</FormLabel><FormControl><Input type="date" {...field} /></FormControl><FormMessage /></FormItem>
                )} />
                <FormField control={form.control} name="time" render={({ field }) => (
                  <FormItem><FormLabel>Time</FormLabel><FormControl><Input type="time" {...field} /></FormControl><FormMessage /></FormItem>
                )} />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <FormField control={form.control} name="partySize" render={({ field }) => (
                  <FormItem><FormLabel>Party Size</FormLabel><FormControl><Input type="number" min={1} {...field} /></FormControl><FormMessage /></FormItem>
                )} />
                <FormField control={form.control} name="tableNumber" render={({ field }) => (
                  <FormItem><FormLabel>Table # (optional)</FormLabel><FormControl><Input placeholder="e.g. 5" {...field} /></FormControl><FormMessage /></FormItem>
                )} />
              </div>
              <FormField control={form.control} name="customerPhone" render={({ field }) => (
                <FormItem><FormLabel>Phone (optional)</FormLabel><FormControl><Input placeholder="+55 11 99999-9999" {...field} /></FormControl><FormMessage /></FormItem>
              )} />
              <div className="flex gap-2 justify-end pt-2">
                <Button type="button" variant="outline" onClick={() => setDialog(false)}>Cancel</Button>
                <Button type="submit" disabled={createRes.isPending}>Create Reservation</Button>
              </div>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
