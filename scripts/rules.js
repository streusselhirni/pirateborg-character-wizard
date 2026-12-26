export const ABILITIES = ["strength", "agility", "presence", "toughness", "spirit"];

const BONUS_FIELDS = {
  strength: "startingStrengthBonus",
  agility: "startingAgilityBonus",
  presence: "startingPresenceBonus",
  toughness: "startingToughnessBonus",
  spirit: "startingSpiritBonus",
};

// "3d6 Total → SCORE" row of the PC creation sheet; totals above the last band score +3.
const ABILITY_SCORE_BANDS = [
  { highestTotal: 4, modifier: -3 },
  { highestTotal: 6, modifier: -2 },
  { highestTotal: 8, modifier: -1 },
  { highestTotal: 12, modifier: 0 },
  { highestTotal: 14, modifier: 1 },
  { highestTotal: 16, modifier: 2 },
];
const TOP_BAND_MODIFIER = 3;
const LOWEST_ABILITY_MODIFIER = -3;
const LOWEST_HIT_POINTS = 1;
export const DEFAULT_ABILITY_FORMULA = "3d6";
const RELIC_CLOTHING_FORMULA = "1d6";

const SENTIENT_ANIMAL = "Sentient Animal";

export const VARIANT_TABLES = {
  "Tall Tale": "pirateborg.rolls-tall-tale;Tall Tale",
  "Aquatic Mutant": "pirateborg.rolls-tall-tale;Aquatic Mutant",
  [SENTIENT_ANIMAL]: "pirateborg.rolls-tall-tale;Sentient Animal",
};

// Copied from the system's Tall Tale character-creation macro (packs/_source/macros-tall-tale).
const ANIMAL_DEFAULTS = {
  startingAbilityScoreFormula: "3d6",
  startingStrengthBonus: -2,
  startingAgilityBonus: -2,
  startingPresenceBonus: -2,
  startingToughnessBonus: -2,
  startingSpiritBonus: -2,
  luckDie: "1d4",
};

const SENTIENT_ANIMALS = {
  "Foul Fowl": { startingSpiritBonus: 3, startingHitPoints: "1d4" },
  Jaguar: { startingAgilityBonus: 2, startingStrengthBonus: 2, startingHitPoints: "1d8" },
  Crocodile: { startingToughnessBonus: 1, startingStrengthBonus: 3, startingHitPoints: "1d10" },
  "Bilge Rat": { startingToughnessBonus: 2, startingAgilityBonus: 3, startingHitPoints: "1d2" },
  "Lucky Parrot": { startingPresenceBonus: 2, startingAgilityBonus: 1, startingHitPoints: "1d2", luckDie: "1d6" },
  "Clever Monkey": {
    startingPresenceBonus: 0,
    startingAgilityBonus: 2,
    startingStrengthBonus: -1,
    startingHitPoints: "1d6",
    startingWeaponTableFormula: "1d10",
  },
};

// Applied after the -3 floor, as the Tall Tale macro adds it to the finished score.
const VARIANT_ABILITY_ADJUSTMENTS = {
  "Electric Eel": { agility: 1 },
};

// The system gives these items transfer effects that add the same ability modifiers the tables above hold.
export const ITEMS_WITH_TABLED_ABILITY_EFFECTS = [...Object.keys(SENTIENT_ANIMALS), ...Object.keys(VARIANT_ABILITY_ADJUSTMENTS)];

// The Tall Tale macro marks rituals and relics granted by these as innate powers, not carried equipment.
export const INNATE_RITUAL_SOURCES = ["Foul Fowl", "The Great Old One"];

export const VARIANT_ROLE = {
  NONE: "none",
  NAMING: "naming",
  IDENTITY: "identity",
};

const parseBonus = (bonus) => parseInt(bonus, 10) || 0;

export const abilityModifier = (diceTotal, classBonus) => {
  const band = ABILITY_SCORE_BANDS.find(({ highestTotal }) => diceTotal <= highestTotal);
  const modifier = (band?.modifier ?? TOP_BAND_MODIFIER) + parseBonus(classBonus);
  return Math.max(LOWEST_ABILITY_MODIFIER, modifier);
};

export const abilityScore = (diceTotal, ability, stats) =>
  abilityModifier(diceTotal, stats.bonuses[ability]) + (stats.abilityAdjustments[ability] ?? 0);

export const hitPoints = (die, toughness) => Math.max(LOWEST_HIT_POINTS, die + toughness);

/** Scores to store on the actor so that, once item effects add their modifiers back, the sheet shows `scores`. */
export const storedAbilityScores = (scores, effectModifiers) =>
  Object.fromEntries(Object.entries(scores).map(([ability, score]) => [ability, score - (effectModifiers[ability] ?? 0)]));

const sentientAnimalName = (variantNames) => variantNames.find((name) => name in SENTIENT_ANIMALS);

const abilityAdjustments = (variantNames) =>
  variantNames.reduce((adjustments, name) => {
    for (const [ability, amount] of Object.entries(VARIANT_ABILITY_ADJUSTMENTS[name] ?? {})) {
      adjustments[ability] = (adjustments[ability] ?? 0) + amount;
    }
    return adjustments;
  }, {});

const statSource = ({ cls, baseClass, variantNames, needsBaseClass }) => {
  const animal = sentientAnimalName(variantNames);
  if (animal) {
    return { ...cls.system, ...ANIMAL_DEFAULTS, ...SENTIENT_ANIMALS[animal] };
  }
  if (needsBaseClass && baseClass) {
    return baseClass.system;
  }
  return cls.system;
};

export const classStats = ({ cls, baseClass, variantNames }) => {
  const needsBaseClass = Boolean(cls.system.requireBaseClass) && !variantNames.includes(SENTIENT_ANIMAL);
  const source = statSource({ cls, baseClass, variantNames, needsBaseClass });
  return {
    abilityFormula: source.startingAbilityScoreFormula || DEFAULT_ABILITY_FORMULA,
    bonuses: Object.fromEntries(ABILITIES.map((ability) => [ability, parseBonus(source[BONUS_FIELDS[ability]])])),
    abilityAdjustments: abilityAdjustments(variantNames),
    hpFormula: source.startingHitPoints || "",
    luckDie: source.luckDie || "",
    weaponFormula: source.startingWeaponTableFormula || "",
    armorFormula: source.startingArmorTableFormula || "",
    hatFormula: source.startingHatTableFormula || "",
    extraResourceFormula: source.extraResourceFormula || "",
    needsBaseClass,
  };
};

export const clothingFormula = (stats, hasRelic) => {
  if (!stats.armorFormula) {
    return "";
  }
  return hasRelic ? RELIC_CLOTHING_FORMULA : stats.armorFormula;
};

export const classIdentity = ({ cls, variantItems }) => {
  const portrait = variantItems.findLast(({ role }) => role === VARIANT_ROLE.IDENTITY);
  return {
    name: [cls.name, ...variantItems.map(({ name }) => name)].join(" - "),
    img: portrait?.img ?? cls.img,
  };
};
