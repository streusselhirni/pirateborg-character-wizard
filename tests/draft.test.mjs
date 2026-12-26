import { test } from "node:test";
import assert from "node:assert/strict";
import { rollBaseClass, rollClass } from "../scripts/draft.js";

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
