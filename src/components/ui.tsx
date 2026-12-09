import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
} from "react";

export function cn(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(" ");
}

type ButtonVariant = "primary" | "accent" | "secondary" | "ghost" | "danger" | "hardware";
type ButtonSize = "sm" | "md" | "icon";

const buttonVariants: Record<ButtonVariant, string> = {
  primary:
    "border border-accent bg-accent text-[#1A1204] hover:border-gold hover:bg-gold focus-visible:outline-accent",
  accent:
    "border border-crimson bg-crimson text-[#FFF1F2] hover:border-[#F43F5E] hover:bg-[#F43F5E] focus-visible:outline-crimson",
  secondary:
    "border border-line-strong bg-transparent text-ink hover:border-ink/45 hover:bg-paper-light/70 focus-visible:outline-ink",
  ghost:
    "border border-transparent bg-transparent text-ink-soft hover:bg-paper-light/60 hover:text-ink focus-visible:outline-ink",
  danger:
    "border border-rust/40 bg-transparent text-rust hover:bg-rust/10 focus-visible:outline-rust",
  hardware:
    "border border-hardware-line bg-hardware-soft text-hardware-ink hover:border-hw-glow hover:text-hw-glow focus-visible:outline-hw-glow",
};

const buttonSizes: Record<ButtonSize, string> = {
  sm: "h-7 px-2.5 text-[11px]",
  md: "h-9 px-4 text-[12px]",
  icon: "h-7 w-7 p-0",
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export function Button({
  variant = "secondary",
  size = "md",
  className,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        "inline-flex select-none items-center justify-center gap-1.5 rounded-[2px] font-sans font-medium tracking-[-0.01em] transition-colors disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2",
        buttonVariants[variant],
        buttonSizes[size],
        className,
      )}
      {...props}
    />
  );
}

type BadgeTone = "neutral" | "ink" | "accent" | "olive" | "gold" | "rust" | "sky";

const badgeTones: Record<BadgeTone, string> = {
  neutral: "border-line bg-paper-deep/60 text-ink-soft",
  ink: "border-ink/30 bg-ink text-paper-deep",
  accent: "border-accent/50 bg-accent/10 text-gold",
  olive: "border-olive/30 bg-olive/10 text-olive",
  gold: "border-gold/30 bg-gold/10 text-gold",
  rust: "border-rust/30 bg-rust/10 text-rust",
  sky: "border-sky/25 bg-sky/10 text-sky",
};

export function Badge({
  children,
  tone = "neutral",
  className,
  mono = true,
}: {
  children: ReactNode;
  tone?: BadgeTone;
  className?: string;
  mono?: boolean;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-[2px] border px-1.5 py-0.5 text-[10px] leading-none",
        mono ? "font-mono tabular-nums" : "font-sans",
        badgeTones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

/** Compact, colour-coded Camelot readout used in dense track rows. */
export function KeyTag({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex min-w-[27px] items-center justify-center rounded-[2px] bg-sky/10 px-1 py-0.5 font-mono text-[10px] leading-none tabular-nums text-sky",
        className,
      )}
    >
      {children}
    </span>
  );
}

const scoreDots: Record<BadgeTone, string> = {
  neutral: "bg-ink-faint",
  ink: "bg-ink",
  accent: "bg-accent",
  olive: "bg-olive",
  gold: "bg-gold",
  rust: "bg-rust",
  sky: "bg-sky",
};

export function ScoreChip({
  score,
  suffix = "",
  className,
}: {
  score: number;
  suffix?: string;
  className?: string;
}) {
  const tone: BadgeTone =
    score >= 85 ? "olive" : score >= 70 ? "gold" : score >= 60 ? "neutral" : "rust";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 font-mono text-[12px] tabular-nums text-ink",
        className,
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", scoreDots[tone])} aria-hidden="true" />
      {score.toFixed(1)}
      <span className="text-ink-faint">{suffix}</span>
    </span>
  );
}

/** A quiet section shell: hairlines and spacing do the framing, not a box. */
export function Panel({
  children,
  className,
  id,
}: {
  children: ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <section id={id} className={cn("relative", className)}>
      {children}
    </section>
  );
}

export function PanelHeader({
  title,
  actions,
  className,
}: {
  title: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <header
      className={cn(
        "flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2 border-t border-line/80 pb-2.5 pt-3",
        className,
      )}
    >
      <h2 className="min-w-0 truncate font-display text-[24px] leading-none tracking-[-0.025em] text-ink">
        {title}
      </h2>
      {actions ? (
        <div className="flex min-w-0 flex-wrap items-center justify-end gap-2">
          {actions}
        </div>
      ) : null}
    </header>
  );
}

export const inputClass =
  "h-8 w-full rounded-[2px] border border-line bg-paper-deep/70 px-2.5 font-mono text-[11px] text-ink " +
  "placeholder:text-ink-faint/70 hover:border-line-strong focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent/25";

export const selectClass =
  `${inputClass} hardware-select cursor-pointer appearance-none pr-8`;

export function TextInput({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(inputClass, className)} {...props} />;
}

export function Select({ className, children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cn(selectClass, className)} {...props}>
      {children}
    </select>
  );
}

export function Field({
  label,
  hint,
  children,
  className,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={cn("block", className)}>
      <span className="mb-1.5 flex items-baseline justify-between gap-2">
        <span className="font-sans text-[11px] text-ink-soft">{label}</span>
        {hint ? (
          <span className="font-mono text-[9.5px] text-ink-faint">{hint}</span>
        ) : null}
      </span>
      {children}
    </label>
  );
}

export function RangeControl({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  display,
  hint,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  display?: string;
  hint?: string;
}) {
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <span className="font-sans text-[11.5px] text-ink-soft">{label}</span>
        <span className="font-mono text-[11px] tabular-nums text-ink">
          {display ?? value}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="arc-range w-full"
        aria-label={label}
      />
      {hint ? (
        <p className="mt-0.5 text-[10.5px] text-ink-faint">{hint}</p>
      ) : null}
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  description?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex w-full items-start justify-between gap-3 border-t border-line/60 py-2.5 text-left transition-colors hover:border-line-strong"
    >
      <span className="min-w-0">
        <span className="block font-sans text-[11.5px] text-ink">{label}</span>
        {description ? (
          <span className="mt-0.5 block text-[10.5px] leading-tight text-ink-faint">
            {description}
          </span>
        ) : null}
      </span>
      <span
        aria-hidden="true"
        className={cn(
          "relative mt-0.5 h-4 w-7 shrink-0 rounded-[1px] border transition-colors",
          checked ? "border-accent bg-accent/15" : "border-line-strong bg-paper-deep",
        )}
      >
        <span
          className={cn(
            "absolute top-0.5 h-2.5 w-2.5 rounded-[1px] transition-all",
            checked ? "left-3.5 bg-accent" : "left-0.5 bg-ink-faint",
          )}
        />
      </span>
    </button>
  );
}

export function Divider({ className }: { className?: string }) {
  return <div className={cn("h-px w-full bg-line", className)} />;
}
