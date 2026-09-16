# Telegram interface — Anak's rules

Distilled from live feedback while working the seat, 2026-09-08 → 09-16.
Each rule anchors to his words. Presentation only; nothing here overrides
CLAUDE.md. Applies to every card, board, and receipt the bot sends.

## The rules

1. **A receipt states the consequence and the next move.** After he answers,
   nothing may end in silence: say what his answer triggered, whose turn it
   is, and what he can do next. — *"What do I do next here? It's unclear.
   There's no official queue."* (2026-09-16, after answering the rig card)

2. **Every choice arrives as a tappable card.** Never present options in
   prose and expect a typed pick. If a message invites a decision, it
   carries the buttons. — *"How do you expect me to answer these though? …
   Is there a way I can pick from this?"* (2026-09-16, three prototypes sent
   without a CSW card)

3. **Every tap visibly does something, instantly.** A button that does
   nothing, or a "typing…" that stops with no message, reads as broken.
   Inert prototype buttons must SAY they are inert on the button itself.
   — *"I clicked TOC, I saw typing, then typing stopped, nothing happened."*
   (2026-09-12)

4. **Full text must be reachable.** Telegram truncates; a card must either
   fit or carry its own way in (expand / thread / page). — *"Some of them I
   cannot read the full text … press and hold … Read more … lock in the
   thread, like a mini thread."* (2026-09-13)

5. **Open the content, not a pointer to it.** A button says what it opens
   and opens the thing itself — *"instead of open the source directly …
   open like a book directly."* (2026-09-12). Corollary learned 09-16: a
   link must be pasted verbatim from the tool that minted it — a hand-typed
   URL 404'd on his phone (g-20260916-3914ef).

6. **Tap over type.** He is often walking, driving, or between things:
   anything routine must be one tap; typing is for content only, and voice
   must work wherever typing does. — *"I don't want to keep typing."*
   (2026-09-13, debug mode)

7. **No duplicate sends.** One action, one message. — *"I click discuss
   once and I get double text back."* (2026-09-12)

8. **No silent caps, no silent failure.** A truncated list names its total;
   a failed send says it failed. — *"Why the f— do we just get like six …
   it's not really following the actual intent."* (2026-09-12)

9. **Answered means closed, visibly.** A resolved card loses its buttons and
   shows its outcome; better still, illegal states are unrepresentable.
   — *"Why don't you just change the state of that … from answerable to
   answered … might as well not show."* (2026-09-14)

10. **State is derived from the record, never held in a file that can die.**
    — *"Top seed is all erased. What the f— … There's real f— users."*
    (2026-09-15)

11. **Claims carry evidence.** "Running" needs a task id; "done" needs a
    receipt; absence of evidence prints UNKNOWN, never a guess. — *"When you
    say queue resumed, it doesn't mean it's already run. Or are you waiting
    for me?"* (2026-09-15)

12. **New messages at the bottom; no pinning.** The chat flows down; don't
    make him scroll up or manage pins. — *"Instead of pinning, just generate
    a new one … everything just stay at the bottom. More pleasant."*
    (2026-09-11, Vercel-style feed)

13. **Progressive disclosure, glance-first.** The default face is the
    smallest true thing; every element can be dug into, one altitude per
    tap. — *"I want some visual cue on this, in which I can incrementally
    reveal information if I wanted to dig into that."* (2026-09-16, the rig)

14. **A visual thing is judged on a visual.** Describing a page in prose is
    not showing it; C could not be picked because it was never seen.
    — *"But C, I don't see the picture yet. I don't see what it would look
    like."* (2026-09-16)

15. **Unaddressed input gets a defined slot and a stated consequence.**
    Free voice/text with no active card must not vanish into a bare
    "noted" — say what it became (question → answered; instruction → task;
    note → note) and what happens next. — *"I can do some action that you
    haven't taken account into … the output of it is just unclear."*
    (2026-09-16, voice with no card active)

16. **One definition of "waiting on you" across every surface.** The pit
    wall, the desk, and any card must agree; "none" is only utterable when
    every source answers empty. — *"It said nothing is waiting on me. How
    can that be when there are things on the desk?"* (2026-09-16)

17. **Test fixtures never appear on a production board.** A probe actor on
    the body list made him ask "what is a rest test?" — the reader pays for
    every fake row. (2026-09-16)

18. **Every visible control is explainable on demand.** If a button needs
    asking about ("what is the bug looking thing?"), the surface owes a
    legend. (2026-09-16)

19. **Format for the channel.** A card is glanceable: bold headline, short
    lines, bullets over prose, one idea per line; file paths, seq numbers
    and reasoning stay behind More or in the session — never in the card
    body. — *"This is hard to read, man. Format it for this channel,
    please."* (2026-09-16, the loop-id card)

20. **A try-it card carries the try.** When a card invites him to test
    something, it embeds the example and the button that runs it — never
    "go try it" with the how left to him. — *"Don't you think it's a better
    idea for you to just keep example too? … here's a way to try it. And
    then if you want to try it now, click here."* (2026-09-16, voice)

21. **Mechanic's language stays in the garage.** A receipt explains in the
    driver's words — what broke, why he saw it, whether it's fixed NOW vs
    in progress, and how HE can check. Internals (ref grammars,
    writer/reader, restarts' bookkeeping) go to the session/commit, never
    the receipt. — *"Fix what exactly? … Why does it sound like a claim
    that it's fixed and then within the text it said that it's doing
    something? I'm confused."* (2026-09-16, the #168 fix receipt — Whisper
    garbled the jargon into "deck memory of Dunn", proving the words never
    belonged in the channel)

## Standing procedure for new interface work

Show a working prototype in the real surface (his phone), smallest honest
version first; ship the decision as a CSW card beside it (rule 2); close
with what happens on each answer (rule 1). Refine on the working thing —
never on a description.
