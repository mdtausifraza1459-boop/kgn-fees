import * as React from 'react';
import { format, isValid, parseISO } from 'date-fns';
import { Input } from './input';
import { cn } from '../lib/utils';

export interface DatePickerProps {
  value?: Date;
  onChange?: (date: Date | undefined) => void;
  className?: string;
  placeholder?: string;
  disabled?: boolean;
}

/**
 * Date input that accepts and emits JS Date objects to match the app's payment form.
 */
export function DatePicker({ value, onChange, className, disabled }: DatePickerProps) {
  const stringVal = value && isValid(value) ? format(value, 'yyyy-MM-dd') : '';

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    if (!raw) {
      onChange?.(undefined);
      return;
    }
    const parsed = parseISO(raw);
    onChange?.(isValid(parsed) ? parsed : undefined);
  };

  return (
    <Input
      type="date"
      value={stringVal}
      onChange={handleChange}
      disabled={disabled}
      className={cn('block', className)}
    />
  );
}
