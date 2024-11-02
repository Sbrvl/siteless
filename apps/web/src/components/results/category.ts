const WORDS: Record<string, string> = {
  hvac: "Heating and cooling",
  auto_repair: "Auto repair",
  nail_salon: "Nail salon",
  hair_salon: "Hair salon",
  beauty_spa: "Beauty spa",
  pet_grooming: "Pet grooming",
  real_estate: "Real estate",
  physiotherapy: "Physiotherapy",
  other: "Business",
};

/** The API's category key as people say it: "auto_repair" becomes "Auto repair". */
export function categoryLabel(category: string): string {
  if (Object.hasOwn(WORDS, category)) return WORDS[category];
  const words = category.replaceAll("_", " ").trim();
  return words ? words[0].toUpperCase() + words.slice(1) : WORDS.other;
}
