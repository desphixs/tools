"use client";

import { useRef, useState, type ReactNode } from "react";
import { Popover as PopoverPrimitive } from "@base-ui/react/popover";
import { X } from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

type Props = {
  label: string;
  description: string;
  children: ReactNode;
};

/** Provides a delayed hint and a persistent description without changing the tool's click action. */
export function TimelineTool({ label, description, children }: Props) {
  const anchor = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const [tooltipOpen, setTooltipOpen] = useState(false);

  return <PopoverPrimitive.Root open={open} onOpenChange={setOpen}>
    <TooltipProvider delay={2000} timeout={0}>
      <Tooltip open={tooltipOpen && !open} onOpenChange={setTooltipOpen}>
        <TooltipTrigger delay={2000} render={<span ref={anchor} className="inline-flex shrink-0" onContextMenu={(event) => { event.preventDefault(); setTooltipOpen(false); setOpen(true); }} />}>
          {children}
        </TooltipTrigger>
        <TooltipContent side="top" className="block max-w-64 leading-relaxed"><span className="font-semibold">{label}.</span> {description}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Positioner anchor={anchor} side="top" align="center" sideOffset={8} className="isolate z-50">
        <PopoverPrimitive.Popup className="relative w-64 max-w-[calc(100vw-2rem)] rounded-[var(--radius-card)] bg-popover p-4 pr-9 text-popover-foreground shadow-[var(--shadow-popover)] ring-1 ring-foreground/10 outline-none">
          <h3 className="text-sm font-semibold">{label}</h3>
          <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{description}</p>
          <PopoverPrimitive.Close aria-label="Close description" className="absolute right-2 top-2 rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"><X className="size-4" /></PopoverPrimitive.Close>
        </PopoverPrimitive.Popup>
      </PopoverPrimitive.Positioner>
    </PopoverPrimitive.Portal>
  </PopoverPrimitive.Root>;
}
