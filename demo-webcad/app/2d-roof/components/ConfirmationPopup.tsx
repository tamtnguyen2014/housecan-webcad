import React from 'react';
import { Button } from '@/components/ui/button';

interface ConfirmationPopupProps {
    title: string;
    message: string;
    onConfirm: () => void;
    onCancel: () => void;
    confirmLabel?: string;
    cancelLabel?: string;
}

export const ConfirmationPopup: React.FC<ConfirmationPopupProps> = ({
    title,
    message,
    onConfirm,
    onCancel,
    confirmLabel = "Confirm",
    cancelLabel = "Cancel"
}) => {
    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
            <div className="bg-white rounded-lg shadow-lg p-6 max-w-sm w-full mx-4">
                <div className="mb-4">
                    <h3 className="text-lg font-semibold leading-none tracking-tight">{title}</h3>
                    <p className="text-sm text-muted-foreground mt-2">
                        {message}
                    </p>
                </div>

                <div className="flex justify-end gap-2 mt-4">
                    <Button variant="outline" onClick={onCancel}>
                        {cancelLabel}
                    </Button>
                    <Button variant="destructive" onClick={onConfirm}>
                        {confirmLabel}
                    </Button>
                </div>
            </div>
        </div>
    );
};
