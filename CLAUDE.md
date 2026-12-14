## Knowledge Vault

A `MerakiVault` vault is registered for this project at `C:\projects\MERAKI\MerakiVault` (Karpathy-style LLM Wiki, Obsidian-compatible, shared with the sibling Agendadita project). The `vault-keeper` skill (claude-pro-skills) handles read/write rules — see its SKILL.md for the auto-update triggers and the vault's own `CLAUDE.md` for schema rules. The `~/.claude/projects/<cwd-mangled>/memory/` files remain session-level scratch (per-conversation feedback) — distinct from the vault's persistent, cross-linked knowledge layer.

## Deploy

- Cloud Functions **siempre por nombre** (`firebase deploy --only functions:a,b`): un deploy general desde `main` borra las de `feature/discount-code`, vivas en producción (playbook `merakiaca-functions-deploy-by-name` del vault).
- Ningún deploy sin que Samuel apruebe en local el cambio de ese ticket (`.claude/skills/ship-ticket`).
