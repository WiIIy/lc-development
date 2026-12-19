/* eslint-disable roblox-ts/lua-truthiness */
//src/ui/playerstats/PlayerStats.ts
import React, { Element, useState } from "@rbxts/react";
import { useAtom } from "@rbxts/react-charm";
import {
	activeStatusEffectsAtom,
	bloodPressureAtom,
	bloodVolumeAtom,
	currentBloodAtom,
	currentHealthAtom,
	currentStaminaAtom,
	inventoryOpenAtom,
	maxBloodAtom,
	maxHealthAtom,
	maxStaminaAtom,
} from "client/clientAtoms";
import { Blindness } from "../statuseffects/Blindness";
import { UICONSTS } from "../Uistyle";
import { BLOOD_VOLUME_MAX, BLOOD_VOLUME_MIN } from "shared/data/medical/medicalDefaults";
import { getStatusEffectIcon, getStatusEffectIconColor } from "shared/data/items/icons";

const width = 0.2;
const leftOffset = 0.015;

export function formatDebuffName(status: StatusEffect): string {
	if (status.bodyPart) {
		const base = status.bodyPart ? `${status.id} (${status.bodyPart})` : status.id;
		return status.treated === true ? `${base} (treated)` : base;
	}
	return status.id;
}

// function formatBuffName(status: BuffStatus): string {
// 	if (status.bodyPart) {
// 		return `${status.id} (${status.bodyPart})`;
// 	}
// 	return status.id;
// }

const BP_LOW = 80;     // left limit (80/60)
const BP_NORMAL = 120; // marker (120/80)
const BP_HIGH = 180;   // right limit (180/120)

const BLOOD_NORMAL = new Color3(0.26, 0.02, 0.02);
const BLOOD_HIGH = new Color3(1, 0.08, 0.08);
const BLOOD_LOW = new Color3(0.3, 0.22, 0.22); // desaturated, matches the "gray screen" hypotension idea

/** 0..1 across the bar, 0.5 is exactly normal. The two sides have different spans, so it's piecewise. */
function pressureFill(sys: number): number {
	if (sys <= BP_NORMAL) return math.clamp(0.5 * ((sys - BP_LOW) / (BP_NORMAL - BP_LOW)), 0, 0.5);
	return math.clamp(0.5 + 0.5 * ((sys - BP_NORMAL) / (BP_HIGH - BP_NORMAL)), 0.5, 1);
}

function pressureColor(sys: number): Color3 {
	if (sys > BP_NORMAL) return BLOOD_NORMAL.Lerp(BLOOD_HIGH, math.clamp((sys - BP_NORMAL) / (BP_HIGH - BP_NORMAL), 0, 1));
	return BLOOD_NORMAL.Lerp(BLOOD_LOW, math.clamp((BP_NORMAL - sys) / (BP_NORMAL - BP_LOW), 0, 1));
}

const tooltipProps = {
	AutomaticSize: Enum.AutomaticSize.XY,
	BackgroundColor3: new Color3(0, 0, 0),
	BackgroundTransparency: 0.3,
	TextColor3: new Color3(1, 1, 1),
	TextSize: 12,
	ZIndex: 10,
};

// export function getStatusEffectIcon(id: string): string {
// 	const icons: Record<string, string> = {
// 		//debuffs
// 		Bleeding: "rbxassetid://103603483427971",
// 		Fracture: "rbxassetid://138707887229931",
// 		Blindness: "rbxassetid://137193678752191",
// 		SeeingThings: "rbxassetid://94205999656746",
// 		default: "rbxassetid://140024170331628", //placeholder
// 	};
// 	return icons[id] || icons["default"];
// }

//consider just making the color one with the image. i think thas the way to go. can make icon shake if its severe or newly got too
function getStatusEffectBackgroundColor(id: string): string {
	const backgroundColors: Record<string, string> = {
		Green: "rbxassetid://88850639803220",

		default: "rbxassetid://88850639803220",
	};
	return backgroundColors[id] || backgroundColors["default"];
}

function getBlindnessType(debuffs: StatusEffect[]): "Left" | "Right" | "Both" | undefined {
	const hasLeft = debuffs.some((d) => d.id === "Blindness" && d.bodyPart === "Left Eye");
	const hasRight = debuffs.some((d) => d.id === "Blindness" && d.bodyPart === "Right Eye");

	if (hasLeft && hasRight) return "Both";
	if (hasLeft) return "Left";
	if (hasRight) return "Right";
	return undefined;
}

interface PlayerStatProps {
	previewMode?: boolean;
}

export function PlayerStats({ previewMode = false }): Element {
	const maxStam = useAtom(maxStaminaAtom);
	const maxHealth = useAtom(maxHealthAtom);
	const maxBlood = useAtom(maxBloodAtom);

	const currStam = useAtom(currentStaminaAtom);
	const currHealth = useAtom(currentHealthAtom);
	const currBlood = useAtom(currentBloodAtom);

	let statusEffects = useAtom(activeStatusEffectsAtom);
	// let buffs = useAtom
	//let status effects

	if (previewMode) {
		statusEffects = [
			{
				id: "Fracture",
				bodyPart: "Right Leg",
				startTime: os.time(),
				type: "debuff",
			},
			{
				id: "Fracture",
				bodyPart: "Left Leg",
				startTime: os.time(),
				type: "debuff",
			},
			{
				id: "Bleeding",
				bodyPart: "Left Leg",
				startTime: os.time(),
				type: "debuff",
			},
			{
				id: "Shrapnel",
				bodyPart: "Right Arm",
				startTime: os.time(),
				type: "debuff",
			},
		];
	}

	const buffs = statusEffects.filter((effect) => effect.type === "buff");

	const debuffs = statusEffects.filter((effect) => effect.type === "debuff");

	const [hoverIndex, setHoverIndex] = useState<number | undefined>(undefined);

	const blindnessEye = getBlindnessType(debuffs);

	return (
		<frame key={"PlayerStats"} Size={UDim2.fromScale(1, 1)} BackgroundTransparency={1}>
			<Health max={maxHealth} curr={currHealth} />
			<BloodPressure />
			<BloodVolume />
			<Stamina max={maxStam} curr={currStam} />

			{/* buffs */}
			<frame
				Size={UDim2.fromScale(width, 0.04)}
				Position={UDim2.fromScale(leftOffset, 0.87)}
				AnchorPoint={new Vector2(0, 1)}
				BackgroundTransparency={1}
				BackgroundColor3={UICONSTS.color.red}
			>
				<uilistlayout FillDirection="Horizontal" Padding={new UDim(0, 5)} VerticalAlignment="Center" />

				{buffs.map((buff, index) => (
					<frame
						key={`debuff-${index}`}
						Size={UDim2.fromScale(0.08, 1)}
						BackgroundTransparency={0}
						Event={{
							MouseEnter: () => setHoverIndex(index),
							MouseLeave: () => setHoverIndex(undefined),
						}}
						AnchorPoint={new Vector2(0.5,0.5)}
					>
						<uiaspectratioconstraint AspectRatio={1} />

						{hoverIndex === index && (
							<textlabel
								Text={formatDebuffName(buff)}
								AutomaticSize="XY"
								Position={UDim2.fromScale(0.5, 0.2)}
								AnchorPoint={new Vector2(0, 1)}
								BackgroundColor3={new Color3(0, 0, 0)}
								BackgroundTransparency={0.3}
								TextColor3={new Color3(1, 1, 1)}
								TextSize={11}
								ZIndex={10}
							>
								<uipadding
									PaddingTop={new UDim(0, 4)}
									PaddingBottom={new UDim(0, 4)}
									PaddingLeft={new UDim(0, 6)}
									PaddingRight={new UDim(0, 6)}
								/>
								<uistroke Thickness={1} Transparency={0.5} />
								<uicorner CornerRadius={new UDim(0, 4)} />
							</textlabel>
						)}

						{/*status effect background; green for debuff, yellow and blue for positive idk*/}
						<imagelabel
							Size={UDim2.fromScale(1, 1)}
							SizeConstraint="RelativeYY"
							Image={"rbxassetid://88850639803220"}
							BackgroundTransparency={1}
						>
							<imagelabel
								Size={UDim2.fromScale(1, 1)}
								SizeConstraint="RelativeYY"
								Image={getStatusEffectIcon(buff.id)}
								BackgroundTransparency={1}
							></imagelabel>
						</imagelabel>
					</frame>
				))}
			</frame>

			{/*debuffs*/}
			<frame
				Size={UDim2.fromScale(width, 0.04)}
				Position={UDim2.fromScale(leftOffset, 0.91)}
				AnchorPoint={new Vector2(0, 1)}
				BackgroundTransparency={1}
				BackgroundColor3={UICONSTS.color.red}
			>
				<uilistlayout FillDirection="Horizontal" Padding={new UDim(0, 5)} VerticalAlignment="Center" />

				{debuffs.map((debuff, index) => (
					<frame
						key={`debuff-${index}`}
						Size={UDim2.fromScale(0.08, 1)}
						BackgroundTransparency={0}
						Event={{
							MouseEnter: () => setHoverIndex(index),
							MouseLeave: () => setHoverIndex(undefined),
						}}
					>
						<uiaspectratioconstraint AspectRatio={1} />

						{hoverIndex === index && (
							<textlabel
								Text={formatDebuffName(debuff)}
								AutomaticSize="XY"
								Position={UDim2.fromScale(0.5, 0.2)}
								AnchorPoint={new Vector2(0, 1)}
								BackgroundColor3={new Color3(0, 0, 0)}
								BackgroundTransparency={0.3}
								TextColor3={new Color3(1, 1, 1)}
								TextSize={11}
								ZIndex={10}
							>
								<uipadding
									PaddingTop={new UDim(0, 4)}
									PaddingBottom={new UDim(0, 4)}
									PaddingLeft={new UDim(0, 6)}
									PaddingRight={new UDim(0, 6)}
								/>
								<uistroke Thickness={1} Transparency={0.5} />
								<uicorner CornerRadius={new UDim(0, 4)} />
							</textlabel>
						)}

						<imagelabel
							Size={UDim2.fromScale(1, 1)}
							SizeConstraint="RelativeYY"
							Image={"rbxassetid://88850639803220"}
							BackgroundTransparency={1}
						>
							<imagelabel
								Size={UDim2.fromScale(1, 1)}
								SizeConstraint="RelativeYY"
								Image={getStatusEffectIcon(debuff.id)}
								ImageColor3={getStatusEffectIconColor(debuff.id) }
								BackgroundTransparency={1}
							></imagelabel>
						</imagelabel>
					</frame>
				))}
			</frame>

			{/*blindness lol */}
			{blindnessEye && <Blindness eye={blindnessEye} />}
		</frame>
	);
}

function Health(props: { max: number; curr: number }) {
	return (
		<frame
			Size={UDim2.fromScale(width, 0.05)}
			AnchorPoint={new Vector2(0, 1)}
			Position={UDim2.fromScale(leftOffset, 0.99)}
			BackgroundTransparency={0.4}
			BackgroundColor3={new Color3(0, 0, 0)}
			ZIndex={-1}
		>
			<textlabel
				Text={"  " + math.floor(props.curr) + "/" + props.max}
				Size={UDim2.fromScale(1, 1)}
				TextXAlignment={"Left"}
				BackgroundTransparency={1}
				TextSize={20}
				TextColor3={new Color3(0, 0, 0)}
				ZIndex={2}
			></textlabel>
			<frame
				Size={UDim2.fromScale(props.curr / props.max, 1)}
				BackgroundColor3={new Color3(255, 255, 255)}
				BackgroundTransparency={0.4}
				Position={UDim2.fromScale(0, 0.5)}
				AnchorPoint={new Vector2(0, 0.5)}
			/>
		</frame>
	);
}

function Stamina(props: { max: number; curr: number }) {
	return (
		<frame
			Size={UDim2.fromScale(width, 0.01)}
			AnchorPoint={new Vector2(0, 1)}
			Position={UDim2.fromScale(leftOffset, 0.94)}
			BackgroundTransparency={0.4}
			BackgroundColor3={new Color3(0, 0, 0)}
			ZIndex={-1}
		>
			<textlabel
				Text={"  " + math.floor(props.curr) + "/" + props.max}
				Size={UDim2.fromScale(1, 1)}
				TextXAlignment={"Left"}
				BackgroundTransparency={1}
				TextSize={12}
				TextColor3={new Color3(0, 0, 0)}
				ZIndex={2}
			></textlabel>
			<frame
				Size={UDim2.fromScale(props.curr / props.max, 1)}
				BackgroundColor3={new Color3(0.93, 0.84, 0.46)}
				BackgroundTransparency={0.4}
				Position={UDim2.fromScale(0, 0.5)}
				AnchorPoint={new Vector2(0, 0.5)}
			/>
		</frame>
	);
}

function Blood(props: { max: number; curr: number }) {
	return (
		<frame
			Size={UDim2.fromScale(width, 0.01)}
			AnchorPoint={new Vector2(0, 1)}
			Position={UDim2.fromScale(leftOffset, 0.93)}
			BackgroundColor3={new Color3(0, 0, 0)}
			BackgroundTransparency={0.4}
			ZIndex={-1}
		>
			<frame
				Size={UDim2.fromScale(props.curr / props.max, 1)}
				BackgroundColor3={new Color3(0.26, 0.02, 0.02)}
				BackgroundTransparency={0.4}
				Position={UDim2.fromScale(0, 0.5)}
				AnchorPoint={new Vector2(0, 0.5)}
			/>
		</frame>
	);
}

function BloodPressure() {
	const bp = useAtom(bloodPressureAtom);
	const [hover, setHover] = useState(false);

	return (
		<frame
			Size={UDim2.fromScale(width, 0.014)}
			AnchorPoint={new Vector2(0, 1)}
			Position={UDim2.fromScale(leftOffset, 0.93)}
			BackgroundColor3={new Color3(0, 0, 0)}
			BackgroundTransparency={0.4}
			ZIndex={-1}
			Event={{ MouseEnter: () => setHover(true), MouseLeave: () => setHover(false) }}
		>
			<frame
				Size={UDim2.fromScale(pressureFill(bp.systolic), 1)}
				BackgroundColor3={pressureColor(bp.systolic)}
				BackgroundTransparency={0.2}
				BorderSizePixel={0}
			/>
			{/* 120/80 marker */}
			<frame
				Size={new UDim2(0, 2, 1.6, 0)}
				AnchorPoint={new Vector2(0.5, 0.5)}
				Position={UDim2.fromScale(0.5, 0.5)}
				BackgroundColor3={new Color3(1, 1, 1)}
				BorderSizePixel={0}
				ZIndex={3}
			/>
			{hover && (
				<textlabel
					{...tooltipProps}
					Text={`${math.floor(bp.systolic)}/${math.floor(bp.diastolic)}`}
					AnchorPoint={new Vector2(0.5, 1)}
					Position={UDim2.fromScale(0.5, -0.3)}
				/>
			)}
		</frame>
	);
}

function BloodVolume() {
	const volume = useAtom(bloodVolumeAtom);
	const open = useAtom(inventoryOpenAtom);
	const [hover, setHover] = useState(false);

	return (
		<frame
			Size={new UDim2(0, 10, 0.073, 0)}
			AnchorPoint={new Vector2(0, 1)}
			Position={new UDim2(leftOffset + width, 6, 0.99, 0)} // just right of the health bar
			BackgroundColor3={new Color3(0, 0, 0)}
			BackgroundTransparency={0.4}
			ZIndex={-1}
			Visible={open}
			Event={{ MouseEnter: () => setHover(true), MouseLeave: () => setHover(false) }}
		>
			<frame
				Size={UDim2.fromScale(1, math.clamp(volume / BLOOD_VOLUME_MAX, 0, 1))}
				AnchorPoint={new Vector2(0, 1)}
				Position={UDim2.fromScale(0, 1)}
				BackgroundColor3={new Color3(0.8, 0.05, 0.05)}
				BackgroundTransparency={0.2}
				BorderSizePixel={0}
			/>
			{/* 2.5 L floor: below this regen stops */}
			<frame
				Size={new UDim2(1, 0, 0, 1)}
				Position={UDim2.fromScale(0, 1 - BLOOD_VOLUME_MIN / BLOOD_VOLUME_MAX)}
				BackgroundColor3={new Color3(1, 1, 1)}
				BackgroundTransparency={0.5}
				BorderSizePixel={0}
			/>
			{hover && (
				<textlabel
					{...tooltipProps}
					Text={string.format("%.1fL", volume)}
					AnchorPoint={new Vector2(0, 0.5)}
					Position={new UDim2(1, 6, 0.5, 0)}
				/>
			)}
		</frame>
	);
}