import { scheduler } from "shared/scheduler";
import { STAMINA_TICK, updateStamina } from "shared/utils/combat/stamina";

let timer = 0;

export const StaminaSystem = {
	name: "StaminaSystem",
	system: () => {
		timer += scheduler.getDeltaTime();
		if (timer < STAMINA_TICK) return;
		const dt = timer;
		timer = 0;
		updateStamina(dt, os.clock());
	},
};
