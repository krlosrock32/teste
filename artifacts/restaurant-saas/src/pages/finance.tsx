import { useState } from "react";
import { useListTransactions, useCreateTransaction, useGetFinanceSummary, useGetCashflow, getListTransactionsQueryKey, getGetFinanceSummaryQueryKey, getGetCashflowQueryKey } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { TrendingUp, TrendingDown, DollarSign, Plus, ArrowUpRight, ArrowDownRight } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from "recharts";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";

const txSchema = z.object({
  type: z.enum(["income", "expense"]),
  category: z.string().min(1),
  description: z.string().min(1),
  amount: z.coerce.number().positive(),
  date: z.string().min(1),
});

export default function Finance() {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [typeFilter, setTypeFilter] = useState("all");
  const [dialog, setDialog] = useState(false);
  const [period, setPeriod] = useState<"7d" | "30d" | "90d">("30d");

  const txParams = { ...(typeFilter !== "all" && { type: typeFilter }) };
  const { data: transactions, isLoading: txLoading } = useListTransactions(txParams, { query: { queryKey: getListTransactionsQueryKey(txParams) } });
  const { data: summary } = useGetFinanceSummary({ period }, { query: { queryKey: getGetFinanceSummaryQueryKey({ period }) } });
  const { data: cashflow } = useGetCashflow({ period }, { query: { queryKey: getGetCashflowQueryKey({ period }) } });

  const createTx = useCreateTransaction();
  const invalidate = () => {
    qc.invalidateQueries({ queryKey: getListTransactionsQueryKey() });
    qc.invalidateQueries({ queryKey: getGetFinanceSummaryQueryKey() });
    qc.invalidateQueries({ queryKey: getGetCashflowQueryKey() });
  };

  const form = useForm<z.infer<typeof txSchema>>({
    resolver: zodResolver(txSchema),
    defaultValues: { type: "expense", category: "", description: "", amount: 0, date: format(new Date(), "yyyy-MM-dd") },
  });

  const onSubmit = (vals: z.infer<typeof txSchema>) => {
    createTx.mutate({ data: vals }, {
      onSuccess: () => { toast({ title: "Transaction recorded" }); invalidate(); setDialog(false); form.reset({ type: "expense", date: format(new Date(), "yyyy-MM-dd"), category: "", description: "", amount: 0 }); },
      onError: () => toast({ title: "Failed", variant: "destructive" }),
    });
  };

  const fmt = (v?: number) => `R$${(v ?? 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`;

  return (
    <div className="flex-1 overflow-y-auto p-6 md:p-8 max-w-7xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Finance</h1>
          <p className="text-sm text-muted-foreground">Revenue, expenses, and cash flow</p>
        </div>
        <div className="flex items-center gap-2">
          <Select value={period} onValueChange={v => setPeriod(v as typeof period)}>
            <SelectTrigger className="w-28"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="7d">7 days</SelectItem>
              <SelectItem value="30d">30 days</SelectItem>
              <SelectItem value="90d">90 days</SelectItem>
            </SelectContent>
          </Select>
          <Button data-testid="button-add-transaction" onClick={() => setDialog(true)}>
            <Plus className="w-4 h-4 mr-2" />Add Transaction
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Revenue", value: summary?.totalRevenue, icon: TrendingUp, change: summary?.revenueChange, positive: true, color: "text-green-500" },
          { label: "Expenses", value: summary?.totalExpenses, icon: TrendingDown, change: summary?.expensesChange, positive: false, color: "text-red-500" },
          { label: "Net Profit", value: summary?.netProfit, icon: DollarSign, color: (summary?.netProfit ?? 0) >= 0 ? "text-green-500" : "text-red-500" },
          { label: "Profit Margin", value: undefined, icon: ArrowUpRight, raw: summary ? `${summary.profitMargin}%` : undefined, color: "text-primary" },
        ].map(({ label, value, icon: Icon, change, color, raw }) => (
          <Card key={label}>
            <CardContent className="p-4">
              <div className="flex items-center justify-between mb-2">
                <p className="text-sm text-muted-foreground">{label}</p>
                <Icon className={`w-4 h-4 ${color}`} />
              </div>
              {value === undefined && !raw ? (
                <Skeleton className="h-7 w-24" />
              ) : (
                <p className={`text-xl font-bold ${color}`}>{raw ?? fmt(value)}</p>
              )}
              {change !== undefined && (
                <p className={`text-xs mt-1 ${change >= 0 ? "text-green-500" : "text-red-500"}`}>
                  {change >= 0 ? "+" : ""}{change}% vs previous period
                </p>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">Cash Flow</CardTitle></CardHeader>
        <CardContent>
          <div className="h-[240px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={cashflow ?? []} barSize={8}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                <XAxis dataKey="label" stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} axisLine={false} tickFormatter={v => `R$${v}`} />
                <Tooltip contentStyle={{ backgroundColor: "hsl(var(--card))", borderColor: "hsl(var(--border))", borderRadius: "8px", fontSize: "12px" }} />
                <Legend />
                <Bar dataKey="income" name="Income" fill="hsl(var(--chart-1))" radius={[2, 2, 0, 0]} />
                <Bar dataKey="expenses" name="Expenses" fill="hsl(var(--chart-2))" radius={[2, 2, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="text-base">Transactions</CardTitle>
            <Select value={typeFilter} onValueChange={setTypeFilter}>
              <SelectTrigger className="w-36 h-8"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All types</SelectItem>
                <SelectItem value="income">Income</SelectItem>
                <SelectItem value="expense">Expenses</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {txLoading ? (
            <div className="space-y-px px-4">{[1, 2, 3].map(i => <Skeleton key={i} className="h-12 w-full my-1" />)}</div>
          ) : !transactions?.items?.length ? (
            <div className="py-12 text-center text-muted-foreground text-sm">No transactions yet</div>
          ) : (
            <table className="w-full">
              <thead>
                <tr className="border-b bg-muted/30">
                  <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground">Date</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground">Description</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground">Category</th>
                  <th className="text-right px-4 py-3 text-xs font-medium text-muted-foreground">Amount</th>
                </tr>
              </thead>
              <tbody>
                {transactions.items.map(tx => (
                  <tr key={tx.id} data-testid={`row-tx-${tx.id}`} className="border-b last:border-0 hover:bg-muted/20 transition-colors">
                    <td className="px-4 py-3 text-sm text-muted-foreground">{tx.date}</td>
                    <td className="px-4 py-3 text-sm">{tx.description}</td>
                    <td className="px-4 py-3 text-sm text-muted-foreground">{tx.category}</td>
                    <td className="px-4 py-3 text-right">
                      <span className={`text-sm font-semibold flex items-center justify-end gap-1 ${tx.type === "income" ? "text-green-500" : "text-red-500"}`}>
                        {tx.type === "income" ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
                        {fmt(tx.amount)}
                      </span>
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
          <DialogHeader><DialogTitle>Add Transaction</DialogTitle></DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 mt-2">
              <FormField control={form.control} name="type" render={({ field }) => (
                <FormItem><FormLabel>Type</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl>
                    <SelectContent><SelectItem value="income">Income</SelectItem><SelectItem value="expense">Expense</SelectItem></SelectContent>
                  </Select><FormMessage />
                </FormItem>
              )} />
              <div className="grid grid-cols-2 gap-4">
                <FormField control={form.control} name="amount" render={({ field }) => (
                  <FormItem><FormLabel>Amount (R$)</FormLabel><FormControl><Input type="number" step="0.01" min="0.01" {...field} /></FormControl><FormMessage /></FormItem>
                )} />
                <FormField control={form.control} name="date" render={({ field }) => (
                  <FormItem><FormLabel>Date</FormLabel><FormControl><Input type="date" {...field} /></FormControl><FormMessage /></FormItem>
                )} />
              </div>
              <FormField control={form.control} name="category" render={({ field }) => (
                <FormItem><FormLabel>Category</FormLabel><FormControl><Input placeholder="e.g. Food & Beverage" {...field} /></FormControl><FormMessage /></FormItem>
              )} />
              <FormField control={form.control} name="description" render={({ field }) => (
                <FormItem><FormLabel>Description</FormLabel><FormControl><Input placeholder="e.g. Weekly produce order" {...field} /></FormControl><FormMessage /></FormItem>
              )} />
              <div className="flex gap-2 justify-end">
                <Button type="button" variant="outline" onClick={() => setDialog(false)}>Cancel</Button>
                <Button type="submit" disabled={createTx.isPending}>Record Transaction</Button>
              </div>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
