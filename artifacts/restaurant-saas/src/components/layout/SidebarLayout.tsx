import { ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { LayoutDashboard, ShoppingBag, UtensilsCrossed, Calendar, DollarSign, Users, Shield, LogOut, CreditCard, UserCircle } from "lucide-react";
import { useAuth } from "@/components/auth/AuthContext";
import { cn } from "@/lib/utils";

interface SidebarLayoutProps {
  children: ReactNode;
}

export function SidebarLayout({ children }: SidebarLayoutProps) {
  const [location] = useLocation();
  const { logout, user, company } = useAuth();

  const navItems = [
    { icon: LayoutDashboard, label: "Dashboard", href: "/dashboard" },
    { icon: ShoppingBag, label: "Orders", href: "/orders" },
    { icon: UtensilsCrossed, label: "Menu", href: "/menu" },
    { icon: Calendar, label: "Reservations", href: "/reservations" },
    { icon: DollarSign, label: "Finance", href: "/finance" },
    { icon: Users, label: "Customers", href: "/customers" },
    { icon: UserCircle, label: "Team", href: "/team" },
    { icon: CreditCard, label: "Subscription", href: "/subscription" },
  ];

  if (user?.role === "owner") {
    navItems.push({ icon: Shield, label: "Admin", href: "/admin" });
  }

  return (
    <div className="flex h-screen w-full bg-background overflow-hidden">
      <aside className="w-64 flex flex-col border-r bg-sidebar">
        <div className="p-5 border-b border-sidebar-border">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-primary flex items-center justify-center">
              <UtensilsCrossed className="w-4 h-4 text-primary-foreground" />
            </div>
            <span className="text-base font-bold tracking-tight">RestaurantOS</span>
          </div>
          {company && (
            <p className="text-xs text-muted-foreground mt-2 truncate">{company.name}</p>
          )}
        </div>

        <nav className="flex-1 px-3 py-3 space-y-0.5 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = location === item.href || location.startsWith(item.href + "/");
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors",
                  active
                    ? "bg-primary/15 text-primary"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground"
                )}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="p-3 border-t border-sidebar-border">
          {user && (
            <div className="flex items-center gap-2.5 px-3 py-2 mb-1">
              <div className="w-7 h-7 rounded-full bg-primary/10 flex items-center justify-center text-primary text-xs font-bold shrink-0">
                {user.name.charAt(0).toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium truncate">{user.name}</p>
                <p className="text-xs text-muted-foreground truncate capitalize">{user.role}</p>
              </div>
            </div>
          )}
          <button
            onClick={logout}
            className="flex items-center gap-3 px-3 py-2 w-full rounded-lg text-sm font-medium text-muted-foreground hover:bg-destructive/10 hover:text-destructive transition-colors"
          >
            <LogOut className="w-4 h-4" />
            Log out
          </button>
        </div>
      </aside>

      <main className="flex-1 flex flex-col overflow-hidden">
        {children}
      </main>
    </div>
  );
}
