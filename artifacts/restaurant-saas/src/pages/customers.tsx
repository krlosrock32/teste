import { useState } from "react";
import { useListCustomers, useCreateCustomer, useGetCustomer, getListCustomersQueryKey, getGetCustomerQueryKey } from "@workspace/api-client-react";
import type { Customer } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Skeleton } from "@/components/ui/skeleton";
import { Users, Plus, Search, Phone, Mail, ShoppingBag, ChevronLeft, ChevronRight } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";

const custSchema = z.object({
  name: z.string().min(1, "Name is required"),
  email: z.string().email().optional().or(z.literal("")),
  phone: z.string().optional(),
});

export default function Customers() {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dialog, setDialog] = useState(false);

  const params = { page, ...(search && { search }) };
  const { data, isLoading } = useListCustomers(params, { query: { queryKey: getListCustomersQueryKey(params) } });
  const { data: selectedCustomer } = useGetCustomer(selectedId!, {
    query: { enabled: !!selectedId, queryKey: getGetCustomerQueryKey(selectedId!) },
  });
  const createCust = useCreateCustomer();

  const form = useForm<z.infer<typeof custSchema>>({
    resolver: zodResolver(custSchema),
    defaultValues: { name: "", email: "", phone: "" },
  });

  const onSubmit = (vals: z.infer<typeof custSchema>) => {
    createCust.mutate({ data: { name: vals.name, email: vals.email || null, phone: vals.phone || null } }, {
      onSuccess: () => {
        toast({ title: "Customer added" });
        qc.invalidateQueries({ queryKey: getListCustomersQueryKey() });
        setDialog(false);
        form.reset();
      },
      onError: () => toast({ title: "Failed", variant: "destructive" }),
    });
  };

  const total = data?.total ?? 0;
  const totalPages = Math.ceil(total / 20);

  return (
    <div className="flex-1 overflow-y-auto p-6 md:p-8 max-w-7xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Customers</h1>
          <p className="text-sm text-muted-foreground">{total} total customer{total !== 1 ? "s" : ""}</p>
        </div>
        <Button data-testid="button-add-customer" onClick={() => setDialog(true)}>
          <Plus className="w-4 h-4 mr-2" />Add Customer
        </Button>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <Input
          data-testid="input-search-customers"
          placeholder="Search customers..."
          className="pl-9"
          value={search}
          onChange={e => { setSearch(e.target.value); setPage(1); }}
        />
      </div>

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="space-y-px">{[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-16 rounded-none" />)}</div>
          ) : !data?.items?.length ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <Users className="w-10 h-10 text-muted-foreground/30 mb-3" />
              <p className="font-medium">{search ? "No customers found" : "No customers yet"}</p>
              <p className="text-sm text-muted-foreground mt-1">{search ? "Try a different search" : "Add your first customer to get started"}</p>
            </div>
          ) : (
            <table className="w-full">
              <thead>
                <tr className="border-b bg-muted/30">
                  <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground">Name</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground">Contact</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground">Orders</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground">Total Spent</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground">Last Order</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map(c => (
                  <tr key={c.id} data-testid={`row-customer-${c.id}`}
                    className="border-b last:border-0 hover:bg-muted/30 cursor-pointer transition-colors"
                    onClick={() => setSelectedId(c.id)}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-primary text-sm font-semibold">
                          {c.name.charAt(0).toUpperCase()}
                        </div>
                        <span className="text-sm font-medium">{c.name}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="space-y-0.5">
                        {c.email && <div className="flex items-center gap-1 text-xs text-muted-foreground"><Mail className="w-3 h-3" />{c.email}</div>}
                        {c.phone && <div className="flex items-center gap-1 text-xs text-muted-foreground"><Phone className="w-3 h-3" />{c.phone}</div>}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-sm"><span className="flex items-center gap-1"><ShoppingBag className="w-3 h-3 text-muted-foreground" />{c.totalOrders}</span></td>
                    <td className="px-4 py-3 text-sm font-medium text-primary">R${c.totalSpent.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</td>
                    <td className="px-4 py-3 text-sm text-muted-foreground">{c.lastOrderAt ? new Date(c.lastOrderAt).toLocaleDateString() : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <span className="text-sm text-muted-foreground">Page {page} of {totalPages}</span>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(p => p - 1)}><ChevronLeft className="w-4 h-4" /></Button>
            <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}><ChevronRight className="w-4 h-4" /></Button>
          </div>
        </div>
      )}

      <Sheet open={!!selectedId} onOpenChange={open => !open && setSelectedId(null)}>
        <SheetContent className="w-[400px] overflow-y-auto">
          {selectedCustomer && (
            <>
              <SheetHeader>
                <SheetTitle>{selectedCustomer.name}</SheetTitle>
              </SheetHeader>
              <div className="mt-6 space-y-5">
                <div className="flex items-center gap-4">
                  <div className="w-14 h-14 rounded-full bg-primary/10 flex items-center justify-center text-primary text-xl font-bold">
                    {selectedCustomer.name.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <p className="font-semibold">{selectedCustomer.name}</p>
                    {selectedCustomer.email && <p className="text-sm text-muted-foreground">{selectedCustomer.email}</p>}
                    {selectedCustomer.phone && <p className="text-sm text-muted-foreground">{selectedCustomer.phone}</p>}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3 rounded-lg bg-muted/50">
                    <p className="text-xs text-muted-foreground mb-1">Total Orders</p>
                    <p className="text-xl font-bold">{selectedCustomer.totalOrders}</p>
                  </div>
                  <div className="p-3 rounded-lg bg-muted/50">
                    <p className="text-xs text-muted-foreground mb-1">Total Spent</p>
                    <p className="text-lg font-bold text-primary">R${selectedCustomer.totalSpent.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</p>
                  </div>
                </div>
                <div>
                  <p className="text-sm font-medium mb-2">Recent Orders</p>
                  {selectedCustomer.recentOrders?.length ? (
                    <div className="space-y-2">
                      {selectedCustomer.recentOrders.map(o => (
                        <div key={o.id} className="flex items-center justify-between p-2 rounded-lg bg-muted/30 text-sm">
                          <span className="font-mono text-muted-foreground">#{o.number}</span>
                          <span className="capitalize text-muted-foreground">{o.status}</span>
                          <span className="font-medium">R${o.total.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">No orders yet</p>
                  )}
                </div>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>

      <Dialog open={dialog} onOpenChange={setDialog}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Add Customer</DialogTitle></DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 mt-2">
              <FormField control={form.control} name="name" render={({ field }) => (
                <FormItem><FormLabel>Name</FormLabel><FormControl><Input placeholder="Jane Smith" {...field} /></FormControl><FormMessage /></FormItem>
              )} />
              <FormField control={form.control} name="email" render={({ field }) => (
                <FormItem><FormLabel>Email (optional)</FormLabel><FormControl><Input placeholder="jane@example.com" {...field} /></FormControl><FormMessage /></FormItem>
              )} />
              <FormField control={form.control} name="phone" render={({ field }) => (
                <FormItem><FormLabel>Phone (optional)</FormLabel><FormControl><Input placeholder="+55 11 99999-9999" {...field} /></FormControl><FormMessage /></FormItem>
              )} />
              <div className="flex gap-2 justify-end">
                <Button type="button" variant="outline" onClick={() => setDialog(false)}>Cancel</Button>
                <Button type="submit" disabled={createCust.isPending}>Add Customer</Button>
              </div>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
