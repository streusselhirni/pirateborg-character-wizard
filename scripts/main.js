import { isLoginPrompt, selectFirstCharacter } from "./player.js";
import { CharacterWizard, TEMPLATE_ROOT } from "./wizard.js";

const OPEN_BUTTON_CLASS = "pbcw-open-button";
const TAVERN_BUTTON_SELECTOR = ".create-character-generator-button";

const PARTIALS = {
  "pbcw-pick": `${TEMPLATE_ROOT}/pick.hbs`,
  "pbcw-number": `${TEMPLATE_ROOT}/number.hbs`,
  "pbcw-items": `${TEMPLATE_ROOT}/items.hbs`,
};

const createOpenButton = () => {
  const button = document.createElement("button");
  button.type = "button";
  button.classList.add(OPEN_BUTTON_CLASS);
  button.innerHTML = '<i class="fas fa-skull-crossbones"></i> Character Wizard';
  button.addEventListener("click", () => new CharacterWizard().render({ force: true }));
  return button;
};

const addOpenButton = (app, html) => {
  if (!game.user.can("ACTOR_CREATE") || html.querySelector(`.${OPEN_BUTTON_CLASS}`)) {
    return;
  }
  const tavernButton = html.querySelector(TAVERN_BUTTON_SELECTOR);
  if (tavernButton) {
    tavernButton.after(createOpenButton());
  } else {
    html.querySelector(".header-actions")?.prepend(createOpenButton());
  }
};

const closeLoginPrompt = (userConfig) => {
  if (isLoginPrompt(userConfig, game)) {
    userConfig.close({ animate: false });
  }
};

const selectOwnFirstCharacter = (actor, _options, creatorId) => {
  if (creatorId === game.user.id) {
    selectFirstCharacter(actor, game.user);
  }
};

Hooks.once("init", () => foundry.applications.handlebars.loadTemplates(PARTIALS));
Hooks.on("renderActorDirectory", addOpenButton);
Hooks.on("renderUserConfig", closeLoginPrompt);
Hooks.on("createActor", selectOwnFirstCharacter);
