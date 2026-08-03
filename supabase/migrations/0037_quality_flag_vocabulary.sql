/*
  0037 — a fourth `quality_flag`, and why it had to be a new one.

  ---------------------------------------------------------------------------
  THIS WIDENS A CONSTRAINT WRITTEN IN 0001. RAISED, NOT ASSUMED.
  ---------------------------------------------------------------------------

  `CLAUDE.md`: *"If a task appears to require changing a policy in 0001–0011,
  stop and raise it."* This is a CHECK constraint rather than a policy, and 0001
  itself is not edited — the constraint is replaced from here. It was raised with
  the user before applying.

  The change is additive: widening a CHECK admits values that were previously
  rejected and cannot invalidate a row that already exists. Nothing stored today
  changes meaning.

      before: check (quality_flag in ('clean','glyph_corrupt','low_ocr_confidence'))
      after:  ... plus 'ocr_no_transcription'

  ---------------------------------------------------------------------------
  WHY NOT REUSE `low_ocr_confidence`
  ---------------------------------------------------------------------------

  Because 0036 makes retrieval EXCLUDE the new flag, and `low_ocr_confidence` is
  carried by every vision-OCR chunk this corpus has — including
  `ขอบเขตงาน (TOR) - Dev.pdf`, which transcribed properly and recovered **16,255
  Thai characters**. Reusing the flag would have deleted a working document from
  every search to quarantine a broken one.

  The two states are genuinely different and deserve different names:

      low_ocr_confidence    a real transcription whose accuracy is unproven
      ocr_no_transcription  not a transcription at all — the model describing a
                            page it could not read

  ---------------------------------------------------------------------------
  WHY NOT A SEPARATE `quarantined` COLUMN
  ---------------------------------------------------------------------------

  Considered, and it is defensible. Rejected because it would create a second
  place where "should this chunk be retrieved" is decided, and the two would
  eventually disagree. `quality_flag` already IS that vocabulary; this is a
  member of it, not a new axis.
*/

alter table chunks drop constraint if exists chunks_quality_flag_check;

alter table chunks add constraint chunks_quality_flag_check
  check (quality_flag in ('clean', 'glyph_corrupt', 'low_ocr_confidence', 'ocr_no_transcription'));
