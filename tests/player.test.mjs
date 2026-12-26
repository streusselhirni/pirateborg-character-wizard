import assert from "node:assert/strict";
import { test } from "node:test";

import { isLoginPrompt, selectFirstCharacter } from "../scripts/player.js";

const createUser = (properties = {}) => ({
  isGM: false,
  character: null,
  async update({ character }) {
    this.character = character;
  },
  ...properties,
});

test("the player's own settings opened during login are the login prompt", () => {
  const user = createUser();
  assert.equal(isLoginPrompt({ document: user }, { ready: false, user }), true);
});

test("settings opened by the player later are not the login prompt", () => {
  const user = createUser();
  assert.equal(isLoginPrompt({ document: user }, { ready: true, user }), false);
});

test("a player's first character becomes the selected one", async () => {
  const user = createUser();
  await selectFirstCharacter({ id: "roos", type: "character" }, user);
  assert.equal(user.character, "roos");
});

test("a second character does not replace the selected one", async () => {
  const user = createUser({ character: "roos" });
  await selectFirstCharacter({ id: "spare", type: "character" }, user);
  assert.equal(user.character, "roos");
});

test("other actors, such as ships, are never selected", async () => {
  const user = createUser();
  await selectFirstCharacter({ id: "sloop", type: "vehicle" }, user);
  assert.equal(user.character, null);
});

test("characters the GM creates are not selected for the GM", async () => {
  const user = createUser({ isGM: true });
  await selectFirstCharacter({ id: "npc", type: "character" }, user);
  assert.equal(user.character, null);
});
