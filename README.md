# 🎅 Secret Santa – Private Christmas Draw

A virtual Christmas bowl holding five folded paper slips. The five participants take turns on the same laptop to find out, privately, who they are buying a gift for. **Nobody, not even the organiser, can see who picked whom through the app.**

Participants (preloaded, nothing to type): **Vinuk, Sanuthi, Ushara, Hashini, Saarya**.

Built with React, TypeScript, Tailwind CSS v4, Framer Motion, Lucide icons and `localStorage`. There is no backend.

## Run it

```bash
npm install
npm run dev        # open http://localhost:5173
npm test           # tests for the draw
npm run build      # production build in dist/
```

> On Windows, run `npm test` from PowerShell or cmd. Git Bash can open the project with a lowercase drive letter (`d:` instead of `D:`), and Vitest then fails with `Cannot read properties of undefined (reading 'config')`.

## How a turn works

1. Tap your own name on the welcome screen. Names marked ✓ have already picked.
2. Press **PICK MY SECRET SANTA**. The bowl shakes and a folded slip comes out.
3. On the full-screen private reveal, press **Unfold my slip** to see who you buy a gift for.
4. Press **HIDE MY RESULT**. The result is cleared at once and the welcome screen is ready for the next person.

## Settings (⚙ button, bottom-left)

| Setting | What it does |
| --- | --- |
| **Participants** | Shows how many people are in the draw (5). |
| **Sound** | Turns the sound effects on or off: name tap, bowl rustle, slip whoosh, reveal chime. |
| **Animation** | Turns the animations on or off. When off, the snow stops and the reveal appears instantly. |
| **Reset draw** | After a confirmation, deletes the current draw and makes a completely new random one. Everyone picks again. |

The Sound and Animation choices are remembered on this device.

The 🎵 button in the bottom-right corner plays optional background music ("Jingle Bells", public domain, generated in the browser).

There is deliberately **no** way to view, list or export assignments. There is no admin view, no history and no results page. The app only ever looks up one recipient: the current person's, after they unfold their slip.

## The draw

- The whole draw is made **once**, the first time the app opens (and again only after **Reset draw**). It is saved in `localStorage` until reset, and a turn only looks up the saved result. Nothing is re-drawn between turns, so the last person always gets a valid name.
- The draw is done in [`src/lib/draw.ts`](src/lib/draw.ts). It shuffles the names (Fisher–Yates, using `crypto.getRandomValues`) and keeps the shuffle only if nobody gets themselves (a derangement). Every valid draw is equally likely. In theory the 1000-try limit could run out; if it does, the draw falls back to Sattolo's algorithm, which always produces a valid draw.
- The result is checked before it is used, and again when a saved draw is loaded.

The tests ([`draw.test.ts`](src/lib/draw.test.ts) and [`drawState.test.ts`](src/lib/drawState.test.ts)) cover:

- For the five real names, over 10,000 draws: all five receive a unique recipient and nobody gets themselves.
- The final participant always gets a valid recipient, in thousands of random picking orders.
- All 44 possible valid draws for five people come up about equally often.
- Turns never change the assignment.
- Reset, and loading saved data that has been tampered with.

## ⚠️ Privacy limitation, please read

The app never displays anyone else's assignment, but **the assignments are not cryptographically hidden from whoever controls the device**. This is a client-side website on a shared computer, so the full draw sits in the browser's `localStorage`. A technically knowledgeable person could read it with the browser's developer tools, or by inspecting the code. The app keeps results private from casual viewing; it does not stop a determined device owner.

If you need stronger privacy, use a trusted server, or an independent random assignment service that sends each participant their result privately (for example by email). That way the full list never sits on a shared device.
