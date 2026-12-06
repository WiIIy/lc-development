import { Entity } from "@rbxts/jecs";
import world from "shared/world";

export const STUN_COOLDOWN = 1; // seconds of immunity after a stun ends

const immuneUntil = new Map<Entity, number>();

export function grantStunImmunity(e: Entity, seconds = STUN_COOLDOWN) {
	immuneUntil.set(e, os.clock() + seconds);
}

export function isStunImmune(e: Entity, now: number): boolean {
	return now < (immuneUntil.get(e) ?? 0);
}

export function pruneStunImmunity(now: number) {
	for (const [e, expiresAt] of immuneUntil) if (now >= expiresAt || !world.contains(e)) immuneUntil.delete(e);
}
