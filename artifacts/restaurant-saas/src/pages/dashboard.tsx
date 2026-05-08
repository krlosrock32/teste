import { useGetDashboardSummary, useGetRevenueChart, useGetOrdersByType, useGetRecentActivity, useGetTopProducts } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { DollarSign, ShoppingBag, Calendar, Users, TrendingUp, TrendingDown, Activity, Package } from "lucide-react";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from "recharts";
import { Badge } from "@/components/ui/badge";

function StatCard({ title, value, change, period, icon: Icon, prefix = "" }: {
  title: string; value?: number; change?: number; period?: string; icon: React.ElementType; prefix?: string;
}) {
  const isPositive = (change ?? 0) >= 0;
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
        <CardTitle className="text-sm font-medium text-muted-foreground">{title}</CardTitle>
        <div className="w-8 h-8 rounded-md bg-primary/10 flex items-center justify-center">
          <Icon className="w-4 h-4 text-primary" />
        </div>
      </CardHeader>
      <CardContent>
        {value === undefined ? (
          <Skeleton className="h-8 w-24 mb-1" />
        ) : (
          <div className="text-2xl font-bold">
            {prefix}{typeof value === "number" && prefix === "R$" ? value.toLocaleString("pt-BR", { minimumFractionDigits: 2 }) : value.toLocaleString()}
          </div>
        )}
        {change !== undefined && (
          <p className="text-xs flex items-center gap-1 mt-1">
            <span className={isPositive ? "text-green-500 flex items-center gap-0.5" : "text-red-500 flex items-center gap-0.5"}>
              {isPositive ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
              {Math.abs(change)}%
            </span>
            <span className="text-muted-foreground">{period}</span>
          </p>
        )}
      </CardContent>
    </Card>
  );
}

const COLORS = ["hsl(var(--chart-1))", "hsl(var(--chart-2))", "hsl(var(--chart-3))"];

export default function Dashboard() {
  const { data: summary, isLoading: summaryLoading } = useGetDashboardSummary();
  const { data: revenueData } = useGetRevenueChart({ period: "30d" });
  const { data: ordersByType } = useGetOrdersByType();
  const { data: recentActivity, isLoading: activityLoading } = useGetRecentActivity();
  const { data: topProducts, isLoading: productsLoading } = useGetTopProducts();

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="p-6 md:p-8 max-w-7xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
            <p className="text-muted-foreground text-sm">Your restaurant at a glance</p>
          </div>
          {summary && summary.pendingOrders > 0 && (
            <Badge variant="destructive" className="px-3 py-1.5 text-sm">
              {summary.pendingOrders} pending order{summary.pendingOrders !== 1 ? "s" : ""}
            </Badge>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard title="Today's Revenue" value={summaryLoading ? undefined : summary?.totalRevenue} change={summary?.revenueChange} period="vs yesterday" icon={DollarSign} prefix="R$" />
          <StatCard title="Today's Orders" value={summaryLoading ? undefined : summary?.totalOrders} change={summary?.ordersChange} period="vs yesterday" icon={ShoppingBag} />
          <StatCard title="Today's Reservations" value={summaryLoading ? undefined : summary?.totalReservations} icon={Calendar} />
          <StatCard title="Total Customers" value={summaryLoading ? undefined : summary?.totalCustomers} change={summary?.customersChange} period="vs last month" icon={Users} />
        </div>

        <div className="grid gap-4 lg:grid-cols-5">
          <Card className="lg:col-span-3">
            <CardHeader><CardTitle className="text-base">Revenue — Last 30 Days</CardTitle></CardHeader>
            <CardContent>
              <div className="h-[240px]">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={revenueData ?? []}>
                    <defs>
                      <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.25} />
                        <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                    <XAxis dataKey="label" stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} axisLine={false} tickFormatter={v => `R$${v}`} />
                    <Tooltip contentStyle={{ backgroundColor: "hsl(var(--card))", borderColor: "hsl(var(--border))", borderRadius: "8px", fontSize: "12px" }} />
                    <Area type="monotone" dataKey="value" stroke="hsl(var(--primary))" strokeWidth={2} fillOpacity={1} fill="url(#revGrad)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          <Card className="lg:col-span-2">
            <CardHeader><CardTitle className="text-base">Orders by Type</CardTitle></CardHeader>
            <CardContent>
              <div className="h-[180px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={ordersByType ?? []} cx="50%" cy="50%" innerRadius={50} outerRadius={70} paddingAngle={4} dataKey="count" nameKey="type">
                      {(ordersByType ?? []).map((_, i) => (
                        <Cell key={i} fill={COLORS[i % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={{ backgroundColor: "hsl(var(--card))", borderColor: "hsl(var(--border))", borderRadius: "8px", fontSize: "12px" }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-1 mt-2">
                {(ordersByType ?? []).map((entry, i) => (
                  <div key={entry.type} className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2">
                      <div className="w-2 h-2 rounded-full" style={{ backgroundColor: COLORS[i % COLORS.length] }} />
                      <span className="text-muted-foreground capitalize">{entry.type.replace("_", " ")}</span>
                    </div>
                    <span className="font-medium">{entry.count}</span>
                  </div>
                ))}
                {!ordersByType?.length && <p className="text-xs text-muted-foreground text-center py-2">No orders yet</p>}
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader><CardTitle className="text-base">Recent Activity</CardTitle></CardHeader>
            <CardContent>
              {activityLoading ? (
                <div className="space-y-3">{[1, 2, 3].map(i => <Skeleton key={i} className="h-10 w-full" />)}</div>
              ) : !recentActivity?.length ? (
                <div className="flex flex-col items-center justify-center py-8 text-center">
                  <Activity className="w-8 h-8 text-muted-foreground/40 mb-2" />
                  <p className="text-sm text-muted-foreground">No activity yet</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {recentActivity.map(a => (
                    <div key={a.id} className="flex items-start gap-3">
                      <div className="w-7 h-7 rounded-full bg-primary/10 flex items-center justify-center shrink-0 mt-0.5">
                        <ShoppingBag className="w-3.5 h-3.5 text-primary" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium leading-tight">{a.description}</p>
                        <p className="text-xs text-muted-foreground">{new Date(a.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-base">Top Products</CardTitle></CardHeader>
            <CardContent>
              {productsLoading ? (
                <div className="space-y-3">{[1, 2, 3].map(i => <Skeleton key={i} className="h-10 w-full" />)}</div>
              ) : !topProducts?.length ? (
                <div className="flex flex-col items-center justify-center py-8 text-center">
                  <Package className="w-8 h-8 text-muted-foreground/40 mb-2" />
                  <p className="text-sm text-muted-foreground">No sales data yet</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {topProducts.map((p, i) => (
                    <div key={p.id} data-testid={`product-top-${p.id}`} className="flex items-center gap-3 p-2 rounded-lg hover:bg-muted/50 transition-colors">
                      <span className="w-5 h-5 rounded text-xs font-bold flex items-center justify-center text-muted-foreground bg-muted">{i + 1}</span>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">{p.name}</p>
                        <p className="text-xs text-muted-foreground">{p.totalSold} sold</p>
                      </div>
                      <span className="text-sm font-semibold text-primary">R${p.revenue.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
