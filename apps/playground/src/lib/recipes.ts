import {
  frameworks,
  getRecipe,
  listRecipes,
  type Framework,
  type Recipe,
} from "@claymo/core/reference";
import { recipeHref } from "./nav";

export interface SiteRecipe extends Omit<Recipe, "framework" | "file" | "source"> {
  href: string;
  /** One complete file per framework that has the recipe, in site order. */
  files: { framework: Framework; source: string }[];
}

/** Every recipe once, with the frameworks it exists for. */
export const recipes: SiteRecipe[] = (() => {
  const found = new Map<string, SiteRecipe>();
  for (const framework of frameworks) {
    for (const summary of listRecipes(framework)) {
      const recipe = found.get(summary.name) ?? {
        ...summary,
        href: recipeHref(summary.name),
        files: [],
      };
      recipe.files.push({ framework, source: getRecipe(framework, summary.name).source });
      found.set(summary.name, recipe);
    }
  }
  return [...found.values()];
})();
