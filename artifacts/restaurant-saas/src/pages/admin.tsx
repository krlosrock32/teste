import { useGetSaasMetrics, useAdminListCompanies, useGetMrrChart, getGetSaasMetricsQueryKey, getAdminListCompaniesQueryKey, getGetMrrChartQueryKey } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Building2, Users, TrendingUp, DollarSign, Percent, ArrowUpRight } from "lucide-react";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { cn } from "@/lib/utils";

const STATUS_STYLES: Record<string, string> = {
  active: "bg-green-500/15 text-green-600",
  trialing: "bg-blue-500/15 text-blue-600",
  cancelled: "bg-red-500/15 text-red-500",
  past_due: "bg-orange-500/15 text-orange-600",
};

export default function Admin() {
  const { data: metrics, isLoading: metricsLoading } = useGetSaasMetrics({ query: { queryKey: getGetSaasMetricsQueryKey() } });
  const { data: companies, isLoading: companiesLoading } = useAdminListCompanies({}, { query: { queryKey: getAdminListCompaniesQueryKey({}) } });
  const { data: mrrChart } = useGetMrrChart({ query: { queryKey: getGetMrrChartQueryKey() } });

  const fmt = (v?: number) => `R$${(v ?? 0).toLocaleString("pt-BR", { minimumFractionDigits: 0 })}`;

  return (
    <div className="flex-1 overflow-y-auto p-6 md:p-8 max-w-7xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">SaaS Admin</h1>
        <p className="text-sm text-muted-foreground">Platform-wide metrics and company management</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "MRR", value: metricsLoading ? undefined : fmt(metrics?.mrr), icon: DollarSign, sub: "Monthly recurring revenue" },
          { label: "ARR", value: metricsLoading ? undefined : fmt(metrics?.arr), icon: TrendingUp, sub: "Annual recurring revenue" },
          { label: "Companies", value: metricsLoading ? undefined : `${metrics?.activeCompanies ?? 0} / ${metrics?.totalCompanies ?? 0}`, icon: Building2, sub: "Active / Total" },
          { label: "Avg Revenue / Co", value: metricsLoading ? undefined : fmt(metrics?.averageRevenuePerUser), icon: ArrowUpRight, sub: "ARPU" },
        ].map(({ label, value, icon: Icon, sub }) => (
          <Card key={label}>
            <CardContent className="p-4">
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs text-muted-foreground">{label}</p>
                <div className="w-7 h-7 rounded-md bg-primary/10 flex items-center justify-center">
                  <Icon className="w-3.5 h-3.5 text-primary" />
                </div>
              </div>
              {!value ? <Skeleton className="h-7 w-24" /> : <p className="text-xl font-bold">{value}</p>}
              <p className="text-xs text-muted-foreground mt-1">{sub}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle className="text-base">MRR Growth</CardTitle></CardHeader>
          <CardContent>
            <div className="h-[200px]">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={mrrChart ?? []}>
                  <defs>
                    <linearGradient id="mrrGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.2} />
                      <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                  <XAxis dataKey="label" stroke="hsl(var(--muted-foreground))" fontSize={10} tickLine={false} axisLine={false} />
                  <YAxis stroke="hsl(var(--muted-foreground))" fontSize={10} tickLine={false} axisLine={false} tickFormatter={v => `R$${v}`} />
                  <Tooltip contentStyle={{ backgroundColor: "hsl(var(--card))", borderColor: "hsl(var(--border))", borderRadius: "8px", fontSize: "12px" }} />
                  <Area type="monotone" dataKey="value" name="MRR" stroke="hsl(var(--primary))" strokeWidth={2} fillOpacity={1} fill="url(#mrrGrad)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-base">Platform Health</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            {metrics ? (
              <>
                <div className="flex justify-between items-center text-sm">
                  <span className="text-muted-foreground">Churn Rate</span>
                  <span className={`font-semibold ${metrics.churnRate > 5 ? "text-red-500" : "text-green-500"}`}>{metrics.churnRate}%</span>
                </div>
                <div className="flex justify-between items-center text-sm">
                  <span className="text-muted-foreground">New This Month</span>
                  <span className="font-semibold">{metrics.newCompaniesThisMonth}</span>
                </div>
                <div className="flex justify-between items-center text-sm">
                  <span className="text-muted-foreground">Total Users</span>
                  <span className="font-semibold">{metrics.totalUsers ?? 0}</span>
                </div>
                <div className="flex justify-between items-center text-sm">
                  <span className="text-muted-foreground">MRR Change</span>
                  <span className={`font-semibold ${(metrics.mrrChange ?? 0) >= 0 ? "text-green-500" : "text-red-500"}`}>
                    {(metrics.mrrChange ?? 0) >= 0 ? "+" : ""}{metrics.mrrChange ?? 0}%
                  </span>
                </div>
              </>
            ) : <Skeleton className="h-32 w-full" />}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">Companies</CardTitle></CardHeader>
        <CardContent className="p-0">
          {companiesLoading ? (
            <div className="space-y-px px-4">{[1, 2, 3].map(i => <Skeleton key={i} className="h-14 my-1" />)}</div>
          ) : !companies?.items?.length ? (
            <div className="py-12 text-center">
              <Building2 className="w-8 h-8 text-muted-foreground/30 mx-auto mb-2" />
              <p className="text-sm text-muted-foreground">No companies yet</p>
            </div>
          ) : (
            <table className="w-full">
              <thead>
                <tr className="border-b bg-muted/30">
                  <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground">Company</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground">Plan</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground">Status</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground">Users</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground">Orders</th>
                  <th className="text-right px-4 py-3 text-xs font-medium text-muted-foreground">MRR</th>
                </tr>
              </thead>
              <tbody>
                {companies.items.map(c => (
                  <tr key={c.id} data-testid={`row-company-${c.id}`} className="border-b last:border-0 hover:bg-muted/20 transition-colors">
                    <td className="px-4 py-3">
                      <div>
                        <p className="text-sm font-medium">{c.name}</p>
                        <p className="text-xs text-muted-foreground">{c.slug}</p>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-sm">{c.planName}</td>
                    <td className="px-4 py-3">
                      <span className={cn("text-xs font-medium px-2 py-0.5 rounded-full capitalize", STATUS_STYLES[c.subscriptionStatus ?? ""] ?? "")}>
                        {(c.subscriptionStatus ?? "").replace("_", " ")}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-sm">{c.userCount}</td>
                    <td className="px-4 py-3 text-sm">{c.orderCount}</td>
                    <td className="px-4 py-3 text-right text-sm font-semibold text-primary">R${c.mrr}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
