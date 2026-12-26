import { test } from "node:test";
import assert from "node:assert/strict";
import {
  abilityModifier,
  abilityScore,
  classIdentity,
  classStats,
  clothingFormula,
  hitPoints,
  ITEMS_WITH_TABLED_ABILITY_EFFECTS,
  storedAbilityScores,
  VARIANT_ROLE,
} from "../scripts/rules.js";

const brute = {
  name: "Brute",
  img: "brute.png",
  system: {
    startingAbilityScoreFormula: "3d6",
    startingStrengthBonus: "+1",
    startingAgilityBonus: "",
    startingPresenceBonus: "-1",
    startingToughnessBonus: "+1",
    startingSpiritBonus: "-1",
    startingHitPoints: "1d12",
    luckDie: "1d2",
    startingWeaponTableFormula: "",
    startingArmorTableFormula: "1d10",
    startingHatTableFormula: "1d12",
    requireBaseClass: false,
  },
};

const tallTale = {
  name: "Tall Tale",
  img: "tall-tale.png",
  system: {
    startingAbilityScoreFormula: "",
    startingHitPoints: "",
    luckDie: "",
    startingWeaponTableFormula: "",
    startingArmorTableFormula: "",
    startingHatTableFormula: "",
    requireBaseClass: true,
  },
};

const hauntedSoul = { ...tallTale, name: "Haunted Soul", img: "haunted-soul.png" };

test("ability totals map to the sheet's score bands", () => {
  const totals = [3, 4, 5, 6, 7, 8, 9, 12, 13, 14, 15, 16, 17, 18];

  const modifiers = totals.map((total) => abilityModifier(total, 0));

  assert.deepEqual(modifiers, [-3, -3, -2, -2, -1, -1, 0, 0, 1, 1, 2, 2, 3, 3]);
});

test("class bonus is added to the band and floored at -3", () => {
  assert.equal(abilityModifier(18, "+1"), 4);
  assert.equal(abilityModifier(3, "-1"), -3);
  assert.equal(abilityModifier(10, ""), 0);
});

test("hit points never drop below 1", () => {
  assert.equal(hitPoints(2, -3), 1);
  assert.equal(hitPoints(8, 2), 10);
});

test("a normal class supplies its own formulas and bonuses", () => {
  const stats = classStats({ cls: brute, baseClass: null, variantNames: [] });

  assert.deepEqual(stats, {
    abilityFormula: "3d6",
    bonuses: { strength: 1, agility: 0, presence: -1, toughness: 1, spirit: -1 },
    abilityAdjustments: {},
    hpFormula: "1d12",
    luckDie: "1d2",
    weaponFormula: "",
    armorFormula: "1d10",
    hatFormula: "1d12",
    extraResourceFormula: "",
    needsBaseClass: false,
  });
});

test("a class requiring a base class takes its stats from the base class", () => {
  const stats = classStats({ cls: hauntedSoul, baseClass: brute, variantNames: ["Ghost"] });

  assert.equal(stats.needsBaseClass, true);
  assert.equal(stats.hpFormula, "1d12");
  assert.deepEqual(stats.bonuses, { strength: 1, agility: 0, presence: -1, toughness: 1, spirit: -1 });
});

test("a class requiring a base class has no formulas until one is chosen", () => {
  const stats = classStats({ cls: hauntedSoul, baseClass: null, variantNames: [] });

  assert.equal(stats.abilityFormula, "3d6");
  assert.equal(stats.hpFormula, "");
  assert.equal(stats.luckDie, "");
});

test("a sentient animal needs no base class and uses the animal's stats", () => {
  const stats = classStats({ cls: tallTale, baseClass: brute, variantNames: ["Sentient Animal", "Clever Monkey"] });

  assert.equal(stats.needsBaseClass, false);
  assert.equal(stats.hpFormula, "1d6");
  assert.equal(stats.luckDie, "1d4");
  assert.equal(stats.weaponFormula, "1d10");
  assert.equal(stats.armorFormula, "");
  assert.deepEqual(stats.bonuses, { strength: -1, agility: 2, presence: 0, toughness: -2, spirit: -2 });
});

test("the lucky parrot rolls a d6 devil's luck", () => {
  const stats = classStats({ cls: tallTale, baseClass: null, variantNames: ["Sentient Animal", "Lucky Parrot"] });

  assert.equal(stats.luckDie, "1d6");
  assert.equal(stats.hpFormula, "1d2");
});

test("an electric eel adds 1 agility after the floor", () => {
  const stats = classStats({ cls: tallTale, baseClass: brute, variantNames: ["Aquatic Mutant", "Electric Eel"] });

  assert.equal(abilityScore(10, "agility", stats), 1);
  assert.equal(abilityScore(3, "agility", stats), -2);
  assert.equal(abilityScore(10, "strength", stats), 1);
});

test("a relic limits clothing to a d6", () => {
  const stats = classStats({ cls: brute, baseClass: null, variantNames: [] });

  assert.equal(clothingFormula(stats, false), "1d10");
  assert.equal(clothingFormula(stats, true), "1d6");
});

test("a class without clothing gets none even with a relic", () => {
  const stats = classStats({ cls: tallTale, baseClass: null, variantNames: ["Sentient Animal", "Jaguar"] });

  assert.equal(clothingFormula(stats, true), "");
});

test("variant picks name the class and identity variants set the portrait", () => {
  const variantItems = [
    { name: "Aquatic Mutant", img: "aquatic-mutant.png", role: VARIANT_ROLE.IDENTITY },
    { name: "Shark", img: "shark.png", role: VARIANT_ROLE.IDENTITY },
  ];

  const identity = classIdentity({ cls: tallTale, variantItems });

  assert.deepEqual(identity, { name: "Tall Tale - Aquatic Mutant - Shark", img: "shark.png" });
});

test("naming variants rename the class but keep its portrait", () => {
  const variantItems = [{ name: "Ghost", img: "class-feature.png", role: VARIANT_ROLE.NAMING }];

  const identity = classIdentity({ cls: hauntedSoul, variantItems });

  assert.deepEqual(identity, { name: "Haunted Soul - Ghost", img: "haunted-soul.png" });
});

test("a plain class keeps its name and portrait", () => {
  assert.deepEqual(classIdentity({ cls: brute, variantItems: [] }), { name: "Brute", img: "brute.png" });
});

test("stored scores leave out what item effects add back, so the sheet shows the summary's scores", () => {
  const summaryScores = { strength: -3, agility: 3, presence: 0, toughness: -1, spirit: -2 };
  const cleverMonkeyEffect = { strength: -1, agility: 2 };

  const stored = storedAbilityScores(summaryScores, cleverMonkeyEffect);

  assert.deepEqual(stored, { strength: -2, agility: 1, presence: 0, toughness: -1, spirit: -2 });
});

test("scores without item effects are stored unchanged", () => {
  const summaryScores = { strength: 2, agility: 3, presence: 0, toughness: -1, spirit: 2 };

  assert.deepEqual(storedAbilityScores(summaryScores, {}), summaryScores);
});

test("the tabled animals and Electric Eel are the items whose effects the wizard already counts", () => {
  assert.deepEqual(ITEMS_WITH_TABLED_ABILITY_EFFECTS, [
    "Foul Fowl",
    "Jaguar",
    "Crocodile",
    "Bilge Rat",
    "Lucky Parrot",
    "Clever Monkey",
    "Electric Eel",
  ]);
});
