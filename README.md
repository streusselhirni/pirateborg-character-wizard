# Pirate Borg Character Wizard

A Foundry VTT module for the [Pirate Borg system](https://foundryvtt.com/packages/pirateborg) that walks a player through character creation in the order of the official PC creation sheet:

1. Gear: container, cheap gear, fancy gear (with pet, instrument and relic sub-rolls).
2. Class: roll d6/d8 or choose, including Haunted Soul and Tall Tale with their base class and variants, then class features, weapon, clothing and hat.
3. Abilities: five ability totals, hit points and devil's luck.
4. Background: name, background and silver, flaw, trademark, idiosyncrasy, incident, thing of importance.

Every table and every number can be rolled as often as you like or chosen directly. The finished character is created with the system's own Tavern code, so the actor looks exactly like one the Tavern makes.

**Roll everything left**, at the top of each step, fills every empty entry on that page and the sub-rolls those results reveal, and leaves what you already rolled or chose alone.

Click any rolled or chosen item to open its sheet and read its description.

Class is step 2 rather than 3 because Landlubbers roll abilities with 4d6 (drop lowest) and hit points add Toughness.

## Install

In Foundry's Setup screen, open **Add-on Modules**, click **Install Module**, paste this manifest URL and click **Install**:

```
https://github.com/streusselhirni/pirateborg-character-wizard/releases/latest/download/module.json
```

Then enable **Pirate Borg Character Wizard** under **Manage Modules** in a Pirate Borg world. Foundry's update check finds new releases through the same URL.

To install by hand instead, unpack `module.zip` from the [latest release](https://github.com/streusselhirni/pirateborg-character-wizard/releases/latest) into `Data/modules/pirateborg-character-wizard` in your Foundry user data, return to Setup and launch the world again (Foundry rescans modules when a world launches), then enable the module.

## Use

Players need the core **Create New Actors** permission (Game Settings, Configure Permissions). The **Character Wizard** button appears next to **The Tavern** at the top of the Actors sidebar.

The wizard offers the classes the GM allows in The Tavern's class settings.

The module also skips the **User Configuration** window that Foundry opens at login for players without a character. The first character a player creates is selected as their player character instead.

## Development

`npm test` runs the rule and draft tests (Node 22 or later, no dependencies).

To release, publish a GitHub release tagged like `v0.2.0`; no manual version bump is needed. The [release workflow](.github/workflows/release.yml) writes that version and the release's own `module.zip` URL into `module.json`, packages the module, and attaches `module.json` and `module.zip` to the release. The manifest URL above then serves the new version.

## License

The code is under the [MIT License](LICENSE).

The wizard contains a few PIRATE BORG rules (the ability score table and the Tall Tale sentient animal modifiers) and uses the content of the [Pirate Borg system](https://github.com/Limithron-Foundry-VTT/pirate-borg-system). PIRATE BORG Character Wizard is an independent production by community contributors, and is not affiliated with Ockult Örtmästare Games or Stockholm Kartell. It is published under the [MÖRK BORG Third Party License](https://morkborg.com/license/). MÖRK BORG is copyright Ockult Örtmästare Games and Stockholm Kartell. [PIRATE BORG](https://www.limithron.com/pirateborg) is by Limithron.
