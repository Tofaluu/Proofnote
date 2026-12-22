# Proofnote

**[Try Proofnote](https://proofnote-demo.vercel.app/)** · The recorded example is public. Live review requires an access code.

**Whose blood pressure is in the note?** Open the recorded example and select finding 2. The reading is in the transcript, but the patient’s sister was testing the cuff.

**Run locally** with Node 24, `npm ci` and `npm run dev`. The recorded example uses saved findings and citations. For live review, set `GEMINI_API_KEY` in `.env.local` and restart. **Use fictional data only.** Live review sends the transcript and draft to Gemini.

## Problem

An AI scribe can put a relative’s allergy in the patient’s chart. Once signed, that mistake could influence the next clinician’s prescribing decisions. How can a clinician catch it without rereading the entire visit?

## Solution

Proofnote flags possible hallucinations, contradictions and omissions. Clinicians can compare each flag with the conversation, then keep, correct or defer the wording.

The AI can miss subtle errors. Select any sentence, even one without a flag, to inspect the passages Proofnote found for each claim. Try “Works retail.” Did the patient say that directly, or did the scribe infer it? Clinicians can edit a copy and rerun review. Nothing is filed.

## Technical approach

React keeps the original note intact. The Node.js server asks Gemini 4 Helium to find discrepancies and link claims to transcript passages. TypeScript checks references and groups overlapping findings. A separate Gemini call checks proposed edits without seeing the first explanation.

## How I built with AI

I used Codex to build the interface, server and tests. Gemini and Claude Opus helped most by generating drafts from simulated visits. Proofnote missed subtle errors in those drafts, so I made unflagged sentences checkable too. When a rewrite dropped “as far as I know,” I added the edit check to catch changes in certainty.

## Impact

I’d measure review time and errors missed or introduced with and without Proofnote. Of [1,153 excerpts from simulated visits](evaluation/README.md), an AI grader found full citation support for 1,061 and partial support for 55. The remaining 37 had no citation. How often clinicians catch errors remains untested.

## Limitations and risks

The same model can repeat a mistake across checks. Proofnote cannot verify audio, chart data or anonymity. Priority flags notify nobody. Before clinical use, I’d need independent clinician validation, a privacy review and a tested way to escalate urgent findings in the existing chart workflow.

## Next steps

With two weeks, I’d ask clinicians to review simulated notes with and without Proofnote, then investigate cases where a flag or a misleading citation made the final note worse.

## Time spent

I spent slightly over 3 hours of active work on this assignment, including the recording. Roughly an hour went into design and planning, followed by about two hours of development and testing, spread across several sessions.

---

Run `npm test` for unit tests, `npm run test:browser` with Chrome, and `npm run build` followed by `npm run preview` to try the production build.
