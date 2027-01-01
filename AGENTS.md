# Instructions for AI agents

## Project

A food drive application built to practise DDD and hexagonal architecture.
TypeScript, Nx, Vitest, Prisma; NestJS, only in `apps/api`; Angular, only in `apps/web` and `libs/*/web`; Zod, only in `libs/*/contract`.
One commit = one rule. A pull request holds up to four rules, one commit each,
and is merged with a rebase, never a squash. The repository owner merges.
Code and repository documentation are written in English.

## Rules

- Never push to `main`, force-push or merge a pull request.
- Never add real data, secrets, internal documents or infrastructure addresses.
- Ask before adding a structural dependency or changing a security setting.
- Run `npm run lint`, `npm run typecheck` and `npm test` before opening a pull request.
- Name things with the words of `tools/glossary/glossary.ts`. A new business word
  is added there in the same pull request.

## Review guidelines

The reviewing agent only reviews: it does not write or push code.
Write review comments in simple French. Label each one `bloquant`, `important`
or `détail`, with the file, the line, the concrete risk and a suggestion.
If nothing is wrong, say so in one sentence.

Check that:

1. The announced rule is tested, including edge cases, and the test would fail
   without the code.
2. The domain depends on nothing: no framework, no database, no system clock.
3. The application zone depends neither on infrastructure nor on the API.
4. Each commit does one thing, with no code added "for later".
5. Access rights and incoming identifiers are checked; new dependencies are
   justified.
6. There is no real data, secret or internal document.
