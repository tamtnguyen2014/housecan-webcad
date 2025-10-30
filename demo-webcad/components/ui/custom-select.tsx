import { SelectProps } from '@radix-ui/react-select';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from './select';
import { cn } from '@/lib/utils';

type SelectItem = {
  label: string;
  value: unknown;
};

interface CustomSelectProps extends SelectProps {
  options: SelectItem[];
  className?: string;
  placeholder?: string;
  id?: string;
  error?: boolean;
}

function CustomSelect({
  options,
  className,
  placeholder,
  id,
  error,
  ...props
}: CustomSelectProps) {
  return (
    <Select {...props}>
      <SelectTrigger
        id={id}
        className={cn(
          'notranslate w-[12rem] rounded-lg whitespace-pre-line focus-visible:ring-[0px] disabled:!cursor-not-allowed disabled:bg-gray-100 data-[size=default]:h-10',
          error ? 'border-destructive' : 'border-input',
          className
        )}
      >
        <SelectValue placeholder={placeholder || '選択してください'} />
      </SelectTrigger>
      <SelectContent className='notranslate max-h-[25rem] w-min'>
        {options?.map((option, index) => (
          <SelectItem
            key={`item_${option.value}_${index}_${option?.label}_${new Date().getTime()}`}
            value={option.value as string}
            className={cn('whitespace-pre-line')}
          >
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export default CustomSelect;
