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

## Settings (⚙ button, bottom-left), password protected

Pressing ⚙ opens a small **Organiser Login** popup. Settings open only after the organiser password is entered. A wrong password shows **"Incorrect password!"**. The **Show/Hide** button reveals or hides what you type. The password is not shown anywhere in the app; organisers get it separately.

| Setting | What it does |
| --- | --- |
| **Participants** | Shows how many people are in the draw (5). |
| **Sound** | Turns the sound effects on or off: name tap, bowl rustle, slip whoosh, reveal chime. |
| **Animation** | Turns the animations on or off. When off, the snow stops and the reveal appears instantly. |
| **Reset draw** | Asks for the password **again**, then deletes the current draw and makes a completely new random one. Everyone picks again. |
| **Log out** | Closes Settings. Closing Settings in any way (✕, Esc, Log out) logs out, so the next visit asks for the password again. |

The Sound and Animation choices are remembered on this device.

The 🎵 button in the bottom-right corner plays optional background music ("Jingle Bells", public domain, generated in the browser).

There is deliberately **no** way to view, list or export assignments. There is no admin view, no history and no results page. The app only ever looks up one recipient: the current person's, after they unfold their slip.

## The draw

### Rules

1. Every participant gives a gift to exactly one person.
2. Every participant receives a gift from exactly one person.
3. Nobody picks themselves.
4. **No mutual pairs.** If Vinuk gets Hashini, Hashini can **not** get Vinuk.

With five people, rules 3 and 4 together leave exactly one shape: a single loop through everyone, for example Vinuk → Ushara → Saarya → Hashini → Sanuthi → Vinuk. There are 24 such loops, and the draw picks one of them completely at random.

### How it works

- The whole draw is made **once**, the first time the app opens, before anyone picks. **Reset draw** makes a completely new one that follows the same rules. The draw is saved in `localStorage` until reset, and a turn only looks up the saved result. Nothing is re-drawn between turns, so the last person always gets a valid name.
- The draw is done in [`src/lib/draw.ts`](src/lib/draw.ts):
  1. It makes a random shuffle (Fisher–Yates, using `crypto.getRandomValues`).
  2. It checks the shuffle against **all** the rules.
  3. If any rule fails, it throws the shuffle away and tries again.

  This means every valid draw is equally likely. For five people, about 1 shuffle in 5 is valid. In theory the 1000-try limit could run out; if it does, the draw falls back to Sattolo's algorithm, which always produces one big loop, so the rules still hold. The final result is checked once more before it is used.
- A saved draw is re-checked every time the app loads, so a saved draw that breaks any rule is never used.

### Tests

The tests ([`draw.test.ts`](src/lib/draw.test.ts) and [`drawState.test.ts`](src/lib/drawState.test.ts)) cover:

- For **Vinuk, Sanuthi, Ushara, Hashini and Saarya**, over 10,000 draws: unique recipients, no self-picks, no mutual pairs.
- Every five-person draw is a single loop through all five.
- The example Vinuk → Hashini, Hashini → Vinuk is rejected, including when it comes from a saved draw.
- All 24 valid five-person draws come up about equally often.
- The last person to pick always gets a valid name, whatever the picking order.
- Reset always produces a new valid draw.
- The general algorithm, tested from 3 to 100 people. For 4 people, the "two swapping pairs" draw is excluded. Two people are refused, because they could only swap with each other.

## ⚠️ Security limitations, please read

**The settings password is a convenience lock, not real security.** It is checked in the browser. The code stores only a SHA-256 hash of the password, not the password itself, but:

- Anyone who opens the browser's developer tools can bypass the check or edit the page.
- A short password can be recovered from its hash by guessing.

If you need the password to really protect anything, it must be checked on a server.

### Privacy of the draw

The app never displays anyone else's assignment, but **the assignments are not cryptographically hidden from whoever controls the device**. This is a client-side website on a shared computer, so the full draw sits in the browser's `localStorage`. A technically knowledgeable person could read it with the browser's developer tools, or by inspecting the code. The app keeps results private from casual viewing; it does not stop a determined device owner.

If you need stronger privacy, use a trusted server, or an independent random assignment service that sends each participant their result privately (for example by email). That way the full list never sits on a shared device.
