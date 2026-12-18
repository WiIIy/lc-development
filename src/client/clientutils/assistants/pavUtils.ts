// client/assistants/pavUtils.ts
import { Debris, Players, Workspace } from "@rbxts/services";

/** One-off scan (not per-frame). Returns false if no model/part with that name exists on the map. */
export function highlightNearest(itemName: string, seconds = 10): boolean {
	const char = Players.LocalPlayer.Character;
	const root = char?.PrimaryPart;
	if (char === undefined || root === undefined) return false;

	let best: Model | BasePart | undefined;
	let bestDist = math.huge;
	for (const inst of Workspace.GetDescendants()) {
		if (inst.Name !== itemName || inst.IsDescendantOf(char)) continue;
		if (!inst.IsA("Model") && !inst.IsA("BasePart")) continue;
		const pos = inst.IsA("Model") ? inst.GetPivot().Position : inst.Position;
		const d = pos.sub(root.Position).Magnitude;
		if (d < bestDist) {
			bestDist = d;
			best = inst;
		}
	}
	if (best === undefined) return false;

	const hl = new Instance("Highlight");
	hl.Adornee = best;
	hl.DepthMode = Enum.HighlightDepthMode.AlwaysOnTop; // visible through walls
	hl.FillColor = Color3.fromRGB(235, 215, 70);
	hl.FillTransparency = 0.6;
	hl.Parent = best;
	Debris.AddItem(hl, seconds);
	return true;
}
