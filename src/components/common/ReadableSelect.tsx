import { useId } from 'react';
import { Field } from '@/components/common/Field';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

/** Wrap both selected text and menu options instead of clipping long report values. */
export function ReadableSelect({ label, value, options, onChange }: {
  label: string; value: string; options: readonly { id: string; name: string }[]; onChange: (value: string) => void;
}) {
  const id = useId();
  const empty = '__all__';
  return <Field label={label} htmlFor={id}>
    <Select value={value || empty} onValueChange={v => onChange(v === empty ? '' : v)}>
      <SelectTrigger id={id} aria-label={label} className="tap h-auto min-h-12 min-w-0 gap-3 bg-card text-left whitespace-normal [&>span]:min-w-0 [&>span]:line-clamp-none [&>span]:break-words [&>svg]:shrink-0">
        <SelectValue />
      </SelectTrigger>
      <SelectContent className="w-[var(--radix-select-trigger-width)] max-w-[calc(100vw-2rem)]">
        {options.map(option => <SelectItem key={option.id} value={option.id || empty} className="min-h-11 whitespace-normal break-words">{option.name}</SelectItem>)}
      </SelectContent>
    </Select>
  </Field>;
}