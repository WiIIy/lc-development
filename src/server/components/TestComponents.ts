// client/components/door.ts

import { Component, BaseComponent } from "@flamework/components";

//flamework tweaks out cause components folder doesnt get compiled and it doesnt exist on runtime.
@Component({})
export class PlaceholderComponent extends BaseComponent<{}, BasePart> {
	private defaultCFrame!: CFrame;
}
