# What the first live review caught

Two independent AI agents wrote four fictional visits each, including expected discrepancies and priorities, before implementation. Neither saw the implementation or demo. I kept both sets hidden from the builders until the first responses were saved. At commit `dba4fa0` the local API received only each transcript and draft. All eight requests returned once, without retries. A separate AI reviewer compared each result to its key by meaning. This was a small synthetic exercise with AI-authored labels, without clinical adjudication.

[Visits, expected issues and first parsed responses](visits.json) are side by side for inspection. To try a case, paste only its `transcript` and `note` values into the two editors, using real line breaks, and choose **Run live review**. Results can change. The app never loads this file.

| Visit | First result |
| --- | --- |
| A1 | No flags on a faithful note about falls and a near fall. |
| A2 | Found all three issues. The frequency edit could imply three uses every day when only yesterday was quantified. |
| A3 | Found new numbness and the urgent referral. Missed the sister’s transport role and statement that they were leaving. |
| A4 | Found three issues. Corrected the side while retaining an ambiguous duration. |
| B1 | Found both errors in the fall date and the help needed on steps. |
| B2 | Flagged the omitted emergency. Did not assume dispatch had been reached. |
| B3 | No flags after a correction and overlapping speech. |
| B4 | Found all three issues including a reversal of consent. |

**Detection and restraint.** Of 14 expected issues, 13 were fully identified and one partially. No extra findings were returned. The four urgent labels matched the keys. No AI edit was offered for those four or the two unsupported exam claims. All 14 nonempty evidence excerpts matched uniquely.

**Wording.** Of eight suggested edits, three stood on the quote alone, three needed surrounding dialogue and two risked overstating timing or frequency. Exact matching cannot judge meaning.

**After opening the cases.** A second prompt requested more context and narrower time qualifiers. It captured the transport detail but missed one urgent label. I kept the original prompt. A single comparison cannot separate prompt effects from model variability. Subsequent changes tightened partial-number matching and let clinicians write their own corrections. These cases are now development data.
