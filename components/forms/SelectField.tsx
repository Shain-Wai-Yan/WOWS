'use client';

import { useId } from "react";
import { Controller } from "react-hook-form";
import { Label } from "@/components/ui/label";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";

const SelectField = ({
    name,
    label,
    placeholder,
    options,
    control,
    error,
    required = false,
}: SelectFieldProps) => {
    const fieldId = useId();

    return (
        <div className="flex flex-col gap-2">
            <Label htmlFor={fieldId} className="field-label">
                {label}
            </Label>
            <Controller
                name={name}
                control={control}
                rules={{ required: required ? `Please select ${label.toLowerCase()}` : false }}
                render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                        <SelectTrigger id={fieldId} className="field-select-trigger">
                            <SelectValue placeholder={placeholder} />
                        </SelectTrigger>
                        <SelectContent className="bg-gray-800 border-gray-600 text-gray-100">
                            {options.map(({ value, label: optionLabel }) => (
                                <SelectItem
                                    key={value}
                                    value={value}
                                    className="focus:bg-gray-600 focus:text-gray-100"
                                >
                                    {optionLabel}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                )}
            />
            {error && (
                <p role="alert" className="text-sm text-red-500">
                    {error.message}
                </p>
            )}
        </div>
    );
};

export default SelectField;
