'use client';

import { useId, useState } from "react";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { Eye, EyeOff } from "lucide-react";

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
    const [showPassword, setShowPassword] = useState(false);

    const isPassword = type === "password";
    const inputType = isPassword ? (showPassword ? "text" : "password") : type;

    return (
        <div className="flex flex-col gap-2">
            <Label htmlFor={fieldId} className="field-label">
                {label}
            </Label>
            <div className="relative flex items-center">
                <Input
                    id={fieldId}
                    type={inputType}
                    placeholder={placeholder}
                    disabled={disabled}
                    value={value}
                    aria-invalid={Boolean(error)}
                    aria-describedby={error ? errorId : undefined}
                    className={cn(
                        "field-input",
                        isPassword && "pr-10",
                        disabled && "opacity-50 cursor-not-allowed"
                    )}
                    {...register(name, validation)}
                />
                {isPassword && (
                    <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        disabled={disabled}
                        tabIndex={-1}
                        className="tap-target absolute right-2.5 flex h-7 w-7 items-center justify-center rounded text-gray-400 hover:text-gray-200 focus:outline-none focus:text-gray-200 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                        {showPassword ? (
                            <EyeOff className="h-4 w-4" />
                        ) : (
                            <Eye className="h-4 w-4" />
                        )}
                    </button>
                )}
            </div>
            {error && (
                <p id={errorId} role="alert" className="text-sm text-red-500">
                    {error.message}
                </p>
            )}
        </div>
    );
};

export default InputField;
