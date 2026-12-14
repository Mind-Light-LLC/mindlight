# Use Your Own AI (or Turn AI Off)

Open **`Settings > Phil`** inside any Mind Light workspace to pick how AI works for your organization.

## Mode 1: Managed Phil (Default on Cloud)

Mind Light runs Phil for you with citations back to your workspace records.

## Mode 2: Bring Your Own Claude or OpenAI Key

Want to use your organization's own Anthropic, OpenAI, or OpenRouter account inside Mind Light's chat?

1. Open **`Settings > Phil > Workspace AI engine`**.
2. Choose **Bring Your Own Key (Claude / OpenAI)**.
3. Paste your API key and save.

Your key is stored only in your own browser (`localStorage`), never saved to Mind Light's database, and is blocked automatically if your workspace enables HIPAA / survivor-confidentiality mode.

## Mode 3: Connect Claude Code, Cursor, or Codex (MCP)

If you already work in Claude Code, Cursor, Claude Desktop, or Codex, you can hide Mind Light's built-in chat and connect your own agent directly to your governed record over MCP.

1. Open **`Settings > Phil`** and mint a **Read & Stage** key (`mlk_phil_...`).
2. Run one command in your terminal:

```bash
claude mcp add --transport http mindlight https://mindlight.studio/mcp \
  --header "Authorization: Bearer mlk_phil_YOUR_KEY"
```

Or add this to `.cursor/mcp.json` or `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "mindlight": {
      "url": "https://mindlight.studio/mcp",
      "headers": {
        "Authorization": "Bearer mlk_phil_YOUR_KEY"
      }
    }
  }
}
```

Every change your agent proposes lands in **`Waiting on you`** for a named human on your team to review and approve.

## Mode 4: Plain Mode (No AI)

Toggle **Plain Mode** on in `Settings > Phil` (or set `PHIL_MODE=off` and `VITE_PHIL_MODE=off` when self-hosting). The chat bar disappears completely, zero calls go to any AI provider, and every grant, fund, CSV, compliance, and export tool keeps working normally.
