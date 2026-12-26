/** Foundry opens this window before the game is ready, for every player without a character. */
export const isLoginPrompt = (userConfig, game) => !game.ready && userConfig.document === game.user;

const isFirstCharacter = (actor, user) => actor.type === "character" && !user.isGM && !user.character;

export const selectFirstCharacter = async (actor, user) => {
  if (isFirstCharacter(actor, user)) {
    await user.update({ character: actor.id });
  }
};
