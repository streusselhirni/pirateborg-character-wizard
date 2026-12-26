import {
  ABILITIES,
  DEFAULT_ABILITY_FORMULA,
  ITEMS_WITH_TABLED_ABILITY_EFFECTS,
  VARIANT_ROLE,
  abilityScore,
  classIdentity,
  classStats,
  clothingFormula,
  hitPoints,
  storedAbilityScores,
} from "./rules.js";
import {
  EMPTY_LOADOUT,
  abilityEffectModifiers,
  createClassLoadout,
  createNumberSlot,
  createPickFromRef,
  findPick,
  pickItems,
  rollNumber,
  rollPick,
  variantItems,
} from "./picks.js";

const CREATION_PACK = "pirateborg.rolls-character-creation";
const LANDLUBBER_PACK = "pirateborg.class-landlubber";

// The sheet numbers the classes in this order (d6, or d8 with the optional classes).
const SHEET_CLASS_ORDER = [
  "pirateborg.class-brute",
  "pirateborg.class-rapscallion",
  "pirateborg.class-buccaneer",
  "pirateborg.class-swashbuckler",
  "pirateborg.class-zealot",
  "pirateborg.class-sorcerer",
  "pirateborg.class-haunted-soul",
  "pirateborg.class-tall-tale",
];

// shortcut: ignores a class's startingBaseTables / rollBaseTables overrides (no core class sets them), honour them when a module class needs it.
const GEAR_TABLES = [
  { label: "Container", tableRef: `${CREATION_PACK};d6 Container` },
  { label: "Cheap gear", tableRef: `${CREATION_PACK};d12 Cheap gear` },
  { label: "Fancy gear", tableRef: `${CREATION_PACK};d12 Fancy gear` },
];

const BACKGROUND_TABLE = { label: "Background", tableRef: `${CREATION_PACK};d100 Backgrounds` };

const TRAIT_TABLES = [
  { label: "Distinctive flaw", tableRef: `${CREATION_PACK};d20 Distinctive Flaws` },
  { label: "Physical trademark", tableRef: `${CREATION_PACK};d20 Physical Trademark` },
  { label: "Idiosyncrasy", tableRef: `${CREATION_PACK};d20 Idiosyncrasies` },
  { label: "Unfortunate incident or condition", tableRef: `${CREATION_PACK};d20 Unfortunate Incidents & Conditions` },
  { label: "Thing of importance", tableRef: `${CREATION_PACK};d100 Thing of Importance` },
];

const generatorConfig = () => game.pirateborg.config.characterGenerator;
const compendiumApi = () => game.pirateborg.api.compendium;
const generatorApi = () => game.pirateborg.api.characterGenerator;

const EQUIPMENT_SLOTS = [
  { key: "weapon", label: "Weapon", tableRef: () => generatorConfig().weaponsRollTable, formula: ({ stats }) => stats.weaponFormula },
  {
    key: "clothing",
    label: "Clothing",
    tableRef: () => generatorConfig().armorsRollTable,
    formula: ({ stats, hasRelic }) => clothingFormula(stats, hasRelic),
  },
  { key: "hat", label: "Hat", tableRef: () => generatorConfig().hatsRollTable, formula: ({ stats }) => stats.hatFormula },
];

const capitalize = (word) => word.charAt(0).toUpperCase() + word.slice(1);

/**
 * @typedef {{ pack: string, item: PBItem }} ClassOption
 */

const sheetPosition = ({ pack }) => {
  const position = SHEET_CLASS_ORDER.indexOf(pack);
  return position === -1 ? SHEET_CLASS_ORDER.length : position;
};

const isAllowedClassPack = (pack) => {
  const allowedClasses = game.settings.get("pirateborg", "allowedCharacterGeneratorClasses");
  return allowedClasses[pack] === undefined || Boolean(allowedClasses[pack]);
};

/** @returns {Promise<ClassOption[]>} the classes the GM allows in the system's Tavern, in sheet order */
export const loadAllowedClasses = async () => {
  const packs = compendiumApi().findClassPacks().filter(isAllowedClassPack);
  const classes = await Promise.all(packs.map(async (pack) => ({ pack, item: await compendiumApi().classItemFromPack(pack) })));
  return classes
    .filter(({ item }) => item)
    .sort((first, second) => sheetPosition(first) - sheetPosition(second) || first.item.name.localeCompare(second.item.name));
};

/** Landlubber is chosen, not rolled: the sheet rolls d6/d8 over the real classes. */
export const classRollPool = (classes) => classes.filter(({ pack }) => pack !== LANDLUBBER_PACK);

export const baseClassPool = (classes) => classRollPool(classes).filter(({ item }) => !item.requireBaseClass);

const rollFromPool = async (pool) => {
  if (!pool.length) {
    throw new Error("No class can be rolled from the classes the GM allows. Choose one instead.");
  }
  const roll = await new Roll(`1d${pool.length}`).evaluate();
  return pool[roll.total - 1];
};

export const createDraft = async () => ({
  gear: await Promise.all(GEAR_TABLES.map(createPickFromRef)),
  characterClass: null,
  baseClass: null,
  classLoadout: EMPTY_LOADOUT,
  baseClassLoadout: EMPTY_LOADOUT,
  equipment: {},
  abilities: await Promise.all(
    ABILITIES.map((key) => createNumberSlot({ key, label: capitalize(key), formula: DEFAULT_ABILITY_FORMULA })),
  ),
  hitPoints: null,
  luck: null,
  name: "",
  background: await createPickFromRef(BACKGROUND_TABLE),
  silver: null,
  traits: await Promise.all(TRAIT_TABLES.map(createPickFromRef)),
});

export const currentStats = (draft) =>
  draft.characterClass
    ? classStats({
        cls: draft.characterClass,
        baseClass: draft.baseClass,
        variantNames: variantItems(draft.classLoadout.picks).map(({ name }) => name),
      })
    : undefined;

const backgroundItem = (draft) => pickItems(draft.background).find((item) => item.type === CONFIG.PB.itemTypes.background);

const hasRelic = (draft) => [...draft.gear, draft.background, ...draft.traits].flatMap(pickItems).some((item) => item.isAncientRelic);

const equipmentPicks = (draft) => Object.values(draft.equipment).filter(Boolean);

const classPicks = (draft) => [...draft.classLoadout.picks, ...draft.baseClassLoadout.picks];

const allPicks = (draft) => [...draft.gear, ...classPicks(draft), ...equipmentPicks(draft), draft.background, ...draft.traits];

const numberSlots = (draft) => [...draft.abilities, draft.hitPoints, draft.luck, draft.silver].filter(Boolean);

/** Keeps a slot whose formula is unchanged, so earlier rolls survive unrelated choices. */
const numberSlotFor = async (slot, { key, label, formula }) => {
  if (!formula) {
    return null;
  }
  if (slot?.formula === formula) {
    return slot;
  }
  return createNumberSlot({ key, label, formula, value: slot?.value ?? null });
};

const pickFor = async (pick, { label, tableRef, formula }) => {
  if (!formula) {
    return null;
  }
  if (pick?.formula === formula) {
    return pick;
  }
  return createPickFromRef({ label, tableRef, formula });
};

const reconcileEquipment = async (draft, stats) => {
  const context = { stats, hasRelic: hasRelic(draft) };
  const entries = await Promise.all(
    EQUIPMENT_SLOTS.map(async ({ key, label, tableRef, formula }) => [
      key,
      await pickFor(draft.equipment[key], { label, tableRef: tableRef(), formula: stats ? formula(context) : "" }),
    ]),
  );
  return Object.fromEntries(entries);
};

/** Rebuilds every slot whose dice depend on class, base class, variant, relic or background choices. */
export const reconcileDerivedSlots = async (draft) => {
  const stats = currentStats(draft);
  if (!stats?.needsBaseClass) {
    draft.baseClass = null;
    draft.baseClassLoadout = EMPTY_LOADOUT;
  }
  draft.equipment = await reconcileEquipment(draft, stats);
  draft.abilities = await Promise.all(
    draft.abilities.map((slot) =>
      numberSlotFor(slot, { key: slot.key, label: slot.label, formula: stats?.abilityFormula ?? DEFAULT_ABILITY_FORMULA }),
    ),
  );
  draft.hitPoints = await numberSlotFor(draft.hitPoints, { label: "Hit points", formula: stats?.hpFormula ?? "" });
  draft.luck = await numberSlotFor(draft.luck, { label: "Devil's luck", formula: stats?.luckDie ?? "" });
  draft.silver = await numberSlotFor(draft.silver, { label: "Silver", formula: backgroundItem(draft)?.startingGold ?? "" });
};

export const chooseClass = async (draft, cls) => {
  draft.characterClass = cls;
  draft.baseClass = null;
  draft.classLoadout = await createClassLoadout(cls, cls.requireBaseClass ? VARIANT_ROLE.NAMING : VARIANT_ROLE.NONE);
  draft.baseClassLoadout = EMPTY_LOADOUT;
};

export const chooseBaseClass = async (draft, baseClass) => {
  draft.baseClass = baseClass;
  draft.baseClassLoadout = await createClassLoadout(baseClass, VARIANT_ROLE.NONE);
};

/** @param {ClassOption[]} classes */
export const rollClass = async (draft, classes) => chooseClass(draft, (await rollFromPool(classRollPool(classes))).item);

/** @param {ClassOption[]} classes */
export const rollBaseClass = async (draft, classes) => chooseBaseClass(draft, (await rollFromPool(baseClassPool(classes))).item);

export const rollName = async (draft) => {
  draft.name = await generatorApi().rollName();
};

export const requirePick = (draft, id) => {
  const pick = findPick(allPicks(draft), id);
  if (!pick) {
    throw new Error(`Character wizard: no table pick with id "${id}" in the current draft`);
  }
  return pick;
};

export const requireNumberSlot = (draft, id) => {
  const slot = numberSlots(draft).find((candidate) => candidate.id === id);
  if (!slot) {
    throw new Error(`Character wizard: no number slot with id "${id}" in the current draft`);
  }
  return slot;
};

/**
 * @typedef {{ label: string, roll: (classes: ClassOption[]) => Promise<void> }} EmptyEntry
 */

/** @returns {EmptyEntry[]} the pick itself while unrolled, else the unrolled sub-rolls its result revealed */
const emptyPickEntries = (pick) =>
  pick.face === null ? [{ label: pick.label, roll: () => rollPick(pick) }] : pick.children.flatMap(emptyPickEntries);

const emptyNumberEntries = (slots) =>
  slots.filter((slot) => slot && slot.value === null).map((slot) => ({ label: slot.label, roll: () => rollNumber(slot) }));

const classEntries = (draft) => (draft.characterClass ? [] : [{ label: "Class", roll: (classes) => rollClass(draft, classes) }]);

const needsBaseClassChoice = (draft) => Boolean(currentStats(draft)?.needsBaseClass) && !draft.baseClass;

const baseClassEntries = (draft) =>
  needsBaseClassChoice(draft) ? [{ label: "Base class", roll: (classes) => rollBaseClass(draft, classes) }] : [];

const nameEntries = (draft) => (draft.name.trim() ? [] : [{ label: "Name", roll: () => rollName(draft) }]);

/** What each wizard step still leaves to roll or choose, in step order and in page order within a step. */
export const EMPTY_ENTRIES_BY_STEP = {
  gear: (draft) => draft.gear.flatMap(emptyPickEntries),
  class: (draft) => [
    ...classEntries(draft),
    ...draft.classLoadout.picks.flatMap(emptyPickEntries),
    ...baseClassEntries(draft),
    ...draft.baseClassLoadout.picks.flatMap(emptyPickEntries),
    ...equipmentPicks(draft).flatMap(emptyPickEntries),
  ],
  abilities: (draft) => emptyNumberEntries([...draft.abilities, draft.hitPoints, draft.luck]),
  background: (draft) => [
    ...nameEntries(draft),
    ...emptyPickEntries(draft.background),
    ...emptyNumberEntries([draft.silver]),
    ...draft.traits.flatMap(emptyPickEntries),
  ],
  review: () => [],
};

export const unfilledEntries = (draft) =>
  Object.values(EMPTY_ENTRIES_BY_STEP)
    .flatMap((emptyEntries) => emptyEntries(draft))
    .map(({ label }) => label);

// Rolls reveal sub-rolls, so each pass looks again; the bound stops a table that points back at itself from looping forever.
const MAX_ROLL_PASSES = 10;

/** Rolls every empty entry of a step and the sub-rolls those rolls reveal; rolled or chosen entries stay as they are. */
export const rollEmptyEntries = async (draft, stepId, classes) => {
  for (let pass = 0; pass < MAX_ROLL_PASSES; pass += 1) {
    const entries = EMPTY_ENTRIES_BY_STEP[stepId](draft);
    if (!entries.length) {
      return;
    }
    for (const entry of entries) {
      await entry.roll(classes);
    }
    await reconcileDerivedSlots(draft);
  }
};

/** Ability modifiers as they will land on the sheet; before a class is chosen, without class bonuses. */
export const abilityScores = (draft) => {
  const stats = currentStats(draft) ?? { bonuses: {}, abilityAdjustments: {} };
  return Object.fromEntries(
    draft.abilities.filter(({ value }) => value !== null).map(({ key, value }) => [key, abilityScore(value, key, stats)]),
  );
};

/** Only meaningful once unfilledEntries(draft) is empty. */
export const characterSummary = (draft) => {
  const cls = draft.characterClass;
  const abilities = abilityScores(draft);
  const identity = classIdentity({ cls, variantItems: variantItems(draft.classLoadout.picks) });
  // Keeping the ids lets the class chips open the compendium originals; the system nulls _id when it creates the actor.
  const baseClassItems = draft.baseClass ? [draft.baseClass.clone({ "system.isBaseClass": true }, { keepId: true })] : [];
  return {
    name: draft.name.trim(),
    className: identity.name,
    actorImg: identity.img,
    abilities,
    hitPoints: hitPoints(draft.hitPoints.value, abilities.toughness),
    luck: draft.luck.value,
    silver: draft.silver?.value ?? 0,
    items: [
      ...allPicks(draft).flatMap(pickItems),
      ...draft.classLoadout.items,
      ...draft.baseClassLoadout.items,
      ...baseClassItems,
      cls.clone({ name: identity.name }, { keepId: true }),
    ],
  };
};

const description = (draft) => {
  const traitItems = [draft.background, ...draft.traits].flatMap(pickItems);
  const text = generatorApi().generateDescription(draft.baseClass ?? draft.characterClass, traitItems);
  return draft.baseClass ? `<p>${draft.characterClass.flavorText}</p>${text}` : text;
};

const rollAtLeastZero = async (formula, data) => Math.max(0, (await new Roll(formula, data).evaluate()).total);

// The summary already counts these items' modifiers; their effects would add them a second time on the sheet.
const actorAbilityScores = ({ abilities, items }) =>
  storedAbilityScores(abilities, abilityEffectModifiers(items.filter(({ name }) => ITEMS_WITH_TABLED_ABILITY_EFFECTS.includes(name))));

/** Same shape as the system's rollCharacterForClass result, for createActorWithCharacter. */
const characterData = async (draft) => {
  const summary = characterSummary(draft);
  const spirit = summary.abilities.spirit;
  const stats = currentStats(draft);
  return {
    name: summary.name,
    actorImg: summary.actorImg,
    hitPoints: summary.hitPoints,
    luck: summary.luck,
    ...actorAbilityScores(summary),
    items: summary.items,
    description: description(draft),
    silver: summary.silver,
    powerUses: await rollAtLeastZero("1d4 + @spirit", { spirit }),
    extraResourceUses: await rollAtLeastZero(stats.extraResourceFormula || "0", { abilities: { spirit: { value: spirit } } }),
  };
};

export const createCharacterFromDraft = async (draft) => generatorApi().createActorWithCharacter(await characterData(draft));
