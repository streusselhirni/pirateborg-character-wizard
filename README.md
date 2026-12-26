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

Copy this folder (`module.json`, `scripts/`, `templates/`, `styles/`) to `Data/modules/pirateborg-character-wizard` in your Foundry user data. Foundry rescans modules when a world launches, so return to Setup and launch the world again (no server restart needed), then enable the module under Manage Modules.

Players need the core **Create New Actors** permission (Game Settings, Configure Permissions). The **Character Wizard** button appears next to **The Tavern** at the top of the Actors sidebar.

The wizard offers the classes the GM allows in The Tavern's class settings.

## Development

`npm test` runs the rule and draft tests (Node 22 or later, no dependencies).
