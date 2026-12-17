/**
 * @module sidepanel/components/shared/SelectionChips
 * @description Renders selected items as removable chips. It is the display half of a
 * multi-select, and can show a pending change on each chip.
 *
 * @remarks
 * - Generic over the item type. `getKey` and `getLabel` project each item.
 * - `getState` marks a chip `added`, `removed` or `missing`. Each state has its own glyph or
 *   stroke as well as its tone, and a visually hidden word, so none rests on colour alone. A
 *   `removed` chip trades its remove button for a visible **Put back** (`onRestore`).
 * - A `missing` chip's alert mark carries its reason (`getReason`) in a `ReasonMark`, reachable
 *   by hover, focus and tap, and read as its description.
 * - Remove and Put back have a 24px minimum hit area.
 *
 * @see docs/components.md
 */
import Icon from './Icon';
import ReasonMark from './ReasonMark';

/** A chip's pending change: none, newly added, staged for removal, or not found. */
export type ChipState = 'unchanged' | 'added' | 'removed' | 'missing';

interface SelectionChipsProps<T> {
  /** Selected items to render as chips. */
  items: T[];
  /** Stable React key for an item. */
  getKey: (item: T) => string;
  /** Visible chip label for an item. */
  getLabel: (item: T) => string;
  /** Called to remove a single item (its × button). */
  onRemove: (item: T) => void;
  /** Optional "Clear all" handler; the link shows only when >1 item is selected. */
  onClearAll?: () => void;
  /** Placeholder text shown when there are no items. */
  emptyMessage?: string;
  /** Each item's pending change. Omitted: every chip is `unchanged`. */
  getState?: (item: T) => ChipState;
  /** Put a `removed` item back. Omitted: a removed chip has no button. */
  onRestore?: (item: T) => void;
  /** Why a `missing` item is missing, shown on its alert mark. Omitted: the mark alone. */
  getReason?: (item: T) => string | undefined;
  className?: string;
}

const CHIP: Record<ChipState, string> = {
  unchanged: 'bg-primary-light text-primary-text border-primary-highlight',
  added: 'bg-success-light text-success-text border-success',
  removed: 'bg-white text-neutral-600 border-dashed border-neutral-300',
  missing: 'bg-danger-light text-danger-text border-danger',
};

/** The visually hidden word that says a chip's state. */
const STATE_WORD: Record<ChipState, string | null> = {
  unchanged: null,
  added: 'added',
  removed: 'removed',
  missing: 'not found',
};

const LEAD: Record<ChipState, 'plus' | 'alert' | null> = {
  unchanged: null,
  added: 'plus',
  removed: null,
  missing: 'alert',
};

/**
 * Selected items as removable chips.
 *
 * @example
 * ```tsx
 * <SelectionChips
 *   items={selectedGroups}
 *   getKey={(g) => g.id}
 *   getLabel={(g) => g.name}
 *   onRemove={(g) => removeGroup(g.id)}
 *   onClearAll={() => clearAllGroups()}
 *   emptyMessage="No groups selected"
 * />
 * ```
 */
function SelectionChips<T>({
  items,
  getKey,
  getLabel,
  onRemove,
  onClearAll,
  emptyMessage = 'No items selected',
  getState,
  onRestore,
  getReason,
  className = '',
}: SelectionChipsProps<T>) {
  if (items.length === 0) {
    return (
      <div className={`text-sm text-neutral-500 italic py-2 ${className}`}>{emptyMessage}</div>
    );
  }

  return (
    <div className={`space-y-2 ${className}`}>
      <div className="flex flex-wrap gap-2">
        {items.map((item) => {
          const state = getState?.(item) ?? 'unchanged';
          const label = getLabel(item);
          const lead = LEAD[state];
          const word = STATE_WORD[state];
          const reason = state === 'missing' ? getReason?.(item) : undefined;
          return (
            <div
              key={getKey(item)}
              data-state={state}
              className={`inline-flex min-w-0 max-w-full items-center gap-1 py-1 ps-3 pe-1 rounded-full text-sm font-medium border ${CHIP[state]}`}
            >
              {lead &&
                (reason ? (
                  <ReasonMark tone="plain" glyph={false} reason={reason}>
                    <Icon type={lead} size="xs" className="shrink-0" />
                    <span className="sr-only">Not found</span>
                  </ReasonMark>
                ) : (
                  <Icon type={lead} size="xs" className="shrink-0" />
                ))}
              <span
                className={`min-w-0 max-w-[200px] truncate ${state === 'removed' ? 'line-through' : ''}`}
                title={label}
              >
                {label}
              </span>
              {word && !reason && <span className="sr-only">{`, ${word}`}</span>}
              {state === 'removed' ? (
                onRestore && (
                  <button
                    type="button"
                    onClick={() => onRestore(item)}
                    className="inline-flex min-h-6 shrink-0 items-center rounded-full px-2 text-xs font-semibold text-primary-text hover:bg-neutral-100 transition-colors focus:outline-2 focus:outline-offset-1 focus:outline-primary"
                    aria-label={`Put back ${label}`}
                  >
                    Put back
                  </button>
                )
              ) : (
                <button
                  type="button"
                  onClick={() => onRemove(item)}
                  className="inline-flex min-h-6 min-w-6 shrink-0 items-center justify-center rounded-full hover:bg-primary-highlight transition-colors focus:outline-2 focus:outline-offset-1 focus:outline-primary"
                  aria-label={`Remove ${label}`}
                  title={`Remove ${label}`}
                >
                  <Icon type="close" size="sm" className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          );
        })}
      </div>

      {onClearAll && items.length > 1 && (
        <button
          type="button"
          onClick={onClearAll}
          className="text-xs text-neutral-500 hover:text-neutral-700 transition-colors"
        >
          Clear all
        </button>
      )}
    </div>
  );
}

export default SelectionChips;
