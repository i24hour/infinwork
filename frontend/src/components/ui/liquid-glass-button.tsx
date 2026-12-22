"use client"

import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
    "inline-flex items-center cursor-pointer justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-border)] disabled:pointer-events-none disabled:opacity-45 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
    {
        variants: {
            variant: {
                default: "bg-[var(--primary)] text-[var(--primary-foreground)] hover:opacity-90 active:scale-[0.985]",
                destructive:
                    "bg-[var(--danger)] text-white hover:opacity-90 active:scale-[0.985]",
                cool: "bg-[var(--accent)] text-white hover:opacity-90 active:scale-[0.985] shadow-sm",
                outline:
                    "border border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] hover:bg-[var(--surface-2)] hover:border-[var(--border-strong)]",
                secondary:
                    "border border-[var(--border)] bg-[var(--surface-2)] text-[var(--foreground)] hover:bg-[var(--surface-hover)]",
                ghost: "text-[var(--secondary)] hover:bg-[var(--surface-2)] hover:text-[var(--foreground)]",
                link: "text-[var(--accent-strong)] underline-offset-4 hover:underline",
            },
            size: {
                default: "h-9 px-4 py-2",
                sm: "h-8 rounded-md px-3 text-xs",
                lg: "h-10 rounded-lg px-6",
                icon: "h-9 w-9",
            },
        },
        defaultVariants: {
            variant: "default",
            size: "default",
        },
    }
)

export interface ButtonProps
    extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
    asChild?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
    ({ className, variant, size, asChild = false, ...props }, ref) => {
        const Comp = asChild ? Slot : "button"
        return (
            <Comp
                className={cn(buttonVariants({ variant, size, className }))}
                ref={ref}
                {...props}
            />
        )
    }
)
Button.displayName = "Button"

export { Button, buttonVariants, liquidbuttonVariants, LiquidButton }

const liquidbuttonVariants = cva(
    "inline-flex items-center justify-center cursor-pointer gap-2 whitespace-nowrap rounded-lg text-[13px] font-medium transition-all duration-150 disabled:pointer-events-none disabled:opacity-45 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 shrink-0 [&_svg]:shrink-0 outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-border)] active:scale-[0.985]",
    {
        variants: {
            variant: {
                default:
                    "border border-[var(--border-strong)] bg-[var(--surface-2)] text-[var(--foreground)] hover:bg-[var(--surface-hover)] hover:border-[var(--border-strong)] shadow-[var(--shadow-sm)]",
                destructive:
                    "border border-red-500/30 bg-red-500/12 text-red-400 hover:bg-red-500/20",
                outline:
                    "border border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] hover:bg-[var(--surface-2)] hover:border-[var(--border-strong)]",
                secondary:
                    "border border-[var(--border)] bg-[var(--surface-2)] text-[var(--secondary)] hover:text-[var(--foreground)] hover:bg-[var(--surface-hover)]",
                ghost:
                    "border border-transparent bg-transparent text-[var(--secondary)] hover:bg-[var(--surface-2)] hover:text-[var(--foreground)]",
                link: "text-[var(--accent-strong)] underline-offset-4 hover:underline",
            },
            size: {
                default: "h-9 px-3.5 py-2",
                sm: "h-8 text-xs gap-1.5 px-3 rounded-md",
                lg: "h-10 rounded-lg px-5",
                xl: "h-11 rounded-lg px-6 text-sm",
                xxl: "h-9 rounded-lg px-4 text-[13px]",
                icon: "size-9",
            },
        },
        defaultVariants: {
            variant: "default",
            size: "default",
        },
    }
)

/**
 * Clean, modern button primitive preserving the LiquidButton API so existing
 * call sites across the app automatically adopt the refined neutral aesthetic.
 */
function LiquidButton({
    className,
    variant,
    size,
    asChild = false,
    children,
    ...props
}: React.ComponentProps<"button"> &
    VariantProps<typeof liquidbuttonVariants> & {
        asChild?: boolean
    }) {
    const Comp = asChild ? Slot : "button"

    return (
        <Comp
            data-slot="button"
            className={cn(liquidbuttonVariants({ variant, size }), className)}
            {...props}
        >
            {children}
        </Comp>
    )
}

type ColorVariant =
    | "default"
    | "primary"
    | "success"
    | "error"
    | "gold"
    | "bronze";

interface MetalButtonProps
    extends React.ButtonHTMLAttributes<HTMLButtonElement> {
    variant?: ColorVariant;
}

const colorVariants: Record<ColorVariant, string> = {
    default: "border-[var(--border-strong)] bg-[var(--surface-2)] text-[var(--foreground)] hover:bg-[var(--surface-hover)]",
    primary: "border-transparent bg-[var(--primary)] text-[var(--primary-foreground)] hover:opacity-90",
    success: "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-strong)] hover:opacity-90",
    error: "border-red-500/30 bg-red-500/12 text-red-400 hover:bg-red-500/20",
    gold: "border-amber-500/30 bg-amber-500/12 text-amber-300 hover:bg-amber-500/20",
    bronze: "border-orange-500/30 bg-orange-500/12 text-orange-300 hover:bg-orange-500/20",
};

export const MetalButton = React.forwardRef<
    HTMLButtonElement,
    MetalButtonProps
>(({ children, className, variant = "default", ...props }, ref) => {
    return (
        <button
            ref={ref}
            className={cn(
                "inline-flex h-9 cursor-pointer items-center justify-center rounded-lg border px-4 text-sm font-medium transition-all duration-150 active:scale-[0.985]",
                colorVariants[variant],
                className,
            )}
            {...props}
        >
            {children || "Button"}
        </button>
    );
});

MetalButton.displayName = "MetalButton";
