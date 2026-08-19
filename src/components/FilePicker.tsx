"use client";

import { useId, useRef, useState } from "react";

/**
 * A file input that looks like a button, because the native one does not.
 *
 * ---------------------------------------------------------------------------
 * WHY THE PLAIN `<input type="file">` WAS UNUSABLE
 * ---------------------------------------------------------------------------
 *
 * Tailwind's preflight resets `::file-selector-button` to a transparent
 * background with no border, so Chrome renders the control as bare text — "No
 * file chosen" with nothing to press. Reported 2026-08-07: "I cannot click on
 * the attached file button, it doesn't have, just a text."
 *
 * Styling the pseudo-element back would work in Chrome and Firefox and is
 * inconsistent across browsers for the one thing that matters here — the hit
 * area. A visually hidden input driven by a real `<label>` is the standard
 * answer: the label IS the hit area, keyboard focus and screen readers follow
 * the input, and it takes the app's own button styling like anything else.
 *
 * `sr-only` rather than `display: none` or `hidden`: a hidden input cannot be
 * focused, so the control would be unreachable by keyboard.
 */
export function FilePicker({
  label,
  chosenLabel,
  onChange,
  disabled,
  accept,
}: {
  label: string;
  /** Rendered with the chosen names, e.g. "2 files: a.md · b.png". */
  chosenLabel: (names: string[]) => string;
  onChange: (files: File[]) => void;
  disabled?: boolean;
  accept?: string;
}) {
  const id = useId();
  const ref = useRef<HTMLInputElement>(null);
  const [names, setNames] = useState<string[]>([]);

  return (
    <div className="flex items-center gap-2.5 flex-wrap">
      <input
        ref={ref}
        id={id}
        type="file"
        multiple
        accept={accept}
        disabled={disabled}
        className="sr-only"
        onChange={(e) => {
          const picked = [...(e.target.files ?? [])];
          setNames(picked.map((f) => f.name));
          onChange(picked);
        }}
      />
      {/* The label is the control. Clicking it opens the picker; focusing the
          input outlines it, because `htmlFor` ties the two together. */}
      <label
        htmlFor={id}
        className="k-btn-ghost px-3 py-2 text-xs"
        style={{ cursor: disabled ? "not-allowed" : "pointer", opacity: disabled ? 0.4 : 1 }}
      >
        {label}
      </label>
      {names.length > 0 && (
        <span className="k-muted text-[11px] k-mono truncate">{chosenLabel(names)}</span>
      )}
    </div>
  );
}
