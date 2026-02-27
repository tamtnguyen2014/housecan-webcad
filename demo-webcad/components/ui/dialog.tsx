import * as React from "react"
import { cn } from "@/lib/utils"
import { X } from "lucide-react"

interface DialogProps {
    open?: boolean
    onOpenChange?: (open: boolean) => void
    children?: React.ReactNode
}

export const Dialog = ({ open, onOpenChange, children }: DialogProps) => {
    if (!open) return null
    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4">
            <div className="relative bg-white rounded-lg shadow-lg w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col">
                {children}
            </div>
        </div>
    )
}

export const DialogContentWithoutPortal = ({ className, children }: { className?: string, children: React.ReactNode }) => {
    return (
        <div className={cn("p-6 overflow-y-auto flex-1", className)}>
            {children}
        </div>
    )
}

export const DialogHeader = ({ className, children }: { className?: string, children: React.ReactNode }) => (
    <div className={cn("mb-4 flex flex-col space-y-1.5 text-center sm:text-left border-b pb-4", className)}>
        {children}
    </div>
)

export const DialogTitle = ({ className, children }: { className?: string, children: React.ReactNode }) => (
    <h3 className={cn("text-lg font-semibold leading-none tracking-tight", className)}>
        {children}
    </h3>
)

export const DialogFooter = ({ className, children }: { className?: string, children: React.ReactNode }) => (
    <div className={cn("mt-4 flex flex-col-reverse sm:flex-row sm:justify-end sm:space-x-2 pt-4 border-t", className)}>
        {children}
    </div>
)

export const DialogClose = ({ children, asChild }: { children: React.ReactNode, asChild?: boolean }) => {
    // Simple closure for now, in a real app this would use context
    return <>{children}</>
}
