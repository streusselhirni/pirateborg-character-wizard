import { INNATE_RITUAL_SOURCES, VARIANT_ROLE, VARIANT_TABLES } from "./rules.js";

const ROLL_TABLE_DOCUMENT = "RollTable";

const compendiumApi = () => game.pirateborg.api.compendium;
const generatorApi = () => game.pirateborg.api.characterGenerator;

const splitLines = (text) =>
  (text ?? "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

const loadRollTable = async (tableRef) => {
  const [pack, name] = compendiumApi().compendiumInfoFromString(tableRef);
  const table = await compendiumApi().findCompendiumItem(pack, name);
  if (!table) {
    throw new Error(`Character wizard: roll table "${name}" not found in compendium "${pack}" (reference "${tableRef}")`);
  }
  return table;
};

const pinToLowestFace = () => "max1";

const pinToHighestFace = (die) => `min${die.faces}`;

// Foundry's evaluate({ minimize, maximize }) skips keep/drop modifiers (4d6dl gives 4-24), so every die is pinned instead.
const pinnedTotal = async (formula, pinFace) => {
  const roll = new Roll(formula);
  for (const die of roll.dice) {
    die.modifiers.unshift(pinFace(die));
  }
  return (await roll.evaluate()).total;
};

const formulaRange = async (formula) => ({
  min: await pinnedTotal(formula, pinToLowestFace),
  max: await pinnedTotal(formula, pinToHighestFace),
});

const isTextResult = (result) => result.type === CONST.TABLE_RESULT_TYPES.TEXT;

const isRollTableResult = (result) =>
  Boolean(result.documentUuid) && foundry.utils.parseUuid(result.documentUuid)?.type === ROLL_TABLE_DOCUMENT;

const rangeLabel = ([low, high]) => (low === high ? `${low}` : `${low}-${high}`);

const choiceLabel = (results) => {
  const documentResults = results.filter((result) => !isTextResult(result));
  const shownResults = documentResults.length ? documentResults : results;
  return shownResults.map((result) => game.pirateborg.api.utils.getResultText(result)).join(", ");
};

const tableChoices = (table, { min, max }) => {
  const resultsByRange = new Map();
  for (const result of table.results.filter(({ range: [low, high] }) => high >= min && low <= max)) {
    const key = rangeLabel(result.range);
    resultsByRange.set(key, [...(resultsByRange.get(key) ?? []), result]);
  }
  return [...resultsByRange.entries()]
    .map(([key, results]) => ({ range: results[0].range, key, results }))
    .sort((first, second) => first.range[0] - second.range[0])
    .map(({ range: [low, high], key, results }) => ({ face: Math.max(low, min), low, high, label: `${key}: ${choiceLabel(results)}` }));
};

/**
 * @param {object} definition
 * @param {string} definition.label
 * @param {RollTable} definition.table
 * @param {string} [definition.formula] dice formula; defaults to the table's own
 * @param {string} [definition.variantRole] VARIANT_ROLE value
 * @param {boolean} [definition.innateRituals] invokables drawn here are innate powers, not equipment
 */
const createPick = async ({ label, table, formula = table.formula, variantRole = VARIANT_ROLE.NONE, innateRituals = false }) => ({
  id: foundry.utils.randomID(),
  label,
  table,
  formula,
  choices: tableChoices(table, await formulaRange(formula)),
  face: null,
  selectedFace: null,
  items: [],
  bonusItems: [],
  children: [],
  variantRole,
  innateRituals,
});

export const createPickFromRef = async ({ tableRef, ...definition }) => createPick({ ...definition, table: await loadRollTable(tableRef) });

const picksForRollLine = async (line, options) => {
  const [pack, name, quantity = 1] = compendiumApi().compendiumInfoFromString(line);
  const table = await loadRollTable(`${pack};${name}`);
  return Promise.all(Array.from({ length: Number(quantity) }, () => createPick({ ...options, label: table.name, table })));
};

const rollLinePicks = async (rollLines, options) =>
  (await Promise.all(splitLines(rollLines).map((line) => picksForRollLine(line, options)))).flat();

const bonusRollPicks = async (items) =>
  (
    await Promise.all(
      items.map((item) => rollLinePicks(item.startingBonusRolls, { innateRituals: INNATE_RITUAL_SOURCES.includes(item.name) })),
    )
  ).flat();

const variantPicks = (items) =>
  Promise.all(
    items
      .filter((item) => item.name in VARIANT_TABLES)
      .map(async (item) => {
        const table = await loadRollTable(VARIANT_TABLES[item.name]);
        return createPick({ label: table.name, table, variantRole: VARIANT_ROLE.IDENTITY });
      }),
  );

const nestedTablePicks = (results, parent) =>
  Promise.all(
    results.map(async (result) => {
      const table = await fromUuid(result.documentUuid);
      return createPick({ label: table.name, table, variantRole: parent.variantRole, innateRituals: parent.innateRituals });
    }),
  );

// Keeping the id lets the item's chip open the compendium original; the system nulls _id when it creates the actor.
const asInnateRitual = (item) =>
  item.type === CONFIG.PB.itemTypes.invokable ? item.clone({ "system.isEquipment": false }, { keepId: true }) : item;

const applyResults = async (pick, face, results) => {
  const tableResults = results.filter(isRollTableResult);
  const drawnItems = await compendiumApi().findTableItems(results.filter((result) => !isRollTableResult(result)));
  const items = pick.innateRituals ? drawnItems.map(asInnateRitual) : drawnItems;
  const bonusItems = await generatorApi().findStartingBonusItems(items);
  const children = [
    ...(await nestedTablePicks(tableResults, pick)),
    ...(await bonusRollPicks([...items, ...bonusItems])),
    ...(await variantPicks(items)),
  ];
  const selectedFace = pick.choices.find(({ low, high }) => face >= low && face <= high)?.face ?? null;
  Object.assign(pick, { face, selectedFace, items, bonusItems, children });
};

export const rollPick = async (pick) => {
  const { roll, results } = await pick.table.roll({ roll: new Roll(pick.formula), recursive: false });
  await applyResults(pick, roll.total, results);
};

export const selectPick = (pick, face) => applyResults(pick, face, pick.table.getResultsForRoll(face));

const ABILITY_EFFECT_KEY = /^system\.abilities\.(\w+)\.value$/;

const abilityOf = ({ key }) => key.match(ABILITY_EFFECT_KEY)?.[1];

const isAbilityModifier = (change) => change.mode === CONST.ACTIVE_EFFECT_MODES.ADD && Boolean(abilityOf(change));

/** @returns {Record<string, number>} what the items' transfer effects add to each ability once on an actor */
export const abilityEffectModifiers = (items) =>
  items
    .flatMap((item) => item.effects.filter((effect) => effect.transfer && !effect.disabled))
    .flatMap((effect) => effect.changes.filter(isAbilityModifier))
    .reduce((modifiers, change) => {
      const ability = abilityOf(change);
      modifiers[ability] = (modifiers[ability] ?? 0) + Number(change.value);
      return modifiers;
    }, {});

export const pickItems = (pick) => [...pick.items, ...pick.bonusItems, ...pick.children.flatMap(pickItems)];

export const findPick = (picks, id) => {
  for (const pick of picks) {
    const found = pick.id === id ? pick : findPick(pick.children, id);
    if (found) {
      return found;
    }
  }
  return undefined;
};

export const variantItems = (picks) =>
  picks.flatMap((pick) => {
    if (pick.variantRole === VARIANT_ROLE.NONE) {
      return [];
    }
    const own = pick.items.slice(0, 1).map(({ name, img }) => ({ name, img, role: pick.variantRole }));
    return [...own, ...variantItems(pick.children)];
  });

/**
 * Fixed starting items of a class plus the picks its rolls call for.
 * @param {PBItem} cls
 * @param {string} variantRole role of the class's own starting rolls
 */
export const createClassLoadout = async (cls, variantRole) => {
  const startingItems = await compendiumApi().findItemsFromCompendiumString(cls.startingItems ?? "");
  const items = [...startingItems, ...(await generatorApi().findStartingBonusItems(startingItems))];
  const picks = [
    ...(await rollLinePicks(cls.startingRolls, { variantRole })),
    ...(await variantPicks([cls])),
    ...(await bonusRollPicks(items)),
  ];
  return { items, picks };
};

export const EMPTY_LOADOUT = Object.freeze({ items: [], picks: [] });

export const createNumberSlot = async ({ key, label, formula, value = null }) => {
  const { min, max } = await formulaRange(formula);
  const keepsValue = value !== null && value >= min && value <= max;
  return { id: foundry.utils.randomID(), key, label, formula, min, max, value: keepsValue ? value : null };
};

export const rollNumber = async (slot) => {
  slot.value = (await new Roll(slot.formula).evaluate()).total;
};

export const setNumber = (slot, rawValue) => {
  const value = Number.parseInt(rawValue, 10);
  slot.value = Number.isNaN(value) ? null : Math.clamp(value, slot.min, slot.max);
};
