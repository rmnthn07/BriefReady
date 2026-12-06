import { cn } from "@/lib/cn";

export default function Card({
  className,
  children,
  ...rest
}: React.HTMLAttributes<HTMLDivElement> & { children: React.ReactNode }) {
  return (
    <div className={cn("rounded-[28px] bg-white shadow-card", className)} {...rest}>
      {children}
    </div>
  );
}
