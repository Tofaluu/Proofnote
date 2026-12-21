# Checking Proofnote

How often does it find a changed meaning, and does the proposed correction preserve the rest of the note?

Separate AI agents wrote fictional visits and reference answers without seeing the code or demo. The authors worked before the corresponding prompt was tested. I saved each first live run before reading the answers. Only the transcript and draft went to Gemini. Other agents compared the displayed findings against the keys by meaning, counting partial matches separately. No clinicians adjudicated the labels.

| Visits | Purpose | Fully identified | Findings outside the key | Urgent issues flagged | Faithful notes left alone |
| --- | --- | ---: | ---: | ---: | ---: |
| [First 8](visits.json) | Initial build | 13/14, one partial | 0 | 4/4 | 2/2 |
| Next 18 | Original prompt | 27/29 | 1 | 6/9 | 5/5 |
| Same 18 | Final prompt, development rerun | 28/29 | 0 | 9/9 | 5/5 |
| Next 8 | Intermediate prompt | 8/8 | 0 | 3/3 | 2/2 |
| [Final 8](holdout.json) | Unseen with final prompt | 9/9 | 0 | 4/4 | 2/2 |

The 18-case rerun also escalated one routine sibling allergy. The intermediate prompt escalated a routine referral. Both are priority errors on real discrepancies. This matters because an urgent flag disables copying. Model variability and reuse of cases prevent attributing a change in scores to the prompt alone.

## What changed

- In the first eight, the model caught an urgent referral but missed the sister’s role in transport. Of eight suggested edits, three needed adjacent context and two risked overstating frequency or duration.
- In the next 18, it missed a letter described as sent when only planned. A correction removed an existing follow-up. The final prompt asks for an action-status check, preservation of other facts in the same sentence and the consequence of following the wrong draft now. The rerun still missed an unsupported pronoun.
- In the final eight, the model offered four edits, withheld four urgent corrections and left an unsupported score for manual review. All nine nonempty quotes linked. An explanation still described an ambulance call as a formal order. Exact wording checks cannot verify the model’s interpretation.

## Inspect a result

Both linked files include the source text, expected discrepancies and first parsed responses. The app never loads them. For a fresh run, paste only the decoded `transcript` and `note` values into the editors, preserving line breaks. Pick **Run live review**. Compare issues by meaning, since one sentence can require several checks. Small synthetic samples cannot establish clinical reliability.
