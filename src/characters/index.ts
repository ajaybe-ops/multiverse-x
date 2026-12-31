import type { CharacterDef, UniverseId } from '../engine/types';
import { MARVEL_CHARACTERS } from './marvel';
import { DC_CHARACTERS } from './dc';
import { DRAGONBALL_CHARACTERS } from './dragonball';
import { NARUTO_CHARACTERS } from './naruto';
import { JUJUTSU_CHARACTERS } from './jujutsu';
import { DEMONSLAYER_CHARACTERS } from './demonslayer';
import { ONEPIECE_CHARACTERS } from './onepiece';

export { UNIVERSES, UNIVERSE_MAP, gesture, ability, palette, sound } from './helpers';
export { buildCustomCharacter, CUSTOM_ABILITY_CATALOG, CUSTOM_MASKS, CUSTOM_HAIRSTYLES, CUSTOM_ARMORS, CUSTOM_WEAPONS, CUSTOM_AURAS } from '../engine/custom';

export const BUILTIN_CHARACTERS: CharacterDef[] = [
  ...MARVEL_CHARACTERS,
  ...DC_CHARACTERS,
  ...DRAGONBALL_CHARACTERS,
  ...NARUTO_CHARACTERS,
  ...JUJUTSU_CHARACTERS,
  ...DEMONSLAYER_CHARACTERS,
  ...ONEPIECE_CHARACTERS,
];

export const BATTLE_PRESETS: Array<[string, string, string]> = [
  ['doctor-doom', 'iron-man', 'Doom vs Iron Man'],
  ['goku', 'superman', 'Goku vs Superman'],
  ['gojo', 'sukuna', 'Gojo vs Sukuna'],
  ['thor', 'darkseid', 'Thor vs Darkseid'],
  ['naruto', 'sasuke', 'Naruto vs Sasuke'],
  ['luffy', 'ace', 'Luffy vs Ace'],
];

export function getCharacterById(id: string, customs: CharacterDef[] = []): CharacterDef {
  return (
    BUILTIN_CHARACTERS.find((c) => c.id === id) ??
    customs.find((c) => c.id === id) ??
    BUILTIN_CHARACTERS[0]
  );
}

export function charactersByUniverse(universe: UniverseId, customs: CharacterDef[] = []): CharacterDef[] {
  if (universe === 'custom') return customs;
  return BUILTIN_CHARACTERS.filter((c) => c.universe === universe);
}

export function characterCountByUniverse(universe: UniverseId, customs: CharacterDef[] = []): number {
  return charactersByUniverse(universe, customs).length;
}
