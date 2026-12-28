# @claymo/mcp

Read-only stdio MCP server for Claymo. It finds components for a need, returns exact props, guidance and examples for Astro, Svelte or Solid, and reviews the code an agent wrote.

## Install

Requires Node 22.12+. Run it in the project directory so it can detect the framework.

```sh
claude mcp add claymo -- npx -y @claymo/mcp   # Claude Code
codex mcp add claymo -- npx -y @claymo/mcp    # Codex
```

Cursor, Claude Desktop and other clients that use `mcpServers`:

```json
{ "mcpServers": { "claymo": { "command": "npx", "args": ["-y", "@claymo/mcp"] } } }
```

Append `--framework astro|svelte|solid` when a project uses more than one.

## Tools

- Find: `find_components`, `list_recipes`, `get_recipe`, `list_components`
- Build: `get_components`, `get_design_principles`, `find_icon`
- Review: `review_usage`
- Install Claymo in a project: `list_themes`, `get_setup`

It also serves `claymo://principles` and `claymo://component/{framework}/{name}` as resources, and the prompts `build_ui` and `review_ui`.

See the [MCP guide](https://claymo.neocyb.org/docs/mcp/) for VS Code and opencode, tool arguments, what the review checks, and a worked example.
