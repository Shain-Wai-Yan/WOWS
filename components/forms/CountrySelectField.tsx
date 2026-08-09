'use client';

import { useId, useMemo, useState } from 'react';
import { Controller } from 'react-hook-form';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@/components/ui/popover';
import {
    Command,
    CommandEmpty,
    CommandGroup,
    CommandInput,
    CommandItem,
    CommandList,
} from '@/components/ui/command';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Check, ChevronsUpDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import countryList from 'react-select-country-list';

const REGIONAL_INDICATOR_OFFSET = 127397;

function flagEmojiForCountry(isoCode: string) {
    return isoCode
        .toUpperCase()
        .split('')
        .map((letter) => String.fromCodePoint(letter.charCodeAt(0) + REGIONAL_INDICATOR_OFFSET))
        .join('');
}

const ALL_COUNTRIES = countryList().getData();

const CountryCombobox = ({
    triggerId,
    value,
    onChange,
}: {
    triggerId: string;
    value: string;
    onChange: (value: string) => void;
}) => {
    const [isOpen, setIsOpen] = useState(false);
    const [query, setQuery] = useState('');
    const selected = useMemo(() => ALL_COUNTRIES.find((country) => country.value === value), [value]);

    const visibleCountries = useMemo(() => {
        const normalizedQuery = query.trim().toLowerCase();
        if (!normalizedQuery) return ALL_COUNTRIES;
        return ALL_COUNTRIES.filter((country) => country.label.toLowerCase().includes(normalizedQuery));
    }, [query]);

    return (
        <Popover open={isOpen} onOpenChange={setIsOpen}>
            <PopoverTrigger asChild>
                <Button
                    id={triggerId}
                    type="button"
                    variant="outline"
                    role="combobox"
                    aria-expanded={isOpen}
                    className="field-combobox-trigger"
                >
                    {selected ? (
                        <span className="flex items-center gap-2">
                            <span aria-hidden>{flagEmojiForCountry(selected.value)}</span>
                            <span>{selected.label}</span>
                        </span>
                    ) : (
                        'Select your country...'
                    )}
                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                </Button>
            </PopoverTrigger>
            <PopoverContent className="w-full p-0 bg-gray-800 border-gray-600" align="start">
                <Command className="bg-gray-800 border-gray-600" shouldFilter={false}>
                    <CommandInput
                        placeholder="Search countries..."
                        className="field-combobox-search"
                        value={query}
                        onValueChange={setQuery}
                    />
                    <CommandEmpty className="field-combobox-empty">No country found.</CommandEmpty>
                    <CommandList className="max-h-60 bg-gray-800 scrollbar-hide-default">
                        <CommandGroup className="bg-gray-800">
                            {visibleCountries.map((country) => (
                                <CommandItem
                                    key={country.value}
                                    value={country.value}
                                    onSelect={() => {
                                        onChange(country.value);
                                        setQuery('');
                                        setIsOpen(false);
                                    }}
                                    className="field-combobox-item"
                                >
                                    <Check
                                        className={cn(
                                            'mr-2 h-4 w-4 text-accent-ink',
                                            country.value === value ? 'opacity-100' : 'opacity-0'
                                        )}
                                    />
                                    <span className="flex items-center gap-2">
                                        <span aria-hidden>{flagEmojiForCountry(country.value)}</span>
                                        <span>{country.label}</span>
                                    </span>
                                </CommandItem>
                            ))}
                        </CommandGroup>
                    </CommandList>
                </Command>
            </PopoverContent>
        </Popover>
    );
};

export const CountrySelectField = ({
    name,
    label,
    control,
    error,
    required = false,
}: CountrySelectProps) => {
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
                    <CountryCombobox triggerId={fieldId} value={field.value} onChange={field.onChange} />
                )}
            />
            {error && (
                <p role="alert" className="text-sm text-red-500">
                    {error.message}
                </p>
            )}
            <p className="text-xs text-gray-500">
                Helps us show market data and news relevant to you.
            </p>
        </div>
    );
};
