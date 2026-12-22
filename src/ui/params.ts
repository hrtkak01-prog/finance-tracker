import { useState } from 'react';

/** Route params can arrive as a string or a list of strings; take the first string. */
export function p1(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}


/**
 * A tab that starts from a `?tab=` link and follows later links, while still letting the person tap between tabs.
 * Uses the "adjust state while rendering" pattern, so there is no extra render pass from an effect.
 */
export function useTabParam<T extends string>(param: string | string[] | undefined, valid: readonly T[], initial: T): [T, (t: T) => void] {
  const value = p1(param);
  const [tab, setTab] = useState<T>(valid.includes(value as T) ? (value as T) : initial);
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    setSeen(value);
    if (valid.includes(value as T)) setTab(value as T);
  }
  return [tab, setTab];
}
