# Proofnote

**[Try Proofnote](https://dayone-ashy.vercel.app/)** · The recorded example is public. Live review requires an access code.

**Whose blood pressure is in the note?** Open the recorded example and select finding 2. The reading is in the transcript, but the patient’s sister was testing the cuff.

**Run locally** with Node 24, `npm ci` and `npm run dev`. The recorded example uses saved findings and citations. For live review, set `GEMINI_API_KEY` in `.env.local` and restart. **Use fictional data only.** Live review sends the transcript and draft to Gemini.

## Problem

A clinician signing an AI-generated visit note can miss a plausible detail attributed to the wrong person. Searching a long transcript for the number alone won’t reveal the mistake.

## Solution

Select a sentence to see the passages behind each claim. Open a numbered flag to keep, correct or defer the wording. Clinicians can also edit a copy of the whole note and rerun review. Manual edits require a live check before copying. Nothing is filed.

## Technical approach

React preserves the original note. Gemini checks for discrepancies and omissions, links claims to transcript lines and looks for missing context. TypeScript validates references and groups overlapping findings before Gemini proposes a correction. A separate call checks edits without seeing the first explanation.

## How I built with AI

I used Codex for the interface, server and tests, then Gemini and Claude Opus for playtesting. One proposed edit turned “as far as I know” into a definite statement. I added the edit check so Proofnote can withhold a rewrite while still showing the evidence.

## Impact

I’d compare review time and errors left or introduced in final notes against unaided review. In an [earlier test of simulated visits](evaluation/README.md), an AI grader judged 1,061 of 1,116 linked excerpts fully supported. Another 37 had no citation. No clinician validated those judgments.

## Limitations and risks

The same model can repeat a mistake across checks. A citation can support only part of a sentence. Live review may flag a discrepancy without suggesting a fix. Priority flags notify nobody. Proofnote cannot check audio, chart data or anonymity. Refresh clears the session.

## Next steps

With two weeks, I’d have clinicians independently review difficult cases, compare final notes with and without Proofnote, and investigate harmful changes. Clinical use would also require privacy review and a tested escalation process.

## Time spent

I estimate about 3 hours of active work before recording. Design and sprint planning took about an hour. I spent another 2 hours building, testing and writing the README, working on and off between about 4 p.m. and 7:22 p.m. ET.

---

Run `npm test` for unit tests, `npm run test:browser` with Chrome, and `npm run build` followed by `npm run preview` to try the production build.
