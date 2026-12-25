# ClickProof

**The free, open-source Maze. Send a link, see where people click.**

Load a screenshot of your page, write a task like *"Start your first free project"*, and send people a link. They
answer on their own phone or computer, with no account. You see every first click on top of your screenshot, who found
the right spot, who gave up and how long it took. You host it yourself, so the data stays with you.

![ClickProof home screen: "Can people find where to start?" with a Set up my test button](docs/img/home-server.png)

## What you can test

| Test | What testers do | What you learn |
| --- | --- | --- |
| **First click** | Read a task, then click once on your page (or say "I can't find it") | Whether people can find where to start |
| **Five seconds** | See your page for five seconds, then answer one question from memory | What sticks after a quick look |
| **Preference** | See two versions in random order and pick one | Which version people prefer |

First-click and five-second tests can compare two versions, A and B. Any test can end with a short follow-up question,
like *"Why did you click there?"*. Results can be downloaded as CSV.

## Run it

You need [Docker](https://docs.docker.com/get-docker/).

```sh
git clone https://github.com/NotMe22221/ClickProof.git
cd ClickProof
docker compose up -d
```

Open <http://localhost:3000>. Studies and screenshots are kept in a Docker volume, so they survive restarts and updates.

To let people outside your network take part, put it on a server with HTTPS and set a publish code, so strangers can't
publish on it. [docs/SELF_HOSTING.md](docs/SELF_HOSTING.md) covers that, plus settings, backups and updates.

**Without Docker** (Node.js 22.18 or newer):

```sh
npm ci
npm run build
npm start
```

## How to use it

1. **Set up.** Pick a kind of test, load your screenshot and write the task. For a first-click test, drag a box over
   the right spot. Testers never see it.
2. **Publish.** You get two links:
   - the **tester link**, to send to people;
   - the **founder link**, which opens your results. Keep it secret and save it: there are no accounts, so it can't be
     recovered.
3. **Watch the results.** New answers appear by themselves. You can remove a single answer, such as your own trial run.
4. **Finish.** *Close study* stops new answers. *Delete study for good* removes the study, its screenshots and every
   answer from the server.

### On one laptop, without a server

ClickProof also works as a plain website with no server at all: you hand one device from person to person, and nothing
leaves the browser. Try it at <https://clickproof-seven.vercel.app>, or host the `dist/` folder from `npm run build`
anywhere. Sharing links needs the server.

## Reading the numbers

- **Hits** are clicks inside your box, out of everyone who answered, including those who gave up.
- **Median time** is the middle time over all clicks. Give-ups are left out.
- **Clicks are not sales.** A hit shows that someone found where to start. It doesn't predict signups or revenue.
- With five testers, treat results as clues, not proof. ClickProof never declares an A/B "winner".

[docs/HOW_IT_MEASURES.md](docs/HOW_IT_MEASURES.md) explains how clicks line up on every screen size.

## Privacy and security

- Testers give no name or email. The server stores their answer, how long it took and when it arrived. It does not
  store IP addresses; it keeps scrambled ones in memory for up to about an hour to slow down abuse.
- A tester's page is never told the target, whether they hit it, other people's answers or the founder link.
- Founder links hold a long random key. The server stores only a hash of it, and the key sits after the `#`, which
  browsers don't send in web requests.
- Uploads are checked by their contents: PNG, JPEG or WebP only, with a size limit.
- Anyone who has the tester link can answer, and someone determined can answer more than once. Don't publish
  screenshots you wouldn't show to the people you send the link to.

Found a problem? See [SECURITY.md](SECURITY.md).

## Known limits

- No accounts or teams: whoever has the founder link controls the study.
- Tests use screenshots, not clickable prototypes, and ClickProof doesn't find testers for you.
- Tested in Chromium, including simulated phones. **Not yet tested** in Safari, in Firefox or on real phones.
- One server process with one SQLite file. That suits a team, not a large public service.

## Contributing

Issues and pull requests are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) has the setup steps.

## Credits and license

[MIT](LICENSE), Copyright (c) 2026 Karthik Uppala.

Built with [React](https://react.dev/), [Vite](https://vite.dev/) (started from its official React + TypeScript
template), [TypeScript](https://www.typescriptlang.org/), [Vitest](https://vitest.dev/),
[Testing Library](https://testing-library.com/), [jsdom](https://github.com/jsdom/jsdom) and
[oxlint](https://oxc.rs/). The server uses only what comes with [Node.js](https://nodejs.org/).

Much of the code, tests and documentation was written with Claude (Anthropic). [AI_USE_LOG.md](AI_USE_LOG.md) says
what. ClickProof began at the Syntax Hacks 2026 hackathon; that material is in [docs/HACKATHON.md](docs/HACKATHON.md).

ClickProof is not connected to Maze, which is a product of its own company.
