# Local LLM UI

A chat app for models that run on your own computer. It streams replies, shows the model's thinking, searches the web,
works on your code with a coding agent, and creates PDF, Word, Excel and PowerPoint files. It runs in the browser or
as an Electron desktop app, with [Ollama](https://ollama.com), [LM Studio](https://lmstudio.ai),
[llama.cpp](https://github.com/ggml-org/llama.cpp) or [Strata](https://github.com/Niko1221/Strata).

Chats are stored in your browser (IndexedDB). The app goes online for web searches and model downloads. The
icons next to search results are loaded from Google, which therefore sees the sites' domain names. Commands you let the
agent run, and web content shown in replies or previews, can use the network too.

## Features

- **Chat:** thinking view with adjustable levels, images for vision models, file attachments (PDF, text and code),
  editing and regenerating messages, automatic titles, and messages you can queue while a reply is still running.
- **Coding agent:** reads, searches and edits files in one folder you choose, and runs shell commands. You pick how much
  it may do on its own ([modes](#coding-agent)).
- **Web search:** DuckDuckGo (no key) or your own SearXNG. Answers cite their sources.
- **Files:** ask for a PDF, DOCX, XLSX or PPTX and get a preview and a download. HTML and SVG are previewed too.
- **Models:** all running backends in one picker; download Ollama models by name or straight from Hugging Face.
- **Reuse:** saved prompts (type `/` in the message box), parameter presets, and export and import of all chats.

## Getting started

You need Node.js 22.12 or newer and at least one of the [backends](#backends) running.

```sh
npm install
npm run dev        # http://localhost:5173
npm start          # production build + preview server
npm run desktop    # Electron app (builds first)
```

Optional: install LibreOffice (`soffice`) for better PDF output and PPTX previews. Without it the app uses its built-in
PDF renderer.

## Backends

Running backends are found automatically, including ones started after the app: it looks again when you return to its
window. With more than one, the model picker groups models by backend.

| Backend                    | Port  | Notes                                                                     |
| -------------------------- | ----- | ------------------------------------------------------------------------- |
| Ollama                     | 11434 | Models can be downloaded, created, copied and deleted on the Models page. |
| LM Studio                  | 1234  | Start its local server first.                                             |
| llama.cpp (`llama-server`) | 8080  | Example: `llama-server -m model.gguf --port 8080`                         |
| Strata                     | 8090  | Strata's own default is 8080, so set it up with `--port 8090`.            |

The Ollama address can be changed in the app's settings; the other ports are in `shared/constants.ts`.

- **Context size:** llama-server and Strata serve one model with the context size they were started with. The app reads
  the real size from `/props`, and the chat's "Context window" setting has no effect on them. For Ollama, set it in the
  chat settings; the default is 8192 tokens, and agent chats use at least 16384.
- **Thinking:** the menu shows the levels the model's chat template supports, or on/off. If the template uses earlier
  reasoning, the app sends it back, so the model keeps its train of thought between steps.
- **Start Strata from the app:** the Models page has a Start/Stop button when the start script exists. The default is
  `~/Desktop/Projects/Strata/start-qwen4.sh`; set the `STRATA_START` environment variable to use another one. A Strata
  started by the app stops when the app closes.

## Coding agent

Turn on agent mode in the message box, choose a project folder, and pick a mode:

| Mode  | Files                    | Commands                           |
| ----- | ------------------------ | ---------------------------------- |
| Ask   | asks before every change | asks before every command          |
| Edits | changes files on its own | asks before every command          |
| Plan  | read-only, writes a plan | not allowed                        |
| Auto  | changes files on its own | runs them, but asks for risky ones |

The file tools can't leave the chosen folder, but **shell commands run with your user's full permissions**, so be careful
with Auto mode. Long runs shorten old tool output to stay within the context size, and a run stops by itself when the
model keeps repeating the same step.

## Keyboard shortcuts

| Keys               | Action                                        |
| ------------------ | --------------------------------------------- |
| `Ctrl`/`Cmd` + `K` | New chat                                      |
| `Ctrl`/`Cmd` + `,` | Chat settings                                 |
| `Ctrl`/`Cmd` + `B` | Show or hide the sidebar                      |
| `Esc`              | Close the full-screen preview or the settings |

## Scripts

| Script                    | What it does                                                 |
| ------------------------- | ------------------------------------------------------------ |
| `npm run check`           | typecheck + lint + tests + format check (run before commits) |
| `npm test` / `test:watch` | Vitest unit tests                                            |
| `npm run lint`            | oxlint                                                       |
| `npm run format`          | Prettier (`format:check` to verify only)                     |
| `npm run typecheck`       | `tsc --noEmit`                                               |

## Architecture

```
shared/     Code used by both the browser and the Node side: constants, tool names, Strata status, shell-command guard.
server/     Vite middleware that acts as the local backend (no separate process):
              agent/    sandboxed file + shell tools for the coding agent   (/api/agent/*)
              web/      DuckDuckGo/SearXNG search and page fetch, SSRF-guarded (/api/web/*)
              convert/  DOCX/PPTX -> PDF via LibreOffice                    (/api/convert/*)
              strata/   starts and stops the local Strata server            (/api/strata/*)
              http.ts   shared helpers: JSON/body reading, loopback check, plugin wrapper
electron/   Desktop shell (main process + preload). Serves the built app and exposes a native folder picker.
src/
  app/        App-wide hooks: theme, keyboard shortcuts, finding backends started after the app
  stores/     Zustand state: chats (chatStore), settings, message queue, Strata, preview pane, lightbox, composer inbox
  services/   I/O boundaries: model backends (ollama.ts routes to it or to the OpenAI-compatible clients built by
              openaiCompat.ts: lmstudio, llamacpp, strata), agent/web/convert/strata API clients, IndexedDB, persistence
  features/
    chat/     One assistant turn: request building, web context, streaming, summarising, auto-title (no Zustand
              dependency; talks to the app through the ChatHost interface in host.ts)
    agent/    Tool schemas, approval policy, tool-call recovery from text, history compaction, the tool-run loop,
              repeated-step detection
    artifacts/ Collects previewable/downloadable outputs of a chat
  lib/        Pure helpers; lib/docs builds each file format (docx, pdf, pptx, xlsx, math, csv)
  components/ UI grouped by area (chat, composer, markdown, preview, sidebar, pages, overlays, common); ui/ is shadcn
  types/      Domain types and Ollama wire types
```

Dependency direction: `components → stores → features → services/lib`, with `shared/` importable from anywhere.
`features/` has no runtime dependency on the app stores; it receives a `ChatHost`, which keeps the chat logic testable without React.

## Security model

The agent can run shell commands and edit files, so the backend is deliberately strict:

- `/api/agent/*`, `/api/web/*`, `/api/convert/*` and `/api/strata/*` only answer requests addressed to a **loopback host** from a loopback
  origin (blocks LAN access and DNS rebinding). The agent and Strata endpoints additionally require an `X-Agent: 1` header.
- `/api/strata/*` can only run one fixed script, and never stops a server it did not start.
- Agent commands don't inherit the app's own Node, npm and Electron settings (`server/agent/env.ts`).
- File tools resolve every path through symlinks and refuse anything outside the chosen workspace folder.
- **Approval policy** (client, `features/agent/policy.ts`): Ask / Edits / Plan / Auto modes. Plan is read-only. Risky
  commands (`sudo`, `rm -rf /`, force-push, `curl | sh`, …) always need a human, even in Auto mode.
- Commands that would kill the app itself (`pkill`, `killall`, `kill` of its own PIDs, anything touching its port)
  are refused by both the client and the server, from the same rules in `shared/commandGuard.ts`.
- Web page fetching refuses private, loopback, link-local and CGNAT addresses and re-checks every redirect hop.

## Conventions

- Imports use the `@/` (src) and `@shared/` aliases, never deep relative paths.
- Put logic that can be pure in `lib/` or `features/` and cover it with a `*.test.ts` next to it.
- Use the in-app `Confirm` / `PromptDialog` instead of `window.confirm/prompt/alert` (Electron does not support them).
