//src/shared/components/sharedComponents.ts
import Replecs from "@rbxts/replecs";
import { Name } from "@rbxts/jecs";
import world from "../world";
import Components from "shared/components";

// Create a table with all your components
const shared_components = {
	// foo: world.component<unknown>(),
	// baz: world.entity(),
	// test: Components.Test,
	transform: Components.Transform,
	// animator: Components.Animator, //not replicated due to different animator instances for viewmodel and character

	// animationqueue: Components.AnimationQueue,
	player: Components.Player,
	currentlyequipped: Components.CurrentlyEquipped,
	blood: Components.Blood,
	health: Components.Health,
	stamina: Components.Stamina,
	relation: Replecs.Relation,
	activeStatusEffects: Components.ActiveStatusEffects,
	ally: Components.Ally,
	offhandequipped: Components.OffhandEquipped,
	userid: Components.UserId,

	finalstats: Components.FinalStats,
	bloodvolume: Components.BloodVolume,
	bloodpressure: Components.BloodPressure,
	saturation: Components.Saturation,
	healthregenrate: Components.HealthRegenRate,

};

// Mark each component as shared and set its name
for (const [name, component] of pairs(shared_components)) {
	world.set(component, Name, name as string);
	world.add(component, Replecs.shared);
}

export default shared_components;
