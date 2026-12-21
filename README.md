# Proofnote

**Try it** with Node 24. Run `npm ci`, then `npm run dev`. Choose **Recorded example** and open finding 2. Whose blood pressure did the draft record?

For live review, put `GEMINI_API_KEY=your_key` in `.env.local` and restart. Both texts go to Gemini. **Fictional data only.** Run `npm test` for unit tests, `npm run test:browser` with Chrome, or `npm run build` then `npm run preview` for the production build.

## Problem

A clinician reviewing an AI draft sees a plausible blood pressure reading. The patient’s sister took it while testing the cuff. The number alone gives no reason to search a long transcript for the right speaker.

## Solution

Proofnote connects disputed wording to the conversation. Check who spoke, compare the proposed correction and decide what stays. If a patient can’t identify a medication, write that uncertainty into the note. Preview every change before copying. Nothing is filed.

## Technical approach

A local Vite server asks Gemini to compare the transcript and draft in both directions. A separate call checks proposed edits against the transcript without seeing the first explanation. If that check fails, the clinician can still review the evidence. Zod checks response structure. TypeScript links unique quotes and blocks overlapping edits. React keeps the original for undo. Replay uses saved responses, including an earlier first prompt. Changing either document disables replay.

## How I built with AI

Codex agents built the UI and server in parallel. Gemini and Claude Opus reviewed the flow. One suggested edit turned “as far as I know” into a definite statement. I added the second check and tested it on unseen edits. You can see the rejected suggestion’s evidence in finding 4.

## Impact

I’d measure errors left in the final note, errors introduced and review time against unaided review. In [ten unseen fictional visits](evaluation/README.md), Proofnote found all eight expected discrepancies and marked one routine issue urgent. An earlier run missed three urgency flags.

## Limitations and risks

Both calls use the same model and can share a mistake. A quote proves only that the words appeared. Priority flags notify nobody. Acknowledging one keeps copying off. A clinician can resolve a linked conflict by writing and verifying a correction. Proofnote cannot verify that correction, audio, chart data or anonymity. Refresh clears the session.

## Next steps

With two weeks, I’d have clinicians label difficult fictional visits, compare final notes with and without Proofnote and investigate every harmful change. Real use requires privacy review and a tested escalation process.

## Time spent

About 80 minutes elapsed from the first implementation commit through testing and documentation. Earlier Proofnote mockups and design reviews spanned about 90 minutes, including automated runs. That’s roughly 2 hours 50 minutes before recording.
