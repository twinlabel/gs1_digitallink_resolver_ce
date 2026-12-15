import { cn } from "@/lib/utils";
function Card({ className, ...props }) {
  return <div
    data-slot="card"
    className={cn(
      "flex flex-col gap-7 rounded-3xl border-transparent bg-card py-8 text-card-foreground shadow-[0_1px_3px_#0b0b2e0f,0_8px_30px_#0b0b2e0a]",
      className
    )}
    {...props}
  />;
}
function CardHeader({ className, ...props }) {
  return <div
    data-slot="card-header"
    className={cn(
      "@container/card-header grid auto-rows-min grid-rows-[auto_auto] items-start gap-3 px-8 has-data-[slot=card-action]:grid-cols-[1fr_auto] [.border-b]:pb-6",
      className
    )}
    {...props}
  />;
}
function CardTitle({ className, ...props }) {
  return <div
    data-slot="card-title"
    className={cn("leading-none font-semibold", className)}
    {...props}
  />;
}
function CardDescription({ className, ...props }) {
  return <div
    data-slot="card-description"
    className={cn("text-sm text-muted-foreground", className)}
    {...props}
  />;
}
function CardAction({ className, ...props }) {
  return <div
    data-slot="card-action"
    className={cn(
      "col-start-2 row-span-2 row-start-1 self-start justify-self-end",
      className
    )}
    {...props}
  />;
}
function CardContent({ className, ...props }) {
  return <div
    data-slot="card-content"
    className={cn("px-8", className)}
    {...props}
  />;
}
function CardFooter({ className, ...props }) {
  return <div
    data-slot="card-footer"
    className={cn("flex items-center px-8 [.border-t]:pt-6", className)}
    {...props}
  />;
}
export {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle
};
