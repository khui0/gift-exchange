# AGENTS.md

This is a gift exchange matching platform build on SvelteKit. `src` holds the source code for the site. `static` holds static assets such as favicons or Open Graph images. `tests` holds tests. The database is handled via Drizzle and Postgres.

## 1. Think before coding

- Ask when ambiguity materially affects scope, behavior, or the user's intent. Otherwise, follow existing conventions and state consequential assumptions.
- Explain tradeoffs when multiple approaches would materially change the result.
- Suggest a simpler approach when it would better serve the request.

## 2. Simplicity first

- Implement only what the task requires.
- Keep single-use code direct; avoid speculative abstractions and configuration.
- Add error handling for scenarios that can actually occur.

## 3. Surgical changes

- Keep every changed line tied to the user's request. Leave unrelated code, comments, and formatting alone.
- Match the existing style.
- Remove imports, variables, and functions made unused by your changes. Mention unrelated dead code without deleting it.

## 4. Goal-driven execution

- Define observable success criteria before implementing. For multi-step tasks, state a brief plan with a verification check for each step.
- For validation changes, test invalid inputs. For bug fixes, reproduce the failure with a test when practical. For refactors, verify behavior before and after.
- Use npm and select checks appropriate to the change from `package.json`: `npm run check`, `npm test`, `npm run lint`, and `npm run build`.
- Format only changed files. `npm run format` rewrites the whole project.
- Report which checks ran and any failures or checks you could not run.

## 5. Guidelines

- Treat questions and design discussions as requests for analysis, not authorization to implement.
- Edit documentation, including `README.md` and `AGENTS.md`, only when the user explicitly requests or approves it. An explicit request already supplies approval.
- Use Tailwind CSS classes whenever possible in place of vanilla CSS.
- Use TypeScript where supported in place of plain JavaScript.
- Do not make changes to any writing on the site unless the user asks.

Do not create commits unless the user asks. When authorized, use Conventional Commits messages, such as `feat: allow provided config object to extend other configs`.

## 6. Svelte workflow

- For Svelte or SvelteKit questions and implementation work, use the Svelte MCP server's `list-sections` tool to find relevant documentation, then fetch the sections needed for the task with `get-documentation`. Use the section descriptions and `use_cases` to select them. Reuse documentation already retrieved unless the task requires additional sections.
- Run `svelte-autofixer` on each changed Svelte component or module, including code written to project files. Fix applicable findings and rerun after corrections. Explain any remaining findings that cannot be resolved within scope.
- MCP analysis supplements repository checks. If a required tool is unavailable, report that limitation and run the available checks.
- Generate Playground links with `playground-link` only when explicitly requested for standalone examples. Do not use it for code written to project files.

## 7. Testing

- Add or update tests when they protect meaningful behavior affected by the change. Prefer extending existing coverage over duplicating it.
- Base expected results on requirements and established application rules. Clarify material ambiguity before encoding a new rule.
- Assert observable outcomes through public interfaces. Avoid private state, source-code parsing, and assertions that repeat the implementation.
- For UI behavior, render components and interact with real controls. Mock external dependencies rather than Svelte reactivity or internal application helpers.
- For database behavior, use the existing PostgreSQL fixtures and real migrations. Isolate test data and clean up resources created by the tests.
- Keep tests repeatable. Prefer controlled responses and events over arbitrary sleeps.
- Investigate failures before changing code or expectations. Correct faulty tests when justified; do not weaken assertions or skip coverage merely to make checks pass.
