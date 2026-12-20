//src/client/ui/inventory/SpareItems.tsx
import React, { Element, useRef, useState, useEffect } from "@rbxts/react";
import { GuiService, Players, UserInputService } from "@rbxts/services";
import { UICONSTS } from "../Uistyle";
import { RemoteEvents } from "client/network";
import { slotAtMouse, guiUnderMouse, overSpare } from "./dropTarget";
import { createDragGhost, DragGhost } from "./DragGhost";
import { ammoOrderAtom, moveAmmo } from "../stores/AmmoPriorityStore";

export type SpareItem = {
	category: string;
	name: string;
	icon: string;
	owned: number;
	selectedDropAmount: number;
	ammoType?: AmmoType;
	itemName: string;
};

const ROW_HEIGHT = 44;
const ICON_SIZE = 28;
const TEXT_X = ICON_SIZE + 14;
const ACCENT = Color3.fromRGB(214, 176, 84);
const CONTAINERS = ["Hotbar slots", "BackpackContainer", "OffhandHolder", "ChipHolder"];

const GRIP_W = 20;
/** ammoType -> its row frame, used to work out where a dragged row was dropped */
const rowFrames = new Map<string, GuiObject>();

const mouseY = () => UserInputService.GetMouseLocation().Y - GuiService.GetGuiInset()[0].Y;

const over = (g: GuiObject | undefined, p: Vector3) =>
	g !== undefined &&
	p.X >= g.AbsolutePosition.X &&
	p.X <= g.AbsolutePosition.X + g.AbsoluteSize.X &&
	p.Y >= g.AbsolutePosition.Y &&
	p.Y <= g.AbsolutePosition.Y + g.AbsoluteSize.Y;

/** Fallback drag ghost for items without an icon. Follows the cursor via MouseMovement (no per-frame polling). */
function createLabelGhost(text: string): { destroyGhost: () => void } {
	const gui = new Instance("ScreenGui");
	gui.Name = "LabelGhost";
	gui.IgnoreGuiInset = true;
	gui.ResetOnSpawn = false;
	gui.DisplayOrder = 100;
	gui.Parent = Players.LocalPlayer.WaitForChild("PlayerGui");

	const badge = new Instance("Frame");
	badge.Size = new UDim2(0, 44, 0, 44);
	badge.AnchorPoint = new Vector2(0.5, 0.5);
	badge.BackgroundColor3 = ACCENT;
	badge.BackgroundTransparency = 0.1;
	badge.BorderSizePixel = 0;
	badge.Active = false;
	badge.Parent = gui;

	const corner = new Instance("UICorner");
	corner.CornerRadius = new UDim(0, 6);
	corner.Parent = badge;

	const label = new Instance("TextLabel");
	label.Size = UDim2.fromScale(1, 1);
	label.BackgroundTransparency = 1;
	label.Text = text;
	label.TextSize = 12;
	label.TextColor3 = Color3.fromRGB(30, 30, 30);
	label.Font = Enum.Font.GothamBold;
	label.Parent = badge;

	const place = () => {
		const m = UserInputService.GetMouseLocation(); // raw screen coords, matches IgnoreGuiInset = true
		badge.Position = UDim2.fromOffset(m.X, m.Y);
	};
	place();
	const move = UserInputService.InputChanged.Connect((i) => {
		if (i.UserInputType === Enum.UserInputType.MouseMovement) place();
	});

	return {
		destroyGhost: () => {
			move.Disconnect();
			gui.Destroy();
		},
	};
}

/**
 * Returns begin(input). Attach to InputBegan. Fully event driven (no per-frame polling).
 * The ghost only appears after the mouse moved a few pixels, so plain clicks don't flash one.
 * onRelease runs AFTER the ghost is destroyed, so it can't be the thing under the mouse.
 */
function useRowDrag(icon: string, label: string, onRelease: () => void, setDragging: (d: boolean) => void) {
	const stop = useRef<() => void>();
	const latest = useRef({ icon, label, onRelease, setDragging });
	latest.current = { icon, label, onRelease, setDragging };
	useEffect(() => () => stop.current?.(), []);

	return (input: InputObject) => {
		if (input.UserInputType !== Enum.UserInputType.MouseButton1) return;
		stop.current?.();
		const start = new Vector2(input.Position.X, input.Position.Y);
		let ghost: { destroyGhost: () => void } | undefined;

		const move = UserInputService.InputChanged.Connect((i) => {
			if (ghost !== undefined || i.UserInputType !== Enum.UserInputType.MouseMovement) return;
			if (new Vector2(i.Position.X, i.Position.Y).sub(start).Magnitude < 6) return;
			ghost =
				latest.current.icon === ""
					? createLabelGhost(latest.current.label)
					: createDragGhost(latest.current.icon);
			latest.current.setDragging(true);
		});
		const up = UserInputService.InputEnded.Connect((i) => {
			if (i.UserInputType !== Enum.UserInputType.MouseButton1) return;
			const wasDragging = ghost !== undefined;
			stop.current?.();
			if (wasDragging) latest.current.onRelease();
		});
		stop.current = () => {
			move.Disconnect();
			up.Disconnect();
			ghost?.destroyGhost();
			ghost = undefined;
			latest.current.setDragging(false);
			stop.current = undefined;
		};
	};
}

export function SpareItems(props: {
	previewMode: boolean;
	spareItems: SpareItem[];
	onDropAmmo: (t: AmmoType, amount: number) => void;
}): Element {
	const byCategory = (c: string) => props.spareItems.filter((i) => i.category === c);
	const ammoItems = byCategory("Ammo");
	const materialItems = byCategory("Material");
	const shellItems = byCategory("Shells");

	const section = (title: string, items: SpareItem[], order: number) => {
		const peers = items.mapFiltered((i) => i.ammoType);
		return (
			<frame
				key={`Section_${title}`}
				LayoutOrder={order}
				AutomaticSize={"Y"}
				Size={UDim2.fromScale(1, 0)}
				BackgroundTransparency={1}
			>
				<uilistlayout
					FillDirection={"Vertical"}
					VerticalAlignment={"Top"}
					SortOrder={"LayoutOrder"}
					Padding={new UDim(0, 4)}
				/>
				<CategorySection text={title} />
				{items.map((item, index) => (
					<SpareItemRow
						key={`${item.category}_${item.name}`}
						{...item}
						index={index + 1}
						peers={peers}
						onDrop={props.onDropAmmo}
					/>
				))}
			</frame>
		);
	};

	const chipRows: Element[] = [];
	let chipOrder = 1;
	props.spareItems
		.filter((i) => i.category === "Chips" && i.owned > 0)
		.forEach((item, entry) => {
			for (let copy = 0; copy < item.owned; copy++) {
				chipRows.push(
					<ChipRow key={`Chip_${item.itemName}_${entry}_${copy}`} {...item} index={chipOrder++} />,
				);
			}
		});

	return (
		<frame
			key="SpareItemsPanel"
			Size={UDim2.fromScale(1, 0.55)}
			AnchorPoint={new Vector2(0.5, 1)}
			Position={UDim2.fromScale(0.5, 0.98)}
			BackgroundTransparency={1}
		>
			<scrollingframe
				Size={UDim2.fromScale(1, 1)}
				CanvasSize={UDim2.fromScale(0, 0)}
				AutomaticCanvasSize={"Y"}
				ScrollingDirection={"Y"}
				BackgroundTransparency={1}
				BorderSizePixel={0}
				ScrollBarThickness={4}
				ScrollBarImageColor3={UICONSTS.color.custom_color_mid}
				ScrollBarImageTransparency={0}
			>
				<uipadding PaddingLeft={new UDim(0, 2)} PaddingRight={new UDim(0, 8)} PaddingTop={new UDim(0, 2)} />
				<uilistlayout
					FillDirection={"Vertical"}
					SortOrder={"LayoutOrder"}
					HorizontalAlignment={"Center"}
					Padding={new UDim(0, 8)}
				/>
				{ammoItems.size() > 0 && section("Ammo", ammoItems, 1)}
				{materialItems.size() > 0 && section("Material", materialItems, 2)}
				{chipRows.size() > 0 && (
					<frame
						key="Section_Chips"
						LayoutOrder={3}
						AutomaticSize={"Y"}
						Size={UDim2.fromScale(1, 0)}
						BackgroundTransparency={1}
					>
						<uilistlayout
							FillDirection={"Vertical"}
							VerticalAlignment={"Top"}
							SortOrder={"LayoutOrder"}
							Padding={new UDim(0, 4)}
						/>
						<CategorySection text="Chips" />
						{chipRows}
					</frame>
				)}
				{shellItems.size() > 0 && section("Shells (top loads first)", shellItems, 4)}
			</scrollingframe>
		</frame>
	);
}

function CategorySection(props: { text: string }): Element {
	return (
		<textlabel
			LayoutOrder={0}
			Size={new UDim2(1, 0, 0, 16)}
			TextSize={12}
			Text={props.text}
			TextColor3={UICONSTS.color.white}
			TextXAlignment={"Left"}
			BackgroundTransparency={1}
		>
			<uipadding PaddingLeft={new UDim(0, 4)} />
		</textlabel>
	);
}

function SpareItemRow(
	props: SpareItem & {
		index: number;
		peers: AmmoType[];
		onDrop: (t: AmmoType, amount: number) => void;
	},
): Element {
	const rowRef = useRef<Frame>();
	const trackRef = useRef<TextButton>();
	const [selected, setSelected] = useState(math.max(1, props.selectedDropAmount)); // default 1 so the slider is discoverable
	const [sliding, setSliding] = useState(false);
	const [dragging, setDragging] = useState(false);
	const gripRef = useRef<Frame>();
	const reorderable = props.category === "Shells" && props.ammoType !== undefined;
	const extra = reorderable ? GRIP_W + 4 : 0; // horizontal space taken by the grip

	const amount = props.owned > 0 ? math.clamp(selected, 1, props.owned) : 0;
	const alpha = props.owned > 0 ? amount / props.owned : 0;

	// register this row so a reorder drop can find the rows' positions
	useEffect(() => {
		const key = props.ammoType;
		if (key === undefined || rowRef.current === undefined) return;
		rowFrames.set(key, rowRef.current);
		return () => {
			if (rowFrames.get(key) === rowRef.current) rowFrames.delete(key);
		};
	}, [props.ammoType]);

	const reorder = (t: AmmoType) => {
		const y = mouseY();
		let newIdx = 0; // how many other rows have their center above the cursor
		for (const p of props.peers) {
			if (p === t) continue;
			const f = rowFrames.get(p);
			if (f !== undefined && y > f.AbsolutePosition.Y + f.AbsoluteSize.Y / 2) newIdx++;
		}
		for (let i = 0; i < 16; i++) {
			const cur = ammoOrderAtom()
				.filter((o) => props.peers.includes(o))
				.indexOf(t);
			if (cur === newIdx) break;
			moveAmmo(t, newIdx > cur ? 1 : -1);
		}
	};

	const beginDrag = useRowDrag(
		props.icon,
		props.ammoType ?? props.name,
		() => {
			const row = rowRef.current;
			if (row === undefined) return;

			// 1. dropped on a slot (a gun in the hotbar, a chip slot...). The server validates it.
			const slot = slotAtMouse();
			if (slot !== undefined) {
				if (amount >= 1) RemoteEvents.requestSpareToSlot.fire(props.itemName, amount, slot);
				return;
			}
			const t = props.ammoType;
			if (t === undefined) return;

			// 3. dropped outside of the UI: onto the ground
			const inUi = guiUnderMouse(row).some((g) => CONTAINERS.includes(g.Name));
			if (!inUi && amount >= 1) props.onDrop(t, amount);
		},
		setDragging,
	);

	const beginReorder = useRowDrag(
		"",
		props.ammoType ?? props.name,
		() => {
			const row = rowRef.current;
			const t = props.ammoType;
			if (row === undefined || t === undefined) return;
			if (overSpare(row)) reorder(t); // releasing anywhere else does nothing
		},
		setDragging,
	);

	const setFromX = (x: number) => {
		const track = trackRef.current;
		if (track === undefined || props.owned <= 0) return;
		const a = math.clamp((x - track.AbsolutePosition.X) / track.AbsoluteSize.X, 0, 1);
		setSelected(math.max(1, math.round(a * props.owned)));
	};

	useEffect(() => {
		if (!sliding) return;
		const move = UserInputService.InputChanged.Connect((i) => {
			if (i.UserInputType === Enum.UserInputType.MouseMovement) setFromX(i.Position.X);
		});
		const up = UserInputService.InputEnded.Connect((i) => {
			if (i.UserInputType === Enum.UserInputType.MouseButton1) setSliding(false);
		});
		return () => {
			move.Disconnect();
			up.Disconnect();
		};
	}, [sliding, props.owned]);

	return (
		<frame
			ref={rowRef}
			LayoutOrder={props.index}
			Size={new UDim2(1, 0, 0, ROW_HEIGHT)}
			BackgroundColor3={UICONSTS.color.custom_color_mid}
			BackgroundTransparency={dragging ? 0.6 : 0}
			BorderSizePixel={0}
			Event={{
				InputBegan: (_, input) => {
					if (over(trackRef.current, input.Position) || over(gripRef.current, input.Position)) return;
					beginDrag(input);
				},
			}}
		>
			<uicorner CornerRadius={new UDim(0, 4)} />

			<frame
				Size={new UDim2(0, ICON_SIZE, 0, ICON_SIZE)}
				Position={new UDim2(0, 6, 0.5, 0)}
				AnchorPoint={new Vector2(0, 0.5)}
				BackgroundColor3={UICONSTS.color.custom_color_mid_dark}
				BorderSizePixel={0}
			>
				<uicorner CornerRadius={new UDim(0, 3)} />
				{props.icon === "" ? (
					<textlabel
						Text={props.ammoType ?? props.name}
						TextSize={9}
						Font={Enum.Font.GothamBold}
						TextColor3={ACCENT}
						TextScaled
						Size={UDim2.fromScale(1, 1)}
						BackgroundTransparency={1}
					>
						<uitextsizeconstraint MaxTextSize={11} MinTextSize={6} />
						<uipadding PaddingLeft={new UDim(0, 2)} PaddingRight={new UDim(0, 2)} />
					</textlabel>
				) : (
					<imagelabel Image={props.icon} Size={UDim2.fromScale(1, 1)} BackgroundTransparency={1} ScaleType={"Fit"} />
				)}
			</frame>

			<textlabel
				Text={props.name}
				TextSize={11}
				TextColor3={UICONSTS.color.white}
				TextXAlignment={"Left"}
				TextTruncate={"AtEnd"}
				Size={new UDim2(1, -(TEXT_X + 64 + extra), 0, 14)}
				Position={new UDim2(0, TEXT_X, 0, 5)}
				BackgroundTransparency={1}
			/>
			<textlabel
				Text={`${amount}/${props.owned}`}
				TextSize={11}
				TextColor3={UICONSTS.color.white}
				TextXAlignment={"Right"}
				Size={new UDim2(0, 58, 0, 14)}
				Position={new UDim2(1, -(8 + extra), 0, 5)}
				AnchorPoint={new Vector2(1, 0)}
				BackgroundTransparency={1}
			/>


			{reorderable && (
				<frame
					ref={gripRef}
					Size={new UDim2(0, GRIP_W, 1, -8)}
					Position={new UDim2(1, -4, 0.5, 0)}
					AnchorPoint={new Vector2(1, 0.5)}
					BackgroundColor3={UICONSTS.color.custom_color_mid_dark}
					BorderSizePixel={0}
					Event={{ InputBegan: (_, i) => beginReorder(i) }}
				>
					<uicorner CornerRadius={new UDim(0, 3)} />
					<uilistlayout
						FillDirection={"Vertical"}
						HorizontalAlignment={"Center"}
						VerticalAlignment={"Center"}
						Padding={new UDim(0, 3)}
					/>
					{[0, 1, 2].map((n) => (
						<frame
							key={`bar_${n}`}
							Size={new UDim2(0, 10, 0, 2)}
							BackgroundColor3={UICONSTS.color.white}
							BackgroundTransparency={0.3}
							BorderSizePixel={0}
						/>
					))}
				</frame>
			)}

			{/* slider: click to jump, hold to drag */}
			<textbutton
				ref={trackRef}
				Text=""
				AutoButtonColor={false}
				BackgroundTransparency={1}
				BorderSizePixel={0}
				Size={new UDim2(1, -(TEXT_X + 12 + extra), 0, 16)}
				Position={new UDim2(0, TEXT_X, 1, -6)}
				AnchorPoint={new Vector2(0, 1)}
				Event={{
					InputBegan: (_, input) => {
						if (input.UserInputType !== Enum.UserInputType.MouseButton1) return;
						setSliding(true);
						setFromX(input.Position.X);
					},
				}}
			>
				<frame
					Size={new UDim2(1, 0, 0, 4)}
					Position={UDim2.fromScale(0, 0.5)}
					AnchorPoint={new Vector2(0, 0.5)}
					BackgroundColor3={UICONSTS.color.custom_color_mid_dark}
					BorderSizePixel={0}
				>
					<uicorner CornerRadius={new UDim(0, 2)} />
					<frame Size={UDim2.fromScale(alpha, 1)} BackgroundColor3={ACCENT} BorderSizePixel={0}>
						<uicorner CornerRadius={new UDim(0, 2)} />
					</frame>
				</frame>
				<frame
					Size={new UDim2(0, 6, 0, 14)}
					Position={UDim2.fromScale(alpha, 0.5)}
					AnchorPoint={new Vector2(0.5, 0.5)}
					BackgroundColor3={UICONSTS.color.white}
					BorderSizePixel={0}
				>
					<uicorner CornerRadius={new UDim(0, 2)} />
				</frame>
			</textbutton>
		</frame>
	);
}

function ChipRow(props: SpareItem & { index: number }): Element {
	const [dragging, setDragging] = useState(false);
	const begin =  useRowDrag(props.icon, props.name,
		() => {
			const slot = slotAtMouse();
			if (slot !== undefined) RemoteEvents.requestSpareToSlot.fire(props.itemName, 1, slot);
		},
		setDragging,
	);
	return (
		<frame
			LayoutOrder={props.index}
			Size={new UDim2(1, 0, 0, ROW_HEIGHT - 8)}
			BackgroundColor3={UICONSTS.color.custom_color_mid}
			BackgroundTransparency={dragging ? 0.6 : 0}
			BorderSizePixel={0}
			Event={{ InputBegan: (_, i) => begin(i) }}
		>
			<uicorner CornerRadius={new UDim(0, 4)} />
			<imagelabel
				Image={props.icon}
				Size={new UDim2(0, ICON_SIZE, 0, ICON_SIZE)}
				Position={new UDim2(0, 6, 0.5, 0)}
				AnchorPoint={new Vector2(0, 0.5)}
				BackgroundTransparency={1}
			/>
			<textlabel
				Text={props.name}
				TextSize={11}
				TextColor3={UICONSTS.color.white}
				Size={new UDim2(1, -(TEXT_X + 8), 1, 0)}
				Position={new UDim2(0, TEXT_X, 0, 0)}
				TextXAlignment={"Left"}
				BackgroundTransparency={1}
			/>
		</frame>
	);
}