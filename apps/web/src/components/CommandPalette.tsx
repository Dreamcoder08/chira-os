import { useEffect, useRef, useState } from 'react';
import { filterCommands, type CommandItem } from '../lib/commands.ts';
import { Icon } from './icons.tsx';

interface CommandPaletteProps {
  items: CommandItem[];
  onSelect: (id: string) => void;
  onClose: () => void;
}

export function CommandPalette({
  items,
  onSelect,
  onClose,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const visible = filterCommands(items, query);
  const boundedIndex =
    visible.length > 0 ? Math.min(activeIndex, visible.length - 1) : 0;

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((prev) =>
        visible.length > 0 ? (prev + 1) % visible.length : 0,
      );
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((prev) =>
        visible.length > 0 ? (prev - 1 + visible.length) % visible.length : 0,
      );
      return;
    }
    if (event.key === 'Enter' && visible[boundedIndex]) {
      event.preventDefault();
      onSelect(visible[boundedIndex].id);
    }
  }

  return (
    <div
      className="ds-cmd-scrim"
      role="dialog"
      aria-modal="true"
      aria-label="Paleta de comandos"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      onKeyDown={onKeyDown}
    >
      <div className="ds-cmd-panel">
        <div className="ds-cmd-input-row">
          <Icon name="search" size={16} />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActiveIndex(0);
            }}
            placeholder="Buscar parcela, acción o vista…"
            aria-label="Buscar comando o parcela"
          />
          <kbd>Esc</kbd>
        </div>
        <ul className="ds-cmd-list" role="listbox" aria-label="Comandos">
          {visible.length === 0 ? (
            <li className="ds-cmd-empty">Sin coincidencias para "{query}".</li>
          ) : (
            visible.map((item, index) => (
              <li
                key={item.id}
                role="option"
                aria-selected={index === boundedIndex}
              >
                <button
                  type="button"
                  className={
                    index === boundedIndex
                      ? 'ds-cmd-item is-active'
                      : 'ds-cmd-item'
                  }
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => onSelect(item.id)}
                >
                  <div>
                    <span className="ds-cmd-group">{item.group}</span>
                    <strong>{item.title}</strong>
                    <small>{item.subtitle}</small>
                  </div>
                  {item.shortcut && <kbd>{item.shortcut}</kbd>}
                </button>
              </li>
            ))
          )}
        </ul>
      </div>
    </div>
  );
}
