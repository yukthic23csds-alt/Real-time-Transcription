import type { ReactNode } from "react";

interface ReportCardProps {
  icon: ReactNode;
  title: string;
  subtitle: string;
  children: ReactNode;
  className?: string;
}

export function ReportCard({
  icon,
  title,
  subtitle,
  children,
  className = "",
}: ReportCardProps) {
  return (
    <section
      className={`rounded-2xl border border-[#1F2937] bg-[#121828] p-5 ${className}`}
    >
      <header className="mb-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-white">
          <span className="shrink-0">{icon}</span>
          <h2>{title}</h2>
        </div>
        <p className="mt-0.5 text-xs text-slate-400">{subtitle}</p>
      </header>
      {children}
    </section>
  );
}
