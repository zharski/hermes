# Hermes — Implementation Tasks

## Progress Overview

| # | Task | Status | Blocked By | File |
|---|------|--------|------------|------|
| 01 | Scaffolding verification | done | — | [task-01](task-01-scaffolding-verification.md) |
| 02a | Server foundation (config, models, health) | pending | 01 | [task-02a](task-02a-server-foundation.md) |
| 02b | Transcript endpoint | pending | 02a | [task-02b](task-02b-transcript-endpoint.md) |
| 02c | Save endpoint (Obsidian) | pending | 02a | [task-02c](task-02c-save-endpoint.md) |
| 03a | Summarization core (LLM providers + SSE) | pending | 02b | [task-03a](task-03a-summarization-core.md) |
| 03b | Chunking pipeline | pending | 03a | [task-03b](task-03b-summarization-chunking.md) |
| 04 | Extension messaging (content script + SW) | pending | — | [task-04](task-04-extension-messaging.md) |
| 05 | Side panel React app | pending | 04 | [task-05](task-05-side-panel.md) |
| 06 | Options/settings page | pending | 04 | [task-06](task-06-options-page.md) |
| 07 | Docker setup | pending | 03b | [task-07](task-07-docker.md) |
| 08 | Integration testing & polish | pending | 05, 06, 07, 02c | [task-08](task-08-integration-testing.md) |

## Dependency Graph

```
task-01: Scaffolding Verification
└── task-02a: Server Foundation (Config + Models + Health)
    ├── task-02b: Transcript Endpoint
    │   └── task-03a: Summarization Core (OpenAI + Gemini + SSE)
    │       └── task-03b: Chunking Pipeline
    │           └── task-07: Docker Setup ─────────────────┐
    └── task-02c: Save Endpoint ───────────────────────────┤
                                                           │
task-04: Extension Messaging (Content Script + SW)         │
├── task-05: Side Panel React App ─────────────────────────┤
└── task-06: Options Page ─────────────────────────────────┤
                                                           │
                                              task-08: Integration Testing
```

**Note:** Task 04 (extension messaging) can start in parallel with server tasks (Task 02a onwards). The two tracks converge at Task 08 (integration testing).

## Task File Format

Each task file uses YAML frontmatter with:
- `id` — unique task identifier
- `status` — `pending`, `in_progress`, or `done`
- `blocked_by` / `blocks` — dependency tracking
- `packages_required` — pip/npm packages needing user approval
- `files` — files to create/modify

Each task file contains: Objective, Prerequisites, Dependencies, Implementation Steps (with code patterns), Files Reference, Verification commands, Success Criteria, and Notes for Agent.

## How to Use

1. Pick the next unblocked task (status: `pending`, all `blocked_by` tasks are `done`)
2. Open the task file and read it fully
3. Request user approval for any packages listed in `packages_required`
4. Follow the implementation steps in order
5. Run the verification commands
6. Check all success criteria
7. Update the task's `status` to `done` in both the task file and this index
