// src/client/ui/medical/ItemGuide.tsx
import React, { Element, useEffect, useState } from "@rbxts/react";
import { UserInputService } from "@rbxts/services";
import { UICONSTS } from "../Uistyle";
import { BONESAW_CYCLES, isLimbItemName, LIMB_FRESH_SECONDS } from "shared/data/medical/amputationData";

const HOVER_DELAY = 1.5;
const WIDTH = 260;

// rich text helpers: item names bold white, conditions bold green
const item = (text: string) => `<font color="#FFFFFF"><b>${text}</b></font>`;
const debuff = (text: string) => `<font color="#6EDC8C"><b>${text}</b></font>`;

/** one string per line. Items with no entry show no guide */
const GUIDES: Record<string, string[]> = {
	Tourniquet: [
		`Stops ${debuff("profuse bleeding")}.`,
		`Put it above the wound, towards the body, or it does nothing. Then drag either end of the bar around 3 times to tighten it.`,
		`Secure it with a ${item("Bandage")} on the wound.`,
	],
	Splint: [
		`Heals ${debuff("fractures")}.`,
		`Drag onto the front or side of the broken limb. RMB rotates a selected limb.`,
		`Avoid a side with an open wound, it causes ${debuff("pain")}.`,
		`${item("Bandage")} it afterwards, or it falls.`,
	],
	Bandage: [
		`Stops ${debuff("bleeding")} and secures a ${item("Splint")} or ${item("Tourniquet")}.`,
		`Drag onto a wound dot, then circle your mouse around it until it's wrapped. RMB cancels.`,
		`On a ${debuff("laceration")}, or ${debuff(
			"profuse bleeding",
		)} with no working tourniquet, it only shortens the bleed.`,
	],
	Gauze: [`No use yet.`],
	Suture: [
		`Closes ${debuff("lacerations")}.`,
		`Drag onto a wound dot, then hold LMB on the needle and drag it along the thread through the red points. RMB cancels.`,
		`Sloppy stitching causes ${debuff("bleeding")}.`,
		`${item("Bandage")} it afterwards.`,
	],
	Bonesaw: [
		`Amputates a limb, taking its injuries with it.`,
		`Drag onto a limb, then move your mouse left and right ${BONESAW_CYCLES} times. RMB cancels.`,
		`The limb drops and can be picked up.`,
		`Use ${item("Stem")} on the newly reattached limb to make it functional`,
	],
	Stem: [
		`Integrates a reattached limb.`,
		`Drag onto the limb after stitching it on. Until then the limb is ${debuff("unusable")}.`,
	],
	// enable once these work in game
	// Suture: [`Heals ${debuff("lacerations")}.`, `Reattaches limbs (${item("Stem")} required after joining).`],
};

const LIMB_GUIDE = [
	`Drag onto the matching missing limb, stitch it on, then apply ${item("Stem")}.`,
	`Turns ${debuff("necrotic")} ${LIMB_FRESH_SECONDS / 60} minutes after being cut off, and then can't be reattached.`,
	`It keeps the injuries it had.`,
];

const guideFor = (name: string) => (isLimbItemName(name) ? LIMB_GUIDE : GUIDES[name]);
export const hasGuide = (name: string) => guideFor(name) !== undefined;

const isShiftDown = () =>
	UserInputService.IsKeyDown(Enum.KeyCode.LeftShift) || UserInputService.IsKeyDown(Enum.KeyCode.RightShift);

/** shows after HOVER_DELAY, or right away while Shift is held */
export function ItemGuide({ name }: { name: string | undefined }): Element | undefined {
	const [waited, setWaited] = useState<string>();
	const [shift, setShift] = useState(isShiftDown);

	useEffect(() => {
		setWaited(undefined);
		if (name === undefined) return;
		const thread = task.delay(HOVER_DELAY, () => setWaited(name));
		return () => task.cancel(thread);
	}, [name]);

	useEffect(() => {
		const update = () => setShift(isShiftDown());
		const began = UserInputService.InputBegan.Connect(update);
		const ended = UserInputService.InputEnded.Connect(update);
		return () => {
			began.Disconnect();
			ended.Disconnect();
		};
	}, []);

	if (name === undefined || !hasGuide(name) || (!shift && waited !== name)) return undefined;

	return (
		<frame
			key="ItemGuide"
			AnchorPoint={new Vector2(1, 0)}
			Position={UDim2.fromScale(0.775, 0.03)} // just left of the item panel
			Size={UDim2.fromOffset(WIDTH, 0)}
			AutomaticSize={Enum.AutomaticSize.Y}
			BackgroundColor3={UICONSTS.color.black}
			BackgroundTransparency={0.15}
			BorderSizePixel={0}
			ZIndex={10}
		>
			<uicorner CornerRadius={new UDim(0, 6)} />
			<uipadding
				PaddingTop={new UDim(0, 8)}
				PaddingBottom={new UDim(0, 8)}
				PaddingLeft={new UDim(0, 10)}
				PaddingRight={new UDim(0, 10)}
			/>
			<uilistlayout Padding={new UDim(0, 6)} SortOrder={Enum.SortOrder.LayoutOrder} />
			<textlabel
				LayoutOrder={0}
				Size={new UDim2(1, 0, 0, 18)}
				BackgroundTransparency={1}
				RichText
				Text={item(name)}
				TextSize={12}
				TextColor3={UICONSTS.color.white}
				TextXAlignment={Enum.TextXAlignment.Left}
				ZIndex={11}
			/>
			<frame
				LayoutOrder={1}
				Size={new UDim2(1, 0, 0, 1)}
				BackgroundColor3={UICONSTS.color.white}
				BackgroundTransparency={0.6}
				BorderSizePixel={0}
				ZIndex={11}
			/>
			{guideFor(name).map((line, i) => (
				<textlabel
					key={`Line_${i}`}
					LayoutOrder={i + 2}
					Size={new UDim2(1, 0, 0, 0)}
					AutomaticSize={Enum.AutomaticSize.Y}
					BackgroundTransparency={1}
					RichText
					TextWrapped
					Text={line}
					TextSize={10}
					TextColor3={Color3.fromRGB(200, 200, 200)}
					TextXAlignment={Enum.TextXAlignment.Left}
					ZIndex={11}
				/>
			))}
		</frame>
	);
}
