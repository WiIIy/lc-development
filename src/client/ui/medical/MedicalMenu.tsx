// src/client/ui/medical/MedicalMenu.tsx
import React, { Element, useState } from "@rbxts/react";
import { UserInputService } from "@rbxts/services";
import {
	medicalViewActive,
	medicalSitting,
	medicalLookAround,
	medicalResetNonce,
	bandageSpinAtom,
	medicalDragItem,
	interventionPatient,
	medicalWarningAtom,
	unsecuredAtom,
	tourniquetBusyAtom,
	sutureBusyAtom,
	sawBusyAtom,
	severedLimbItemsAtom,
} from "client/clientAtoms";
import { useAtomValue } from "../hooks/useAtomValue";
import { UICONSTS } from "../Uistyle";
import { createDragGhost } from "../inventory/DragGhost";
import { ITEM_ICON_MAP, PLACEHOLDER_BLTH_ICON } from "shared/data/items/icons";
import { Action, KEYBINDS } from "shared/data/profile/defaultKeybinds";
import { tryExitMedicalView } from "client/clientutils/medical/splintClient";
import { RemoteEvents } from "client/network";
import { ItemGuide } from "./ItemGuide";
import { TourniquetSpin } from "./TourniquetSpin";
import { SutureTrace } from "./SutureTrace";
import { LIMB_DRAG_PREFIX } from "shared/data/medical/amputationData";
import { SawMinigame } from "./SawMinigame";

// always shown, whether or not you own them (testing). Only Bandage does anything so far.
const MEDICAL_ICONS = ["Splint", "Tourniquet", "Bandage", "Gauze", "Suture", "Bonesaw", "Stem"];
// Suture comes from owning the IFAK, Bonesaw's amputate-anyway rule is gated by MEDICAL_SETTINGS.malpractice (server)
const ICON_SIZE = 56;

function MedicalItemButton({ name, order, onHover, drag, image }: {
	name: string; order: number; onHover: (name: string, over: boolean) => void; drag?: string; image?: string
}): Element {
	const [hovered, setHovered] = useState(false);
	const icon = image ?? ITEM_ICON_MAP[name] ?? PLACEHOLDER_BLTH_ICON;

	const startDrag = () => {
		medicalDragItem(drag ?? name);
		setHovered(false);
		onHover(name, false); // hide the guide while dragging
		const ghost = createDragGhost(icon, ICON_SIZE);
		const c = UserInputService.InputEnded.Connect((i) => {
			if (i.UserInputType !== Enum.UserInputType.MouseButton1) return;
			ghost.destroyGhost();
			c.Disconnect();
		});
	};

	return (
		<imagebutton
			key={`MedItem_${name}`}
			LayoutOrder={order}
			Image={icon}
			AutoButtonColor={false}
			BackgroundColor3={UICONSTS.color.darkgray}
			Event={{
				MouseEnter: () => { setHovered(true); onHover(name, true); },
				MouseLeave: () => { setHovered(false); onHover(name, false); },
				MouseButton1Down: startDrag,
			}}
		>
			<uiaspectratioconstraint AspectRatio={1}/>
			<uicorner CornerRadius={new UDim(0, 4)} />
			{hovered && (
				<textlabel
					Size={UDim2.fromScale(1, 0.15)}
					AnchorPoint={new Vector2(0.5, 1)}
					Position={UDim2.fromScale(0.5, 1)}
					BackgroundColor3={UICONSTS.color.black}
					BackgroundTransparency={0.3}
					TextColor3={UICONSTS.color.white}
					TextScaled
					Text={name}
					ZIndex={5}
				/>
			)}
		</imagebutton>
	);
}

function ControlButton(props: { text: string; on?: boolean; onClick: () => void }): Element {
	return (
		<textbutton
			Text={props.text}
			TextColor3={new Color3(1, 1, 1)}
			BackgroundColor3={props.on === true ? new Color3(0.35, 0.55, 0.4) : UICONSTS.color.custom_color_mid}
			Event={{ MouseButton1Click: props.onClick }}
		>
			<uicorner CornerRadius={new UDim(0, 4)} />
		</textbutton>
	);
}

function KeybindList(): Element {
	const k = KEYBINDS[Action.MedicalView]?.[0];
	const exitKey = k !== undefined ? k.Name : "?";
	const rows: [string, string][] = [
		["LMB", "move arm / select limb"],
		["RMB", "rotate selected limb"],
		["Drag item to wound", "treat it"],
		["Shift + Hover on Item", "item use description"],
		[exitKey, "exit medical view"],
	];
	return (
		<frame
			key="KeybindList"
			AnchorPoint={new Vector2(0, 1)}
			Position={UDim2.fromScale(0.015, 0.985)}
			AutomaticSize={Enum.AutomaticSize.XY}
			Size={UDim2.fromOffset(0, 0)}
			BackgroundColor3={UICONSTS.color.custom_color_mid_dark}
			BackgroundTransparency={0.3}
			BorderSizePixel={0}
		>
			<uicorner CornerRadius={new UDim(0, 6)} />
			<uipadding PaddingTop={new UDim(0, 6)} PaddingBottom={new UDim(0, 6)} PaddingLeft={new UDim(0, 8)} PaddingRight={new UDim(0, 8)} />
			<uilistlayout Padding={new UDim(0, 2)} SortOrder={Enum.SortOrder.LayoutOrder} />
			{rows.map(([key, text], i) => (
				<textlabel
					key={`Bind_${i}`}
					LayoutOrder={i}
					AutomaticSize={Enum.AutomaticSize.XY}
					Size={UDim2.fromOffset(0, 0)}
					BackgroundTransparency={1}
					RichText
					Text={`<b>${key}</b>  ${text}`}
					TextColor3={new Color3(1, 1, 1)}
					TextSize={10}
					TextXAlignment={Enum.TextXAlignment.Left}
				/>
			))}
		</frame>
	);
}

/** donut with a dotted guideline in the middle. Spin the mouse around it, direction doesn't matter */
function BandageSpin(): Element {
	const spin = useAtomValue(bandageSpinAtom);
	if (spin === undefined) return <frame key="BandageSpinOff" Size={UDim2.fromOffset(0, 0)} BackgroundTransparency={1} Visible={false} />;

	const N = 24;
	const MID = 88; // dotted guideline radius
	const C = 110; // container center
	const frac = spin.laps >= spin.goal ? 1 : spin.laps % 1;
	const dots: Element[] = [];
	for (let i = 0; i < N; i++) {
		const a = -math.pi / 2 + (i / N) * 2 * math.pi;
		dots.push(
			<frame
				key={`Dot_${i}`}
				Size={UDim2.fromOffset(7, 7)}
				AnchorPoint={new Vector2(0.5, 0.5)}
				Position={UDim2.fromOffset(C + math.cos(a) * MID, C + math.sin(a) * MID)}
				BackgroundColor3={i / N < frac ? Color3.fromRGB(110, 220, 140) : new Color3(1, 1, 1)}
				BorderSizePixel={0}
			>
				<uicorner CornerRadius={new UDim(1, 0)} />
			</frame>,
		);
	}

	return (
		<frame
			key="BandageSpin"
			Size={UDim2.fromOffset(C * 2, C * 2)}
			AnchorPoint={new Vector2(0.5, 0.5)}
			Position={UDim2.fromOffset(spin.x, spin.y)}
			BackgroundTransparency={1}
		>
			<frame Size={UDim2.fromOffset(132, 132)} AnchorPoint={new Vector2(0.5, 0.5)} Position={UDim2.fromOffset(C, C)} BackgroundTransparency={1}>
				<uicorner CornerRadius={new UDim(1, 0)} />
				<uistroke Thickness={44} Color={new Color3(0, 0, 0)} Transparency={0.45} />
			</frame>
			{dots}
			<textlabel
				Size={UDim2.fromOffset(60, 24)}
				AnchorPoint={new Vector2(0.5, 0.5)}
				Position={UDim2.fromOffset(C, C)}
				BackgroundTransparency={1}
				TextColor3={new Color3(1, 1, 1)}
				TextStrokeTransparency={0.4}
				TextSize={18}
				Text={`${math.min(math.floor(spin.laps) + 1, spin.goal)}/${spin.goal}`}
			/>
		</frame>
	);
}

export function MedicalMenu(): Element {
	const sitting = useAtomValue(medicalSitting);
	const look = useAtomValue(medicalLookAround);

	const healing = useAtomValue(interventionPatient) !== undefined;
	const unsecured = useAtomValue(unsecuredAtom);
	const busy = useAtomValue(tourniquetBusyAtom);
	const warning = useAtomValue(medicalWarningAtom);

	const [guideFor, setGuideFor] = useState<string>();
	const suturing = useAtomValue(sutureBusyAtom);
	const onHover = (name: string, over: boolean) =>
	setGuideFor((cur) => (over ? name : cur === name ? undefined : cur));

	const limbs = useAtomValue(severedLimbItemsAtom);
	const sawing = useAtomValue(sawBusyAtom);

	
	return (
		<frame key="MedicalMenu" Size={UDim2.fromScale(1, 1)} BackgroundTransparency={1}>
			{/* subtle hint of the turn zones while looking around */}
			<frame key="LookZones" Size={UDim2.fromScale(1, 1)} BackgroundTransparency={1} Visible={look}>
				<frame Size={UDim2.fromScale(0.15, 1)} BackgroundColor3={new Color3(1, 1, 1)} BackgroundTransparency={0.93} BorderSizePixel={0} />
				<frame Size={UDim2.fromScale(0.15, 1)} Position={UDim2.fromScale(0.85, 0)} BackgroundColor3={new Color3(1, 1, 1)} BackgroundTransparency={0.93} BorderSizePixel={0} />
			</frame>

			{/* medical items */}
			<frame
				key="MedicalItems"
				Size={UDim2.fromScale(0.2, 0.78)}
				AnchorPoint={new Vector2(1, 0)}
				Position={UDim2.fromScale(0.985, 0.03)}
				BackgroundColor3={UICONSTS.color.custom_color_mid_dark}
				BackgroundTransparency={0.15}
				BorderSizePixel={0}
			>
				<uicorner CornerRadius={new UDim(0, 6)} />
				<uipadding PaddingTop={new UDim(0, 8)} PaddingBottom={new UDim(0, 8)} PaddingLeft={new UDim(0, 8)} PaddingRight={new UDim(0, 8)} />
				<scrollingframe
					Size={UDim2.fromScale(1, 1)}
					BackgroundTransparency={1}
					BorderSizePixel={0}
					CanvasSize={new UDim2()}
					AutomaticCanvasSize={Enum.AutomaticSize.Y}
					ScrollBarThickness={4}
					ScrollingDirection={Enum.ScrollingDirection.Y}
				>
					<uigridlayout FillDirectionMaxCells={2} FillDirection={"Horizontal"} CellPadding={UDim2.fromOffset(8, 8)} SortOrder={Enum.SortOrder.LayoutOrder} HorizontalAlignment={"Center"} />
					{MEDICAL_ICONS.map((name, i) => (
						<MedicalItemButton name={name} order={i} onHover={onHover} />
					))}
					{limbs.map((l, i) => (
						<MedicalItemButton key={l.id} name={l.name} drag={LIMB_DRAG_PREFIX + l.id} image={l.icon}
							order={MEDICAL_ICONS.size() + i} onHover={onHover} />
					))}
				</scrollingframe>
			</frame>

			{/* bottom right: back / sit / look around / reset arms */}
			<frame
				key="MedicalControls"
				Size={UDim2.fromScale(0.2, 0.12)}
				AnchorPoint={new Vector2(1, 1)}
				Position={UDim2.fromScale(0.985, 0.985)}
				BackgroundTransparency={1}
			>
				<uigridlayout CellSize={healing ? new UDim2(0.5, -3, 1, 0) : new UDim2(0.5, -3, 0.5, -3)}  CellPadding={UDim2.fromOffset(6, 6)} SortOrder={Enum.SortOrder.LayoutOrder} />
				<ControlButton text="Back" onClick={tryExitMedicalView} />
				{!healing && <ControlButton text={sitting ? "Stand" : "Sit"} onClick={() => medicalSitting(!medicalSitting())} />}
				<ControlButton text="Look Around" on={look} onClick={() => medicalLookAround(!medicalLookAround())} />
				{!healing && <ControlButton text="Reset Arms" onClick={() => medicalResetNonce(medicalResetNonce() + 1)} />}
			</frame>

			<KeybindList />

			{/*Unsecured Warning*/}
			{(unsecured !== undefined || busy || suturing || sawing ) && (
				<frame key="Cancel" Size={UDim2.fromScale(0.2, 0.045)} AnchorPoint={new Vector2(1, 1)} Position={UDim2.fromScale(0.985, 0.86)} BackgroundTransparency={1}>
					<textbutton
						Size={UDim2.fromScale(1, 1)}
						Text="Cancel"
						TextColor3={new Color3(1, 1, 1)}
						BackgroundColor3={Color3.fromRGB(111, 36, 37)}
						Event={{ MouseButton1Click: () => {
							if (sawBusyAtom()) return sawBusyAtom(false);
							if (sutureBusyAtom()) return sutureBusyAtom(false);
							if (tourniquetBusyAtom()) return tourniquetBusyAtom(false);
							RemoteEvents.requestAbortSplint.fire(true);
							RemoteEvents.requestRemoveTourniquet.fire();
						}}}
					>
						<uicorner CornerRadius={new UDim(0, 4)} />
					</textbutton>
				</frame>
			)}
			{warning !== undefined && (
				<textlabel
					Size={UDim2.fromScale(0.5, 0.05)}
					AnchorPoint={new Vector2(0.5, 1)}
					Position={UDim2.fromScale(0.5, 0.9)}
					BackgroundTransparency={1}
					TextColor3={Color3.fromRGB(255, 90, 90)}
					TextStrokeTransparency={0.4}
					TextScaled
					Text={warning}
					TextSize={11}
				/>
			)}

			<BandageSpin />
			<TourniquetSpin />
			<SutureTrace />
			<SawMinigame />
			<ItemGuide name={guideFor} />
		</frame>
	);
}