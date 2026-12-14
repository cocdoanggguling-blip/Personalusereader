import { useCallback, useEffect, useRef, useState } from 'react';
import { getFilterSuggestions } from '@plugins/pluginManager';
import { FilterOption } from '@plugins/types/filterTypes';

const DEBOUNCE_MS = 250;
const MIN_QUERY_LENGTH = 2;
const REQUEST_TIMEOUT_MS = 5000;
const MAX_BACKOFF_MS = 8000;
const MAX_CACHED_QUERIES = 200;
const SUGGESTION_LIMIT = 6;
const LOCAL_SUGGESTION_LIMIT = 5;

/** Matches that start with the query come first. */
const matchFilterOptions = (
  options: readonly FilterOption[],
  query: string,
): FilterOption[] => {
  const needle = query.toLowerCase();
  const starts: FilterOption[] = [];
  const contains: FilterOption[] = [];
  for (const option of options) {
    const at = option.label.toLowerCase().indexOf(needle);
    if (at === 0) starts.push(option);
    else if (at > 0) contains.push(option);
    if (starts.length === LOCAL_SUGGESTION_LIMIT) break;
  }
  return starts.concat(contains).slice(0, LOCAL_SUGGESTION_LIMIT);
};

// Session cache of suggestions so re-typed queries don't refetch.
const suggestionsCache = new Map<string, FilterOption[]>();

const cacheKey = (pluginId: string, filterKey: string, query: string) =>
  `${pluginId}\u0000${filterKey}\u0000${query}`;

const setCached = (key: string, value: FilterOption[]) => {
  // Re-insert so a re-set key moves to the end of the eviction order.
  suggestionsCache.delete(key);
  suggestionsCache.set(key, value);
  if (suggestionsCache.size > MAX_CACHED_QUERIES) {
    const oldest = suggestionsCache.keys().next().value;
    if (oldest !== undefined) {
      suggestionsCache.delete(oldest);
    }
  }
};

const clearFilterSuggestionsCache = () => suggestionsCache.clear();

const withTimeout = <T>(promise: Promise<T>, ms: number): Promise<T> =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms);
    promise.then(
      value => {
        clearTimeout(timer);
        resolve(value);
      },
      error => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });

export interface FilterSuggestionsResult {
  suggestions: FilterOption[];
  isVisible: boolean;
  isLoading: boolean;
  dismiss: () => void;
  onFocus: () => void;
  onBlur: () => void;
  onEdit: () => void;
  select: (option: FilterOption) => void;
}

interface ResolvedSuggestions {
  key: string;
  suggestions: FilterOption[];
}

// Superseded responses are dropped; repeated failures back off, then degrade to
// plain free text.
export const useFilterSuggestions = (
  pluginId: string,
  filterKey: string,
  query: string,
  onSelect: (option: FilterOption) => void,
  options?: readonly FilterOption[],
): FilterSuggestionsResult => {
  const [resolved, setResolved] = useState<ResolvedSuggestions>({
    key: '',
    suggestions: [],
  });
  const [isFocused, setIsFocused] = useState(false);
  // A pick or an outside dismissal closes the list without blurring the input,
  // so only an edit reopens it.
  const [isSuppressed, setIsSuppressed] = useState(false);
  const dismiss = useCallback(() => setIsSuppressed(true), []);

  // Guards against stale responses touching state.
  const requestIdRef = useRef(0);
  // Consecutive failures; drives the backoff delay.
  const failuresRef = useRef(0);

  const trimmedQuery = query.trim();
  const isLocal = !!options;
  const isActive = trimmedQuery.length >= (isLocal ? 1 : MIN_QUERY_LENGTH);
  const key = cacheKey(pluginId, filterKey, trimmedQuery);

  // Backoff is per target; a different plugin/filter starts fresh.
  useEffect(() => {
    failuresRef.current = 0;
  }, [pluginId, filterKey]);

  useEffect(() => {
    const requestId = ++requestIdRef.current;
    if (isLocal || trimmedQuery.length < MIN_QUERY_LENGTH) {
      return;
    }
    // The cache is read during render, so a hit means nothing to fetch.
    if (suggestionsCache.has(key)) {
      return;
    }

    const delay = Math.min(
      DEBOUNCE_MS * 2 ** failuresRef.current,
      MAX_BACKOFF_MS,
    );

    const timer = setTimeout(() => {
      void (async () => {
        if (requestId !== requestIdRef.current) {
          return;
        }
        try {
          const result = await withTimeout(
            getFilterSuggestions(pluginId, filterKey, trimmedQuery),
            REQUEST_TIMEOUT_MS,
          );
          if (requestId !== requestIdRef.current) {
            return;
          }
          failuresRef.current = 0;
          const limited = result.slice(0, SUGGESTION_LIMIT);
          setCached(key, limited);
          setResolved({ key, suggestions: limited });
        } catch {
          if (requestId !== requestIdRef.current) {
            return;
          }
          failuresRef.current += 1;
          setResolved({ key, suggestions: [] });
        }
      })();
    }, delay);

    return () => clearTimeout(timer);
  }, [pluginId, filterKey, isLocal, key, trimmedQuery]);

  const cached = isActive ? suggestionsCache.get(key) : undefined;
  const isCurrent = resolved.key === key;
  const suggestions = !isActive
    ? []
    : options
      ? matchFilterOptions(options, trimmedQuery)
      : isCurrent
        ? resolved.suggestions
        : (cached ?? []);

  return {
    suggestions,
    isVisible: isFocused && !isSuppressed && suggestions.length > 0,
    isLoading: isActive && !isLocal && !isCurrent && !cached,
    dismiss,
    onFocus: () => {
      setIsFocused(true);
      setIsSuppressed(false);
    },
    onBlur: () => setIsFocused(false),
    onEdit: () => setIsSuppressed(false),
    select: option => {
      onSelect(option);
      setIsSuppressed(true);
    },
  };
};

export { clearFilterSuggestionsCache };

export default useFilterSuggestions;
