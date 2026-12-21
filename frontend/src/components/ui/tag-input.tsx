'use client';

import { X } from 'lucide-react';
import { useState, type KeyboardEvent } from 'react';

interface TagInputProps {
  value: string[];
  onChange: (tags: string[]) => void;
  placeholder?: string;
  max?: number;
  disabled?: boolean;
  ariaLabel?: string;
}

/** Campo de tags: Enter ou vírgula adiciona; Backspace em campo vazio remove a última. */
export function TagInput({ value, onChange, placeholder = 'Digite e pressione Enter', max = 20, disabled = false, ariaLabel = 'Tags' }: TagInputProps) {
  const [draft, setDraft] = useState('');

  const addTag = (raw: string) => {
    const tag = raw.trim().replace(/,+$/, '').trim();
    if (!tag) return;
    if (value.length >= max) return;
    if (value.some((item) => item.toLowerCase() === tag.toLowerCase())) {
      setDraft('');
      return;
    }
    onChange([...value, tag.slice(0, 40)]);
    setDraft('');
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault();
      addTag(draft);
    } else if (event.key === 'Backspace' && draft === '' && value.length > 0) {
      onChange(value.slice(0, -1));
    }
  };

  return (
    <div
      className="tag-input"
      onClick={(event) => {
        const input = (event.currentTarget as HTMLElement).querySelector('input');
        input?.focus();
      }}
    >
      {value.map((tag) => (
        <span key={tag} className="tag-input__chip">
          {tag}
          <button
            type="button"
            aria-label={`Remover ${tag}`}
            disabled={disabled}
            onClick={(event) => {
              event.stopPropagation();
              onChange(value.filter((item) => item !== tag));
            }}
          >
            <X size={11} />
          </button>
        </span>
      ))}
      <input
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={handleKeyDown}
        onBlur={() => addTag(draft)}
        placeholder={value.length === 0 ? placeholder : value.length >= max ? 'Limite atingido' : '+ nova tag'}
        disabled={disabled || value.length >= max}
        aria-label={ariaLabel}
      />
    </div>
  );
}
