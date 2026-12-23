import { Habitat } from "../lib/habitat";

/** Small drawings of the three animals, used on the pet buttons in place of emoji. They take the text colour. */
export function PetGlyph({ habitat, size = 22 }: { habitat: Habitat; size?: number }) {
  const common = { width: size, height: Math.round(size * 0.64), viewBox: "0 0 44 28", "aria-hidden": true, className: "pet-glyph", fill: "currentColor" } as const;
  if (habitat === "hamster")
    return (
      <svg {...common}>
        <circle cx="25" cy="5.5" r="3.6" />
        <circle cx="32" cy="7" r="3.2" />
        <ellipse cx="22" cy="16" rx="15" ry="10.5" />
        <circle cx="31" cy="13" r="1.6" fill="var(--glyph-eye, #fff)" />
        <ellipse cx="29" cy="26" rx="3" ry="1.6" />
        <ellipse cx="15" cy="26" rx="3" ry="1.6" />
      </svg>
    );
  if (habitat === "lizard")
    return (
      <svg {...common}>
        <path d="M2 17 Q 10 13 16 14 L 16 18 Q 10 18 2 17 Z" />
        <ellipse cx="24" cy="16" rx="9" ry="4" />
        <ellipse cx="36" cy="15.5" rx="5" ry="3.4" />
        <path d="M19 13 l-3 -6 M29 13 l3 -6 M19 19 l-3 6 M29 19 l3 6" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      </svg>
    );
  return (
    <svg {...common}>
      <path d="M4 5 L 14 14 L 4 23 Q 7 14 4 5 Z" />
      <ellipse cx="26" cy="14" rx="15" ry="9.5" />
      <circle cx="34" cy="11.5" r="1.9" fill="var(--glyph-eye, #fff)" />
    </svg>
  );
}
