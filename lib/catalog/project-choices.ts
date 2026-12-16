export const projectChoices = [
  { key: "waende", label: "Wände", group: "Fläche", values: ["Wand"] },
  { key: "boeden", label: "Böden", group: "Fläche", values: ["Boden"] },
  { key: "treppen", label: "Treppen", group: "Fläche", values: ["Treppe"] },
  {
    key: "zimmer",
    label: "Zimmer",
    group: "Zimmer",
    values: ["Wohnzimmer", "Schlafzimmer", "Flur", "Küche"],
  },
  {
    key: "wohnzimmer",
    label: "Wohnzimmer",
    group: "Zimmer",
    values: ["Wohnzimmer"],
  },
  {
    key: "schlafzimmer",
    label: "Schlafzimmer",
    group: "Zimmer",
    values: ["Schlafzimmer"],
  },
  { key: "kueche", label: "Küche", group: "Zimmer", values: ["Küche"] },
  {
    key: "badezimmer",
    label: "Badezimmer",
    group: "Zimmer",
    values: ["Badezimmer"],
  },
];

export function projectSelection(key?: string) {
  const choice = projectChoices.find((item) => item.key === key);
  return choice ? { [choice.group]: choice.values } : {};
}
