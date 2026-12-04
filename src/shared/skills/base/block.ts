//src/shared/skills/base/block.ts
import { Message, Skill, SkillDecorator } from "@rbxts/wcs";
import { ref } from "@willy/jecs-utils";
import { startPlayerBlock, stopPlayerBlock } from "shared/utils/combat/playerCombat";
import { playBlock, stopBlock } from "shared/utils/combat/playerAnimations";

@SkillDecorator
export class MeleeBlock extends Skill {
	// ---- client-side state (only used where meleeBlockStart/End are called: the client) ----
	/** block cooldown in seconds, reported by the server whenever it accepts a block */
	private blockCooldown = 0;
	/** os.clock() time at which block may be started again */
	private readyAt = 0;
	/** is the block key currently held down */
	private holding = false;
	/** invalidates pending "start when cooldown ends" callbacks */
	private holdId = 0;

	meleeBlockStart() {
		// print("meleeBlockStart");
		this.holding = true;
		this.holdId += 1;
		const id = this.holdId;

		const wait = this.readyAt - os.clock();
		if (wait > 0) {
			// 1. on cooldown: don't play anything.
			// 2. start blocking automatically once the cooldown ends, if the key is still held
			task.delay(wait, () => {
				if (this.holding && this.holdId === id) this.beginBlock();
			});
			return;
		}

		this.beginBlock();
	}

	meleeBlockEnd() {
		// print("meleeBlockEnd");
		this.holding = false;
		this.holdId += 1; // cancels a pending start

		const character = this.Player?.Character;
		if (character !== undefined && stopBlock(character)) {
			this.serverBlockEnd();
			this.readyAt = os.clock() + this.blockCooldown;
		}
	}

	private beginBlock() {
		// print("beginBlock");
		const character = this.Player?.Character;
		if (character !== undefined) playBlock(character, () => this.serverBlockStart());
	}

	private getPlayerEntity() {
		const entity = this.Player !== undefined ? ref.find(this.Player) : undefined;
		if (entity === undefined) warn("[MeleeBlock] no ECS entity for this player");
		return entity;
	}

	@Message({ Type: "Event", Destination: "Server" })
	protected serverBlockStart(): void {
		// print("serverBlockStart");
		const playerEntity = this.getPlayerEntity();
		if (playerEntity === undefined) return;
		const accepted = startPlayerBlock(playerEntity, () => this.clientBlockBroken());
		if (accepted === undefined) {
			this.clientBlockBroken(); // refused: drop the predicted pose
			return;
		}
		this.clientBlockCooldown(accepted.block.cooldown); // let the client predict the cooldown
	}

	@Message({ Type: "Event", Destination: "Server" })
	protected serverBlockEnd(): void {
		const playerEntity = this.getPlayerEntity();
		if (playerEntity !== undefined) stopPlayerBlock(playerEntity);
	}

	@Message({ Type: "Event", Destination: "Client" })
	protected clientBlockBroken(): void {
		const character = this.Player?.Character;
		if (character !== undefined) stopBlock(character);
	}

	@Message({ Type: "Event", Destination: "Client" })
	protected clientBlockCooldown(seconds: number): void {
		this.blockCooldown = seconds;
	}
}
