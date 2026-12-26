import { hitPoints } from "./rules.js";
import { rollNumber, rollPick, selectPick, setNumber } from "./picks.js";
import {
  abilityScores,
  baseClassPool,
  characterSummary,
  chooseBaseClass,
  chooseClass,
  classRollPool,
  createCharacterFromDraft,
  createDraft,
  currentStats,
  EMPTY_ENTRIES_BY_STEP,
  loadAllowedClasses,
  reconcileDerivedSlots,
  requireNumberSlot,
  requirePick,
  rollBaseClass,
  rollClass,
  rollEmptyEntries,
  rollName,
  unfilledEntries,
} from "./draft.js";

const { HandlebarsApplicationMixin, ApplicationV2 } = foundry.applications.api;

export const MODULE_ID = "pirateborg-character-wizard";
export const TEMPLATE_ROOT = `modules/${MODULE_ID}/templates`;

// shortcut: English only, add lang/*.json when a table plays in another language.
const STEPS = [
  { id: "gear", title: "1. Gear", heading: "1. Gear", pages: "pg. 27" },
  { id: "class", title: "2. Class", heading: "2. Roll or choose a class" },
  { id: "abilities", title: "3. Abilities", heading: "3. Roll ability scores", pages: "pg. 28" },
  { id: "background", title: "4. Background", heading: "4. Roll background info", pages: "pg. 55–60" },
  { id: "review", title: "Review", heading: "Review" },
];

const signed = (number) => (number >= 0 ? `+${number}` : `${number}`);

const classOptionLabel = (option, rollPool) => {
  const sheetNumber = rollPool.indexOf(option) + 1;
  return sheetNumber > 0 ? `${sheetNumber}. ${option.item.name}` : option.item.name;
};

export class CharacterWizard extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "pirateborg-character-wizard-{id}",
    classes: ["pirateborg", "pbcw"],
    window: { title: "Character Wizard", icon: "fas fa-skull-crossbones", resizable: true },
    position: { width: 700, height: 780 },
    actions: {
      goToStep: CharacterWizard.#onGoToStep,
      rollPick: CharacterWizard.#onRollPick,
      rollNumber: CharacterWizard.#onRollNumber,
      rollName: CharacterWizard.#onRollName,
      rollClass: CharacterWizard.#onRollClass,
      rollBaseClass: CharacterWizard.#onRollBaseClass,
      rollStep: CharacterWizard.#onRollStep,
      showItem: CharacterWizard.#onShowItem,
      createCharacter: CharacterWizard.#onCreateCharacter,
    },
  };

  static PARTS = {
    wizard: { template: `${TEMPLATE_ROOT}/wizard.hbs`, scrollable: [".pbcw-body"] },
  };

  #draft;
  #classes;
  #stepIndex = 0;
  #creating = false;
  #updates = Promise.resolve();

  #changeHandlers = {
    selectPick: (target) => selectPick(requirePick(this.#draft, target.dataset.slotId), Number(target.value)),
    setNumber: (target) => setNumber(requireNumberSlot(this.#draft, target.dataset.slotId), target.value),
    setName: (target) => {
      this.#draft.name = target.value;
    },
    selectClass: (target) => chooseClass(this.#draft, this.#classOption(target.value).item),
    selectBaseClass: (target) => chooseBaseClass(this.#draft, this.#classOption(target.value).item),
  };

  async _prepareContext() {
    this.#classes ??= await loadAllowedClasses();
    this.#draft ??= await createDraft();
    const currentStep = STEPS[this.#stepIndex];
    return {
      steps: STEPS.map((step, index) => ({ ...step, index, active: index === this.#stepIndex })),
      step: currentStep.id,
      currentStep,
      canRollStep: EMPTY_ENTRIES_BY_STEP[currentStep.id](this.#draft).length > 0,
      hasPreviousStep: this.#stepIndex > 0,
      previousStep: this.#stepIndex - 1,
      hasNextStep: this.#stepIndex < STEPS.length - 1,
      nextStep: this.#stepIndex + 1,
      draft: this.#draft,
      ...this.#classContext(),
      classDescription: await this.#classDescription(),
      ...this.#abilityContext(),
      ...this.#reviewContext(),
    };
  }

  async #classDescription() {
    const description = this.#draft.characterClass?.system.description ?? "";
    const enriched = await foundry.applications.ux.TextEditor.implementation.enrichHTML(description);
    return foundry.utils.cleanHTML(enriched);
  }

  async _onFirstRender(context, options) {
    await super._onFirstRender(context, options);
    this.element.addEventListener("change", (event) => this.#onChange(event));
  }

  #classOption(pack) {
    const option = this.#classes.find((candidate) => candidate.pack === pack);
    if (!option) {
      throw new Error(`Character wizard: class compendium "${pack}" is not among the allowed classes`);
    }
    return option;
  }

  #classContext() {
    const draft = this.#draft;
    const rollPool = classRollPool(this.#classes);
    const stats = currentStats(draft);
    return {
      classRollDie: rollPool.length,
      classOptions: this.#classes.map((option) => ({
        pack: option.pack,
        label: classOptionLabel(option, rollPool),
        selected: option.item === draft.characterClass,
      })),
      baseClassRollDie: baseClassPool(this.#classes).length,
      baseClassOptions: this.#classes
        .filter(({ item }) => !item.requireBaseClass)
        .map((option) => ({ pack: option.pack, label: option.item.name, selected: option.item === draft.baseClass })),
      needsBaseClass: Boolean(stats?.needsBaseClass),
      classPicks: draft.classLoadout.picks,
      baseClassPicks: draft.baseClassLoadout.picks,
      classItems: [...draft.classLoadout.items, ...draft.baseClassLoadout.items],
      equipment: Object.values(draft.equipment).filter(Boolean),
    };
  }

  #abilityContext() {
    const draft = this.#draft;
    const scores = abilityScores(draft);
    const toughness = scores.toughness;
    const hitPointsDie = draft.hitPoints?.value ?? null;
    const canTotalHitPoints = hitPointsDie !== null && toughness !== undefined;
    return {
      abilityFormula: draft.abilities[0].formula,
      abilityRows: draft.abilities.map((slot) => ({
        slot,
        note: slot.key in scores ? signed(scores[slot.key]) : "",
      })),
      hitPointsNote: canTotalHitPoints ? `${signed(toughness)} Toughness = ${hitPoints(hitPointsDie, toughness)} HP` : "± Toughness",
    };
  }

  #reviewContext() {
    const unfilled = unfilledEntries(this.#draft);
    if (unfilled.length) {
      return { unfilled };
    }
    const summary = characterSummary(this.#draft);
    return {
      unfilled,
      summary: {
        ...summary,
        abilities: Object.entries(summary.abilities).map(([ability, score]) => ({ ability, score: signed(score) })),
      },
    };
  }

  // One at a time: a click during a slow roll would otherwise interleave with it on the same draft.
  #update(change) {
    this.#updates = this.#updates.then(() => this.#applyUpdate(change));
    return this.#updates;
  }

  async #applyUpdate(change) {
    try {
      await change();
      await reconcileDerivedSlots(this.#draft);
    } catch (error) {
      console.error(error);
      ui.notifications.error(`Character wizard: ${error.message}`);
    }
    this.render();
  }

  #onChange(event) {
    const handler = this.#changeHandlers[event.target.dataset?.change];
    if (handler) {
      this.#update(() => handler(event.target));
    }
  }

  static #onGoToStep(event, target) {
    this.#stepIndex = Number(target.dataset.step);
    this.render();
  }

  static #onRollPick(event, target) {
    return this.#update(() => rollPick(requirePick(this.#draft, target.dataset.slotId)));
  }

  static #onRollNumber(event, target) {
    return this.#update(() => rollNumber(requireNumberSlot(this.#draft, target.dataset.slotId)));
  }

  static #onRollName() {
    return this.#update(() => rollName(this.#draft));
  }

  static #onRollClass() {
    return this.#update(() => rollClass(this.#draft, this.#classes));
  }

  static #onRollBaseClass() {
    return this.#update(() => rollBaseClass(this.#draft, this.#classes));
  }

  static #onRollStep() {
    return this.#update(() => rollEmptyEntries(this.#draft, STEPS[this.#stepIndex].id, this.#classes));
  }

  static async #onShowItem(event, target) {
    const { uuid } = target.dataset;
    const item = await fromUuid(uuid);
    if (!item) {
      ui.notifications.warn(`Character wizard: cannot show "${target.textContent.trim()}", no item found at "${uuid}".`);
      return;
    }
    item.sheet.render({ force: true });
  }

  static async #onCreateCharacter() {
    const unfilled = unfilledEntries(this.#draft);
    if (unfilled.length) {
      ui.notifications.warn(`Still to roll or choose: ${unfilled.join(", ")}`);
      return;
    }
    if (this.#creating) {
      return;
    }
    this.#creating = true;
    try {
      const actor = await createCharacterFromDraft(this.#draft);
      actor.sheet.render({ force: true });
      await this.close();
    } catch (error) {
      console.error(error);
      ui.notifications.error(`Character wizard: could not create the character. ${error.message}`);
    } finally {
      this.#creating = false;
    }
  }
}
