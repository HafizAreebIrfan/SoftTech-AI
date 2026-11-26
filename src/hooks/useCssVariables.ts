import { useCallback } from "react";

export function useCssVariables<T extends HTMLElement>(variables: Record<`--${string}`, string | undefined>) {
  const serialized = JSON.stringify(variables);
  return useCallback((element: T | null) => {
    if (!element) return;
    const values = JSON.parse(serialized) as Record<string, string | undefined>;
    for (const [name, value] of Object.entries(values)) {
      if (value === undefined) element.style.removeProperty(name);
      else element.style.setProperty(name, value);
    }
    return () => { for (const name of Object.keys(values)) element.style.removeProperty(name); };
  }, [serialized]);
}
