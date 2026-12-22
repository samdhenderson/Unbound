/**
 * @module sidepanel/components/shared/FactList
 * @description A `dl` of label and value facts: label beside value in `rows`, or label over value
 * in wrapping `tiles`.
 * @see docs/components.md
 */
import React, { createContext, useContext } from 'react';

/** `rows`: label beside value, one fact a line. `tiles`: label over value, tiles that wrap. */
export type FactListLayout = 'rows' | 'tiles';

/** Props for {@link FactList}. */
export interface FactListProps {
  /** Defaults to `rows`. */
  layout?: FactListLayout;
  /** {@link Fact} elements. */
  children: React.ReactNode;
}

/** Props for {@link Fact}. */
export interface FactProps {
  label: string;
  children: React.ReactNode;
}

const listClasses: Record<FactListLayout, string> = {
  rows: 'grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-3 gap-y-2',
  tiles: 'grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-3',
};

const LABEL_CLASSES = 'text-xs font-medium text-neutral-600';

const LayoutContext = createContext<FactListLayout>('rows');

/** A list of label and value facts. */
export const FactList: React.FC<FactListProps> = ({ layout = 'rows', children }) => (
  <LayoutContext.Provider value={layout}>
    <dl className={listClasses[layout]}>{children}</dl>
  </LayoutContext.Provider>
);

/** One fact: its label and its value, laid out by the enclosing {@link FactList}. */
export const Fact: React.FC<FactProps> = ({ label, children }) => {
  const layout = useContext(LayoutContext);
  if (layout === 'tiles') {
    return (
      <div>
        <dt className={LABEL_CLASSES}>{label}</dt>
        <dd className="mt-0.5 text-sm text-neutral-900">{children}</dd>
      </div>
    );
  }
  return (
    <>
      <dt className={LABEL_CLASSES}>{label}</dt>
      <dd className="min-w-0 break-words text-sm text-neutral-900">{children}</dd>
    </>
  );
};
