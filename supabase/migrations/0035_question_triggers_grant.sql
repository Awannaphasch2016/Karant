/*
  0035 — the GRANT 0034 forgot.

  RLS is the boundary, but a policy only ever narrows a privilege that exists.
  0008 removed anon's blanket table grants and 0009 did the same for routines,
  so on this database a new table starts with NO grants at all: a permissive
  `for select to authenticated` policy on `question_triggers` still yields

      permission denied for table question_triggers

  Measured 2026-08-03, from the live answer path rather than from a reading —
  which is the only reason it was caught, because the missing grant is invisible
  to `npm run guards`, to `tsc`, and to every test that stubs the client.

  0031 got this right one line from the end and 0034 did not, which is exactly
  how this class of mistake behaves: the policy is the part you think about.

  Worth noting what did NOT happen. The answer path refused —

      "the question vocabulary could not be loaded, so I do not know whether
       this question depends on a document you may not have uploaded"

  — rather than falling back to "no required types" and answering a commercial
  question about a project with no contract. The failure was loud and safe.
*/

grant select on question_triggers to authenticated;
