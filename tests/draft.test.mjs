import { test } from "node:test";
import assert from "node:assert/strict";
import { EMPTY_ENTRIES_BY_STEP, rollBaseClass, rollClass, unfilledEntries } from "../scripts/draft.js";
import { VARIANT_ROLE } from "../scripts/rules.js";

const landlubberOnly = [{ pack: "pirateborg.class-landlubber", item: { name: "Landlubber", requireBaseClass: false } }];

test("rolling a class when no allowed class can be rolled asks the player to choose one", async () => {
  await assert.rejects(rollClass({}, landlubberOnly), {
    message: "No class can be rolled from the classes the GM allows. Choose one instead.",
  });
});

test("rolling a base class when no allowed class can be rolled asks the player to choose one", async () => {
  await assert.rejects(rollBaseClass({}, landlubberOnly), {
    message: "No class can be rolled from the classes the GM allows. Choose one instead.",
  });
});

const pick = (label, { face = null, children = [] } = {}) => ({
  label,
  face,
  children,
  items: [],
  bonusItems: [],
  variantRole: VARIANT_ROLE.NONE,
});
const numberSlot = (label, value = null) => ({ label, value });
const loadout = (picks = []) => ({ items: [], picks });

const brute = { name: "Brute", system: { requireBaseClass: false } };
const hauntedSoul = { name: "Haunted Soul", system: { requireBaseClass: true } };
const swashbuckler = { name: "Swashbuckler", system: { requireBaseClass: false } };

const emptyDraft = () => ({
  gear: [pick("Container"), pick("Cheap gear"), pick("Fancy gear")],
  characterClass: null,
  baseClass: null,
  classLoadout: loadout(),
  baseClassLoadout: loadout(),
  equipment: {},
  abilities: [numberSlot("Strength"), numberSlot("Agility")],
  hitPoints: null,
  luck: null,
  name: "",
  background: pick("Background"),
  silver: null,
  traits: [pick("Distinctive flaw")],
});

const filledDraft = () => ({
  gear: [pick("Container", { face: 1 }), pick("Cheap gear", { face: 12, children: [pick("d10 Pets", { face: 5 })] })],
  characterClass: brute,
  baseClass: null,
  classLoadout: loadout([pick("Starting feature", { face: 2 })]),
  baseClassLoadout: loadout(),
  equipment: { weapon: null, clothing: pick("Clothing", { face: 3 }), hat: pick("Hat", { face: 7 }) },
  abilities: [numberSlot("Strength", 11), numberSlot("Agility", 8)],
  hitPoints: numberSlot("Hit points", 9),
  luck: numberSlot("Devil's luck", 2),
  name: "Anne Bonny",
  background: pick("Background", { face: 40 }),
  silver: numberSlot("Silver", 50),
  traits: [pick("Distinctive flaw", { face: 6 })],
});

const emptyLabelsByStep = (draft) =>
  Object.fromEntries(
    Object.entries(EMPTY_ENTRIES_BY_STEP).map(([step, emptyEntries]) => [step, emptyEntries(draft).map(({ label }) => label)]),
  );

test("an empty draft reports each entry on its own step", () => {
  const draft = emptyDraft();

  const labels = emptyLabelsByStep(draft);

  assert.deepEqual(labels, {
    gear: ["Container", "Cheap gear", "Fancy gear"],
    class: ["Class"],
    abilities: ["Strength", "Agility"],
    background: ["Name", "Background", "Distinctive flaw"],
    review: [],
  });
});

test("a rolled pick reports the empty sub-rolls its result revealed, not itself", () => {
  const draft = emptyDraft();
  draft.gear[1] = pick("Cheap gear", { face: 12, children: [pick("d10 Pets")] });
  draft.gear[2] = pick("Fancy gear", { face: 4, children: [pick("Relic", { face: 3, children: [pick("Curse")] })] });

  const labels = emptyLabelsByStep(draft).gear;

  assert.deepEqual(labels, ["Container", "d10 Pets", "Curse"]);
});

test("a class that requires a base class reports the base class after its own rolls", () => {
  const draft = emptyDraft();
  draft.characterClass = hauntedSoul;
  draft.classLoadout = loadout([pick("Ailments")]);

  const labels = emptyLabelsByStep(draft).class;

  assert.deepEqual(labels, ["Ailments", "Base class"]);
});

test("a class without a base class reports its rolls and equipment only", () => {
  const draft = emptyDraft();
  draft.characterClass = brute;
  draft.classLoadout = loadout([pick("Starting feature")]);
  draft.equipment = { weapon: null, clothing: pick("Clothing"), hat: pick("Hat") };

  const labels = emptyLabelsByStep(draft).class;

  assert.deepEqual(labels, ["Starting feature", "Clothing", "Hat"]);
});

test("a chosen base class is no longer reported, its own rolls are", () => {
  const draft = emptyDraft();
  draft.characterClass = hauntedSoul;
  draft.classLoadout = loadout([pick("Ailments", { face: 1 })]);
  draft.baseClass = swashbuckler;
  draft.baseClassLoadout = loadout([pick("Starting feature")]);

  const labels = emptyLabelsByStep(draft).class;

  assert.deepEqual(labels, ["Starting feature"]);
});

test("hit points, devil's luck and silver are reported once their dice are known", () => {
  const draft = emptyDraft();
  draft.characterClass = brute;
  draft.hitPoints = numberSlot("Hit points");
  draft.luck = numberSlot("Devil's luck");
  draft.background = pick("Background", { face: 40 });
  draft.silver = numberSlot("Silver");

  const labels = emptyLabelsByStep(draft);

  assert.deepEqual(labels.abilities, ["Strength", "Agility", "Hit points", "Devil's luck"]);
  assert.deepEqual(labels.background, ["Name", "Silver", "Distinctive flaw"]);
});

test("a filled draft reports nothing left on any step", () => {
  const draft = filledDraft();

  const labels = emptyLabelsByStep(draft);

  assert.deepEqual(labels, { gear: [], class: [], abilities: [], background: [], review: [] });
});

test("unfilled entries list every step's empty labels in step order", () => {
  const draft = emptyDraft();

  const labels = unfilledEntries(draft);

  assert.deepEqual(labels, ["Container", "Cheap gear", "Fancy gear", "Class", "Strength", "Agility", "Name", "Background", "Distinctive flaw"]);
});

test("a filled draft has no unfilled entries", () => {
  const draft = filledDraft();

  const labels = unfilledEntries(draft);

  assert.deepEqual(labels, []);
});
