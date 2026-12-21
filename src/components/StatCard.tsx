import { cn } from "@/lib/utils";
import { motion } from "framer-motion";
import type { LucideIcon } from "lucide-react";

interface StatCardProps {
  label: string;
  value: string | number;
  delta?: string;
  trend?: "up" | "down";
  icon: LucideIcon;
  accent?: "primary" | "blue" | "amber" | "rose" | "violet";
  index?: number;
}

const accentMap = {
  primary: "from-primary/15 to-primary/0 text-primary",
  blue: "from-chart-2/15 to-chart-2/0 text-chart-2",
  amber: "from-chart-3/15 to-chart-3/0 text-chart-3",
  rose: "from-chart-5/15 to-chart-5/0 text-chart-5",
  violet: "from-chart-4/15 to-chart-4/0 text-chart-4",
} as const;

export function StatCard({
  label,
  value,
  delta,
  trend = "up",
  icon: Icon,
  accent = "primary",
  index = 0,
}: StatCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: index * 0.05 }}
      className="relative overflow-hidden rounded-2xl border bg-card p-5 shadow-card hover:shadow-glow transition-shadow"
    >
      <div
        className={cn(
          "absolute -top-10 -right-10 h-32 w-32 rounded-full bg-gradient-to-br blur-2xl opacity-60",
          accentMap[accent],
        )}
      />
      <div className="relative flex items-start justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            {label}
          </p>
          <p className="mt-2 text-3xl font-semibold tracking-tight">{value}</p>
          {delta && (
            <p
              className={cn(
                "mt-2 text-xs font-medium",
                trend === "up" ? "text-success" : "text-destructive",
              )}
            >
              {trend === "up" ? "↑" : "↓"} {delta}
            </p>
          )}
        </div>
        <div
          className={cn(
            "rounded-xl p-2.5 bg-gradient-to-br",
            accentMap[accent],
          )}
        >
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </motion.div>
  );
}
