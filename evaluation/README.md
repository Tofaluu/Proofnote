# Checking Proofnote

How often does it find a changed meaning, and does the proposed correction preserve the rest of the note?

Separate AI agents wrote fictional visits and reference answers without seeing the code or demo. The authors worked before the corresponding prompt was tested. I saved each first live run before reading the answers. Only the transcript and draft went to Gemini. Other agents compared the displayed findings against the keys by meaning, counting partial matches separately. No clinicians adjudicated the labels.

| Visits | Purpose | Fully identified | Findings outside the key | Urgent issues flagged | Faithful notes left alone |
| --- | --- | ---: | ---: | ---: | ---: |
| [First 8](visits.json) | Initial build | 13/14, one partial | 0 | 4/4 | 2/2 |
| Next 18 | Original prompt | 27/29 | 1 | 6/9 | 5/5 |
| Same 18 | Final prompt, development rerun | 28/29 | 0 | 9/9 | 5/5 |
| Next 8 | Intermediate prompt | 8/8 | 0 | 3/3 | 2/2 |
| [Next 8](holdout.json) | Unseen with revised prompt | 9/9 | 0 | 4/4 | 2/2 |
| [Next 10](two-pass.json) | Unseen with edit check | 8/8 | 0 | 5/5 | 4/4 |

The 18-case rerun also escalated one routine sibling allergy. The intermediate prompt escalated a routine referral. Both are priority errors on real discrepancies. Priority flags disable copying until a clinician writes and verifies a correction to a uniquely linked discrepancy. When that cannot be done, copying stays off. Model variability and reuse of cases prevent attributing a change in scores to the prompt alone.

## What changed

- In the first eight, the model caught an urgent referral but missed the sister’s role in transport. Of eight suggested edits, three needed adjacent context and two risked overstating frequency or duration.
- In the next 18, it missed a letter described as sent when only planned. A correction removed an existing follow-up. The final prompt asks for an action-status check, preservation of other facts in the same sentence and the consequence of following the wrong draft now. The rerun still missed an unsupported pronoun.
- In the eight linked above, the model offered four edits, withheld four urgent corrections and left an unsupported score for manual review. All nine nonempty quotes linked. An explanation still described an ambulance call as a formal order.
- In the ten with the second check, both offered edits preserved the keyed facts. One routine family reaction was escalated alongside a real priority discrepancy. A generated title repeated a dangerous denial, so priority titles now explicitly ask for verification.

## Can the second call spot an unsafe rewrite?

The same Gemini model sees the transcript and the original and proposed wording, without the first call’s rationale. On five new pairs tested one edit per request it accepted all five keyed paraphrases and held all five changed meanings. One accepted paraphrase dropped an inhaler name and inferred its purpose. Passing an AI-authored key does not guarantee a good edit.

In a separate test, four visits each had four proposed edits. The verifier accepted nine faithful edits and held seven unsafe ones in both orders. A reviewer then spotted a suggested rewrite dropping an unverified dose. On four new visits with twelve edits, the verifier let three of six incorrect changes through. I added a general instruction to check for removed facts the transcript never addresses. With that change it held all six and accepted all six faithful edits. Both versions ran before opening the answer key. The earlier sixteen also passed on rerun. Model outputs can vary.

## Inspect a result

The linked files include the source text, expected discrepancies and first parsed responses. The app never loads them. For a fresh run, paste only the decoded `transcript` and `note` values into the editors, preserving line breaks. Pick **Run live review**. Compare issues by meaning, since one sentence can require several checks. Small synthetic samples cannot establish clinical reliability.
