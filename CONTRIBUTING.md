# Contributing to ClickProof

Thank you for helping. Small fixes can go straight to a pull request. For anything bigger, please open an issue first.

## Set up

You need [Node.js](https://nodejs.org/) 22.18 or newer.

```sh
git clone https://github.com/NotMe22221/ClickProof.git
cd ClickProof
npm ci
```

**One-laptop mode only** (no server):

```sh
npm run dev
```

**With shared links**, use two terminals:

```sh
npm run dev:server   # the API on port 3000, restarts when you change it
npm run dev:web      # the website with live reload; open the address it prints
```

Studies you make while developing are saved in `data/`, which git ignores. Delete the folder to start over.

## Before you open a pull request

```sh
npm run lint
npm test
npm run build
```

CI runs the same three, and builds the Docker image. Add a test for what you change.

## Where things are

| Folder | What is in it |
| --- | --- |
| `src/components/` | The screens. `TesterRun.tsx` is what every tester sees, with or without a server. |
| `src/lib/` | Coordinates, scoring, storage and the API client. The server uses some of these files too. |
| `server/` | The API: `app.ts` (routes), `store.ts` (database and files), `validate.ts`, `images.ts`, `rateLimit.ts`. |
| `docs/` | Self-hosting, how measuring works, and hackathon material. |

Node runs the server's TypeScript directly. So imports in `server/`, and in the `src/lib/` files it uses, need the
`.ts` ending, and TypeScript features that need compiling (such as `enum`) don't work there.

## Rules we keep

- **Never tell testers too much.** Nothing sent to a tester's page may reveal the target, hit or miss, other answers or
  the founder link. `server/app.test.ts` checks this.
- **No sample or made-up data in the app.** It starts empty. Made-up fixtures belong only in tests.
- **Collect as little as possible.** No names, emails, IP addresses, cookies or trackers.
- **Both modes keep working.** Without a server, the app must make no requests beyond its own files.
- **Everything works by touch and by keyboard.**
- The server has no npm dependencies. Please don't add one without discussing it first.
- If AI wrote a notable part of your change, say so in the pull request.

By contributing, you agree that your work is released under the [MIT license](LICENSE).
