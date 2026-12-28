import type { IconData } from "@claymo/core";

export interface IconMatch {
  word: string;
  data: IconData;
}

/** Icon concepts for a query. The word list and the icons load on first use. */
export async function findIcons(query: string, limit: number): Promise<IconMatch[]> {
  const { resolveIcon, searchIcons } = await import("@claymo/iconify");
  return searchIcons(query, limit).map(({ name }) => ({ word: name, data: resolveIcon(name)! }));
}
