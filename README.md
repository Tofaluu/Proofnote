# Proofnote

**Try it** with Node 24. Run `npm ci`, then `npm run dev`. Choose **Recorded example** and open finding 2. Whose blood pressure did the draft record?

For live review, put `GEMINI_API_KEY=your_key` in `.env.local` and restart. Both texts go to Gemini. **Fictional data only.** Run `npm test` for unit tests, `npm run test:browser` with Chrome, or `npm run build` then `npm run preview` for the production build.

## Problem

A clinician reviewing an AI draft sees a plausible blood pressure reading. The patient’s sister took it while testing the cuff. The number alone gives no reason to search a long transcript for the right speaker.

## Solution

Proofnote connects disputed wording to the conversation. Check who spoke, compare the proposed correction and decide what stays. If a patient can’t identify a medication, write that uncertainty into the note. Preview every change before copying. Nothing is filed.

## Technical approach

A local Vite server asks Gemini to compare both records for contradictions, unsupported claims, uncertainty and omissions. Zod checks response structure. TypeScript locates unique quotes and prevents overlapping edits. React preserves the original for undo. Replay uses a saved Gemini response from an earlier prompt. Changing either document disables replay.

## How I built with AI

Codex agents built the UI and model integration in parallel. A code reviewer found that `5 mg` could match inside `15 mg`. I added boundary checks and a regression test. Gemini and Claude Opus playtested the workflow. Their feedback led to a manual correction path when AI can’t suggest an edit.

## Impact

I’d compare time, remaining errors and new errors against unaided review. In [the final eight unseen fictional visits](evaluation/README.md), all nine expected issues surfaced. An earlier run found 27 of 29 but underprioritized three urgent discrepancies.

## Limitations and risks

An exact quote can still be misread. Urgent flags block copying and notify nobody. A false alarm can stall review, and a missed warning may look routine. The app cannot verify audio, chart data or anonymity. Refresh clears the session.

## Next steps

With two weeks, I’d have clinicians label difficult fictional visits, compare final notes with and without Proofnote and investigate every harmful change. Real use requires privacy review and a tested escalation process.

## Time spent

About 45 minutes from the first implementation commit through testing. Earlier Proofnote mockups and design reviews spanned about 90 minutes, including automated runs. The recording is still to come.
