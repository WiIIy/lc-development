import { fistsWeapons } from "./fists";
import { knifeWeapons } from "./knife";

export const baseMeleeWeapons = {
	...fistsWeapons,
	...knifeWeapons,
};
