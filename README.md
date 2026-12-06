# 🎅 Secret Santa – Christmas Bowl Draw

A virtual Christmas bowl holding five folded paper slips. The five participants take turns on the same laptop to find out, privately, who they are buying a gift for.

Participants (preloaded, nothing to type): **Vinuk, Sanuthi, Ushara, Hashini, Saarya**.

Built with React, TypeScript, Tailwind CSS v4, Framer Motion and Lucide icons. There is no backend: the draw is saved in the browser's `localStorage`, so refreshing the page doesn't lose it.

## Run it

```bash
npm install
npm run dev        # open http://localhost:5173
npm test           # tests for the draw
npm run build      # production build in dist/
```

> On Windows, run `npm test` from PowerShell or cmd. Git Bash can open the project with a lowercase drive letter (`d:` instead of `D:`), and Vitest then fails with `Cannot read properties of undefined (reading 'config')`.

## How a turn works

1. The **Welcome to Secret Santa!** screen shows the bowl and all five names.
2. The participant taps their own name. Names marked ✓ have already picked.
3. They press **PICK MY SECRET SANTA**. The bowl shakes and a folded slip rises out.
4. A full-screen private reveal asks them to make sure nobody else is looking. They press **Unfold my slip**.
5. The slip unfolds, with confetti, to show the person they buy a gift for, then **SHHH! 🤫 KEEP IT A SECRET!**
6. **HIDE & CONTINUE** clears the result and goes back to the welcome screen for the next person.

The 🎵 button in the bottom-right corner plays or mutes festive background music. It is off by default. The music is "Jingle Bells" (public domain), generated in the browser, so there are no audio files.

## Hidden organiser panel

Tap the ⭐ above the title **5 times**, or press **Ctrl/Cmd + Shift + A**. The panel shows:

- Who has picked so far. The full list of assignments stays hidden until you press **Show assignments**.
- **Let them view again:** someone who forgot can unfold the *same* slip again.
- **Reset & redraw:** after a confirmation, makes a brand-new draw for the same five people, and everyone picks again.

## The draw

The whole assignment is made **once**, the first time the page opens, before anyone reveals anything. It is saved, and a turn only *looks up* the stored result. Nothing is re-drawn between turns, so the last person always gets a valid name.

- The draw is done in [`src/lib/draw.ts`](src/lib/draw.ts). It shuffles the names (Fisher–Yates, using `crypto.getRandomValues`) and keeps the shuffle only if nobody gets themselves. Every valid draw is equally likely. In theory the 1000-try limit could run out; if it does, the draw falls back to Sattolo's algorithm, which always produces a valid draw.
- The result is checked for self-assignment, duplicate recipients and missing people before it is used.
- A saved draw is checked again when the page loads. If it is damaged, or the name list in the code has changed, a fresh draw is made.

The tests ([`draw.test.ts`](src/lib/draw.test.ts) and [`drawState.test.ts`](src/lib/drawState.test.ts)) cover:

- For the five real names, over 10,000 draws: all five receive a unique recipient and nobody gets themselves.
- The final participant always gets a valid recipient, in thousands of random picking orders.
- All 44 possible valid draws for five people come up about equally often.
- Turns never change the assignment.
- Reset, and loading saved data that has been tampered with.
- The general algorithm, tested from 2 to 100 participants.

To change the names, edit `PARTICIPANT_NAMES` in [`src/lib/drawState.ts`](src/lib/drawState.ts). A new draw is made automatically.

## Privacy

- The welcome screen never shows any assignment. Only the person whose turn it is sees their recipient, on a full-screen private reveal, and the recipient's name is not on the page until the slip is unfolded.
- The previous result is cleared before the next person's turn.
- The draw is kept in the browser's `localStorage`. That keeps casual onlookers out, but someone who opens the browser developer tools on that computer could read it.
