import {
  Activity,
  Beer,
  BrushCleaning,
  Building2,
  Calculator,
  Camera,
  Car,
  Coffee,
  Croissant,
  Dog,
  Dumbbell,
  Fan,
  HardHat,
  Hand,
  House,
  KeyRound,
  PaintRoller,
  PawPrint,
  Scale,
  Scissors,
  ShoppingBag,
  Sparkles,
  Stethoscope,
  Store,
  Toothbrush,
  Trees,
  Truck,
  Utensils,
  Wrench,
  Zap,
  type IconNode,
} from "lucide";

/**
 * One Lucide glyph per category the API returns (apps/api/src/siteless/categories.py). Category is
 * told apart by glyph only, never by colour (D19).
 */
export const CATEGORY_GLYPHS: Readonly<Record<string, IconNode>> = {
  plumber: Wrench,
  electrician: Zap,
  hvac: Fan,
  roofer: House,
  locksmith: KeyRound,
  painter: PaintRoller,
  landscaper: Trees,
  cleaning: BrushCleaning,
  moving: Truck,
  contractor: HardHat,
  auto_repair: Car,
  barber: Scissors,
  nail_salon: Hand,
  hair_salon: Scissors,
  beauty_spa: Sparkles,
  cafe: Coffee,
  bakery: Croissant,
  bar: Beer,
  restaurant: Utensils,
  dentist: Toothbrush,
  physiotherapy: Activity,
  veterinarian: PawPrint,
  pet_grooming: Dog,
  clinic: Stethoscope,
  fitness: Dumbbell,
  lawyer: Scale,
  accountant: Calculator,
  real_estate: Building2,
  photographer: Camera,
  retail: ShoppingBag,
  other: Store,
};

/** The category's glyph key, or "other" for a category this build does not know yet. */
export const glyphKey = (category: string) => (Object.hasOwn(CATEGORY_GLYPHS, category) ? category : "other");

/**
 * Stages past "new" that put a neutral dot on the pin, so worked leads stand out from fresh ones.
 * Which stage it is lives in the hover card and the place card. Lost and skipped carry none.
 */
export const STAGE_TEXT: Readonly<Record<string, string>> = {
  contacted: "Contacted",
  meeting: "Meeting",
  won: "Won",
};

export const hasStageBadge = (stage: string) => Object.hasOwn(STAGE_TEXT, stage);
