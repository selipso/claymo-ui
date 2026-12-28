import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { frameworks, listComponents } from "../reference/index.js";
import recipes from "../reference/recipes/index.json" with { type: "json" };

test("recipe names are unique and searchable", () => {
  const names = new Set<string>();
  assert.ok(recipes.length);
  for (const { name, keywords } of recipes) {
    assert.match(name, /^[a-z]+(?:-[a-z]+)*$/);
    assert.ok(!names.has(name), `Duplicate recipe: ${name}`);
    names.add(name);
    assert.ok(keywords.length && keywords.every((word) => word.trim()), name);
  }
});

for (const framework of frameworks) {
  test(`${framework} recipe imports match the catalog`, () => {
    const available = new Set<string>(listComponents(framework));
    for (const { files, components } of recipes) {
      const file = files[framework];
      const source = readFileSync(new URL(`../reference/recipes/${file}`, import.meta.url), "utf8");
      const imports = [
        ...source.matchAll(/import\s*\{([^}]+)\}\s*from\s*["']@claymo\/(astro|svelte|solid)["']/g),
      ];
      assert.ok(imports.length, file);
      const names = imports.flatMap(([, specifiers, bridge]) => {
        assert.equal(bridge, framework, file);
        return specifiers!
          .split(",")
          .map((part) => part.trim().split(/\s+as\s+/)[0]!)
          .filter(Boolean);
      });
      assert.deepEqual(names.sort(), [...components].sort(), file);
      for (const name of names) assert.ok(available.has(name), `${file}: ${name}`);
      assert.doesNotMatch(source, /#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})\b/i, file);
    }
  });
}
