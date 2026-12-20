// no imports on purpose: every inventory service can use this without creating a cycle
export const slotTypeOf = (s: string): SlotType => {
	const c = s.sub(1, 1);
	return c === "B" ? "Backpack" : c === "O" ? "Offhand" : c === "C" ? "Chip" : "Hotbar";
};
