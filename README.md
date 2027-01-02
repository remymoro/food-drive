# food-drive

An application to run a food drive: stores, weighings, volunteer schedules and
statistics.

It is built from scratch to practise Domain-Driven Design and hexagonal
architecture, one business rule per commit.

**Status:** the rules of the food drive are written and tested, and everything is
kept in PostgreSQL. Through the API, the administrator starts, follows and closes
a food drive, and each center says which stores take part, then weighs for its own
stores. On the website, an account signs in,
arrives in its own space, which is still empty, and signs out.

To see how a food drive goes, from its creation to a corrected closure, read
[`whole-food-drive.ts`](libs/food-drive/application/src/testing/whole-food-drive.ts). The
tests play this story in memory, then on PostgreSQL with restarts on the way.

## Trying it with Docker

Docker is enough to see the whole application, with invented centers, stores and
products:

```sh
docker compose up
```

The first start takes a few minutes. Then create the administrator, once, in another terminal.
It asks for a password of at least 12 characters:

```sh
docker compose exec api npm run account -- administrator YOUR-LOGIN
```

The website is at <http://localhost:4200>. Use Chrome, Edge or Firefox: Safari refuses the
session cookie without HTTPS. After a change in the code, stop with `Ctrl+C` and start again.

`docker compose down` stops everything and keeps the data. Add `--volumes` to erase it too.

## Working on the code

It needs Node.js 24.15 or later, and npm.

```sh
npm ci
npm test
npm run lint
npm run typecheck
```

The tests that need PostgreSQL run apart. Each one creates its own database and
removes it:

```sh
docker compose up -d database
npm run test:database
```

To fill your own database with invented centers, stores and products:

```sh
export DATABASE_URL=postgresql://food_drive:food_drive@localhost:5432/food_drive
npm run db:migrate
npm run db:demo
```

To start the API on your machine, at <http://127.0.0.1:3000/api/health>:

```sh
cp .env.example .env
npm run build
npm run account -- administrator YOUR-LOGIN
npm start
```

The `account` command asks for a password of at least 12 characters. It creates the
administrator, once: no route of the API can do it. With the invented data, each center can
have its own account too, and only one:

```sh
npm run account -- center YOUR-LOGIN demo-north
```

To see the website at <http://localhost:4200>, in another terminal, while the API runs:

```sh
npm run start:web
```

It shows each change at once. Stop `docker compose up` first: both use the same address.

The tests in a real browser start their own API and their own database:

```sh
npx playwright install chromium
npm run test:browser
```

The backup test needs `pg_dump` and `pg_restore` in version 16, like the server.

## Continuous integration

Every pull request runs the import rules, the type check and the tests, starts the whole application
with Docker, blocks on high or critical advisories in production dependencies, and scans the Git
history for secrets.

## Layout

Code is organised by bounded context first, then by zone:

```
apps/api                     the program that answers requests, with NestJS
apps/web                     the website, with Angular, Tailwind CSS and daisyUI
apps/web-e2e                 the website in a real browser, with the real API
libs/food-drive/domain       business rules, no framework and no database
libs/food-drive/application  use cases and ports, tested with in-memory adapters
  preparation                create a food drive, change it, start it
  participation              which stores take part, before the start and during the food drive
  weighing                   record and cancel a weighing
  closing                    the end of a center, the closure, and what opens them again
  ports                      what the use cases ask from the outside
libs/food-drive/infrastructure  adapters that keep the food drive in PostgreSQL
libs/identity                accounts and sign-in, with the same three zones
libs/identity/web            the sign-in page, and who is signed in on this browser
libs/identity/contract       what the API answers about a session, checked with Zod on both sides
libs/directory               what the administrator keeps from one year to the next, with the same three zones
libs/shared/infrastructure   the database: Prisma schema, migrations, test databases
libs/shared/domain           the error raised when a business rule says no
libs/shared/application      the clock port, and the fixed clock used by tests
tools/demo-data               invented centers, stores and products
tools/architecture           tests that the import rules really refuse
tools/developer-machine       the image that docker compose up builds
tools/build-cache            checks that a changed website is built again
tools/glossary               business words, French to code
```

`npm run lint` refuses an import that breaks these zones.

## Data

This repository only ever contains fictitious data.

## Licence

[MIT](LICENSE)
