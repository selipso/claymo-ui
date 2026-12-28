/**
 * Shiki options for Markdown and the <Code> component. Both themes keep every token, comments
 * included, at 4.5:1 or better, and `light-dark()` follows the site's mode without a script.
 */
export const codeTheme = /** @type {const} */ ({
  themes: { light: "github-light-high-contrast", dark: "github-dark-high-contrast" },
  defaultColor: "light-dark()",
});
