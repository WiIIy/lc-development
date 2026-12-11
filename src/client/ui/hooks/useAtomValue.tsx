// src/client/ui/hooks/useAtomValue.ts
import { Atom, subscribe } from "@rbxts/charm";
import { useEffect, useState } from "@rbxts/react";

export function useAtomValue<T>(a: Atom<T>): T {
	const [value, setValue] = useState<T>(a());
	useEffect(() => subscribe(a, (v) => setValue(v)), []);
	return value;
}
