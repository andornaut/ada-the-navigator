# Ada the Navigator gameplay

| Reference                     | Covers                                            |
| ----------------------------- | ------------------------------------------------- |
| [Design](design.md)           | Premise, cast and story arc                       |
| [Rules](rules.md)             | Flight, chapter progression, navigation and saves |
| [Ships](ships.md)             | Physics, rosters, combat and enemy AI             |
| [Economy](economy.md)         | Resources, station services, prices and rewards   |
| [Quests](quests.md)           | Jobs, landmarks, markers, scan feedback and goals |
| [Character voices](voices.md) | Cast inventory and dialogue guidance              |
| [Player copy](player-copy.md) | Dialogue, objectives and interface text           |

Summaries of the decisions behind these rules:
[world generation](../docs/summaries/world-generation.md),
[enemy encounters](../docs/summaries/enemy-encounters.md),
[flight and combat](../docs/summaries/flight-and-combat.md),
[enemy behaviour](../docs/summaries/enemy-behaviour.md),
[maps and discovery](../docs/summaries/maps-and-discovery.md),
[stations and economy](../docs/summaries/stations-and-economy.md) and
[story and conversations](../docs/summaries/story-and-conversations.md).

[Ideas](ideas.md) collects future candidates. [Cheats](../docs/design/cheats.md)
lists the cheats, which act on the real save.

The [cross-game policies](https://github.com/andornaut/games-workspace/blob/main/docs/design/game-policies.md) define shared settings, updates,
product consistency, saves, cheats and proposal handling. The documents here
specify Ada's rules and player copy.

## Ownership and handoffs

Gameplay owns rules, game data and player copy. Hand approved changes to Tech
with the source branch, base commit and exact commit to integrate. Gameplay and
Tech agree on implementation interfaces. Tech owns implementation, tooling and
integration.

Art owns art direction and assets in `art/` and `public/art/`. Gameplay supplies
approved presentation requirements and links to the relevant rules and copy. Art
supplies asset references and usage details for Tech. Design documentation alone
grants no implementation or asset production authority.
