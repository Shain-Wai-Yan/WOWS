'use client';

import { useId } from "react";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const InputField = ({
    name,
    label,
    placeholder,
    type = "text",
    register,
    error,
    validation,
    disabled,
    value,
}: FormInputProps) => {
    const fieldId = useId();
    const errorId = `${fieldId}-error`;

    return (
        <div className="flex flex-col gap-2">
            <Label htmlFor={fieldId} className="field-label">
                {label}
            </Label>
            <Input
                id={fieldId}
                type={type}
                placeholder={placeholder}
                disabled={disabled}
                value={value}
                aria-invalid={Boolean(error)}
                aria-describedby={error ? errorId : undefined}
                className={cn("field-input", disabled && "opacity-50 cursor-not-allowed")}
                {...register(name, validation)}
            />
            {error && (
                <p id={errorId} role="alert" className="text-sm text-red-500">
                    {error.message}
                </p>
            )}
        </div>
    );
};

export default InputField;
