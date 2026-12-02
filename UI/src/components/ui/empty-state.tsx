import type { LucideIcon } from "lucide-react";
import "./empty-state.css";

/**
 * Ortak boş durum: ikon, tek başlık, tek cümle, ortada eylem(ler).
 * Havuz, Notlar, Projeler ve Gün Planlama aynı kalıbı kullanır.
 * Birincil eylem `className="primary"` taşır; ikinci eylem varsa sade düğmedir.
 */
export function EmptyState({
  icon: Icon,
  title,
  children,
  actions,
  tone = "neutral",
  headingLevel = 2,
  className,
}: {
  icon: LucideIcon;
  title: string;
  children?: React.ReactNode;
  actions?: React.ReactNode;
  tone?: "neutral" | "primary";
  headingLevel?: 2 | 3;
  className?: string;
}) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  return (
    <div className={`nv-empty${className ? ` ${className}` : ""}`} data-tone={tone}>
      <span className="nv-empty-icon" aria-hidden="true">
        <Icon size={22} />
      </span>
      <Heading className="nv-empty-title">{title}</Heading>
      {children && <p className="nv-empty-text">{children}</p>}
      {actions && <div className="nv-empty-actions">{actions}</div>}
    </div>
  );
}
