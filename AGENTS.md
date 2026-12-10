# AGENTS.md — study-buddy

Gemeinsame Doktrin: `~/agentic-resources/AGENTS.md` (Skills, Workflows, Goals) und
`~/AGENTS.md` (Worktrees, Hooks, Commits, Push-Freigabe). Repo-Spezifika stehen in
`repo.yaml` (`main_branch`, `verify:`, `land:`, `deps:`). Hier nur, was davon abweicht
oder nur hier gilt.

## Repo-Besonderheiten

- Öffentliches Repo. Studienmaterial (Hefte, Vorgaben, gebaute Pakete, Screenshots mit
  Originalinhalt) ist urheberrechtlich geschützt und wird nie eingecheckt, auch nicht als
  `.studybuddy.zip`. Beim Eigner liegen Quelle und gebaute Pakete auf F:
  (`/mnt/f/study-buddy-content`, Pakete unter `_built/`), auf anderen Rechnern gilt `_built/`
  im Repo-Ordner; `STUDY_BUDDY_DATA` überschreibt beides (`src/server/data-root.ts`). Tests nutzen nur selbst geschriebene Fixtures
  unter `tests/fixtures/`. `node scripts/check-no-content.mjs` prüft das (Teil von
  `npm run verify`, Health `G-STUDY01`).
- Das Remote ist ein SHA-256-Repository. Ein frisches Hilfs-Repo für Pushes braucht
  `git init --object-format=sha256`.
- Neue Lernpakete verarbeiten: Skill `.agents/skills/study-package/SKILL.md`.
- Verifikation: `npm run verify` (siehe `repo.yaml`).
- Abschluss: im Worktree `python3 ~/scripts/agent-workspace.py land` (`land: ff`).
- Skills: `.agents/skills/` enthält unversionierte Links auf `~/agentic-resources/{core,lifecycle}`
  (`python3 ~/scripts/agent-resources.py link-consumers`) und den versionierten
  Repo-Skill `study-package`.
- Fremde Rechner (Klon ohne `~/scripts` und `~/AGENTS.md`): Worktree-, Lock- und `land`-Regeln
  gelten dort nicht. Direkt im Klon arbeiten, vor jedem Commit `npm run verify`; Lernpakete
  nach dem Skill `study-package` bauen und per `npm run package` austauschen.
