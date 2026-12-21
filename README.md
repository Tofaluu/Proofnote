# Proofnote

**Try it** with Node 24. Run `npm ci`, then `npm run dev`. Choose **Recorded example** and open finding 2. Whose blood pressure did the draft record?

For live review, put `GEMINI_API_KEY=your_key` in `.env.local` and restart. Paste two **fictional** texts. Both go to Gemini. Run `npm test` for unit tests, `npm run test:browser` with Chrome, or `npm run build` then `npm run preview` for the production build.

## Problem

A clinician reviewing an AI-drafted visit note sees a plausible blood pressure reading. The patient’s sister took it while testing the cuff. Searching a long transcript for the right speaker takes time, and the number alone gives no reason to look.

## Solution

Proofnote pairs disputed phrases with the conversation. Check who spoke, compare the proposed correction and decide what stays. When a patient can’t name a medication, the clinician can document that uncertainty in their own words. Preview shows the changes before copying. Nothing is filed.

## Technical approach

A local Vite server asks Gemini to compare the draft and transcript in both directions. Zod checks the response shape. TypeScript locates unique quotes and blocks conflicting edits. React keeps the original intact for undo. The recorded example replays a saved Gemini response through the same checks. Changing either input disables replay.

## How I built with AI

I used Codex agents to build the interface and model integration in parallel. Gemini and Claude Opus playtested the app. A reviewer found that a unique match for `5 mg` could occur inside `15 mg`. I added boundary checks and a regression test. I also rejected a prompt revision that improved handoff detail but lost an urgent flag.

## Impact

I’d compare review time and errors left in the final note against unaided review, tracking false alarms and newly introduced errors. In [eight unseen fictional visits](evaluation/README.md), 13 of 14 expected issues were fully identified and one partly. Two suggestions risked overstating the evidence.

## Limitations and risks

Matching words can still support a wrong interpretation. Errors and urgency can be missed. Urgent flags block copying and require immediate human review. No alert is sent. There is no chart access, audio verification or reliable removal of identifiers. Refreshing clears the session.

## Next steps

In two weeks I’d have clinicians label difficult fictional visits, compare final notes with and without Proofnote, and inspect every harmful change. Before real use, I’d require privacy review and a tested escalation process.

## Time spent

Roughly two hours elapsed from the first Proofnote mockup through the build and testing, including AI runs. Earlier idea exploration and the recording are separate.
