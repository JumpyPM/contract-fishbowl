import { useState } from "react";

/** What lives in the "bowl": purely a look-and-feel choice. Size, colour, badges and stripes mean the same in each. */
export type Habitat = "fish" | "hamster" | "lizard";

export interface HabitatInfo {
  id: Habitat;
  emoji: string;
  label: string; // the animals, for the picker
  home: string; // the enclosure
  verb: string; // what they do when not paused
  near: string; // for the legend: "Task orders swim near their IQC"
}

export const HABITATS: HabitatInfo[] = [
  { id: "fish", emoji: "🐟", label: "Fish", home: "fishbowl", verb: "Swim", near: "swim near" },
  { id: "hamster", emoji: "🐹", label: "Hamsters", home: "hamster cage", verb: "Scurry", near: "scurry around" },
  { id: "lizard", emoji: "🦎", label: "Lizards", home: "terrarium", verb: "Wander", near: "bask near" },
];

export const habitatInfo = (h: Habitat): HabitatInfo => HABITATS.find((x) => x.id === h) ?? HABITATS[0];

const KEY = "fishbowl:habitat";

function read(): Habitat {
  const v = localStorage.getItem(KEY);
  return v === "hamster" || v === "lizard" ? v : "fish";
}

/** The chosen habitat, remembered on this device (the same in the demo and with your own data). */
export function useHabitat(): [Habitat, (h: Habitat) => void] {
  const [h, setH] = useState<Habitat>(read);
  return [
    h,
    (n: Habitat) => {
      localStorage.setItem(KEY, n);
      setH(n);
    },
  ];
}
