import { subscribe } from "@rbxts/charm";
import { useState, useEffect } from "@rbxts/react";
import { medicalViewActive } from "client/clientAtoms";

export function useMedicalView(): boolean {
	const [active, setActive] = useState(medicalViewActive());
	useEffect(() => subscribe(medicalViewActive, setActive), []);
	return active;
}
