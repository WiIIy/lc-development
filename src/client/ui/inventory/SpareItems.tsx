import React, { Element, useRef, useState, useEffect } from "@rbxts/react";
import { UICONSTS } from "../Uistyle";
import { UserInputService } from "@rbxts/services";
import { RemoteEvents } from "client/network";
import { slotAtMouse } from "./dropTarget";
import { useItemDrag } from "../hooks/useItemDrag";
import { moveAmmo } from "../stores/AmmoPriorityStore";

// print("SPAREITEM imports", {
// 	slotAtMouse, useItemDrag, moveAmmo
// });

export type SpareItem = {
	category: string;
	name: string;
	icon: string;
	owned: number;
	selectedDropAmount: number;
	ammoType?: AmmoType;
	itemName: string;
};

export function SpareItems(props: {
	previewMode: boolean;
	spareItems: SpareItem[];
	onDropAmmo: (t: AmmoType, amount: number) => void;
}): Element {
	const ammoItems = props.spareItems.filter((i) => i.category === "Ammo");
	const materialItems = props.spareItems.filter((i) => i.category === "Material");
	const shellItems = props.spareItems.filter((i) => i.category === "Shells");

	const section = (title: string, items: SpareItem[]) => (
		<frame AutomaticSize={"Y"} Size={UDim2.fromScale(1, 0)} BackgroundTransparency={1}>
			<uilistlayout FillDirection={"Vertical"} VerticalAlignment={"Top"} />
			<CategorySection text={title} />
			{items.map((item) => (
				<SpareItemRow key={`${item.category}_${item.name}`} {...item} onDrop={props.onDropAmmo} />
			))}
		</frame>
	);

	const chipRows: Element[] = [];
	props.spareItems
		.filter((i) => i.category === "Chips" && i.owned > 0)
		.forEach((item, entry) => {
			for (let copy = 0; copy < item.owned; copy++) {
				chipRows.push(<ChipRow key={`Chip_${item.itemName}_${entry}_${copy}`} {...item} />);
			}
		});

	return (
		<frame
			key="SpareItemsPanel"
			Size={UDim2.fromScale(1, 0.55)}
			AnchorPoint={new Vector2(0.5, 1)}
			Position={UDim2.fromScale(0.5, 0.98)}
		>
			<scrollingframe
				Size={UDim2.fromScale(0.98, 0.98)}
				AnchorPoint={new Vector2(0.5, 0.5)}
				CanvasSize={UDim2.fromScale(1)}
				AutomaticCanvasSize={"Y"}
				ScrollingDirection={"Y"}
				Position={UDim2.fromScale(0.5, 0.5)}
				BackgroundTransparency={1}
				ScrollBarThickness={5}
				ScrollBarImageColor3={UICONSTS.color.custom_color_mid_dark}
				ScrollBarImageTransparency={0}
			>
				<uilistlayout FillDirection={"Vertical"} SortOrder={"LayoutOrder"} HorizontalAlignment={"Center"} />
				{ammoItems.size() > 0 && section("Ammo", ammoItems)}
				{materialItems.size() > 0 && section("Material", materialItems)}
				{chipRows.size() > 0 && (
					<frame AutomaticSize={"Y"} Size={UDim2.fromScale(1, 0)} BackgroundTransparency={1}>
						<uilistlayout FillDirection={"Vertical"} VerticalAlignment={"Top"} />
						<CategorySection text="Chips" />
						{chipRows}
					</frame>
				)}
				{shellItems.size() > 0 && section("Shells (top loads first)", shellItems)}
			</scrollingframe>
		</frame>
	);
}

function CategorySection(props: { text: string }): Element {
	return (
		<textlabel
			Size={new UDim2(0.9, 0, 0, 16)}
			TextSize={12}
			Text={props.text}
			TextXAlignment={"Left"}
			BackgroundTransparency={1}
		/>
	);
}

const over = (g: GuiObject | undefined, p: Vector3, pad = 0) =>
	g !== undefined &&
	p.X >= g.AbsolutePosition.X - pad && p.X <= g.AbsolutePosition.X + g.AbsoluteSize.X + pad &&
	p.Y >= g.AbsolutePosition.Y - pad && p.Y <= g.AbsolutePosition.Y + g.AbsoluteSize.Y + pad;

	
function SpareItemRow(props: SpareItem & { onDrop?: (t: AmmoType, amount: number) => void }): Element {
	const barRef = useRef<TextButton>();
	const handRef = useRef<ImageButton>();
	const [selected, setSelected] = useState(props.selectedDropAmount);
	const [dragging, setDragging] = useState(false);

	const amount = math.min(selected, props.owned);
	const scaleX = props.owned > 0 ? amount / props.owned : 0;

	const beginItemDrag = useItemDrag(props.icon, (slot) => {
		if (amount >= 1) RemoteEvents.requestSpareToSlot.fire(props.itemName, amount, slot);
	});

	const setFromX = (x: number) => {
		const bar = barRef.current;
		if (bar === undefined || props.owned <= 0) return;
		const alpha = math.clamp((x - bar.AbsolutePosition.X) / bar.AbsoluteSize.X, 0, 1);
		setSelected(math.round(alpha * props.owned));
	};

	useEffect(() => {
		if (!dragging) return;
		const move = UserInputService.InputChanged.Connect((i) => {
			if (i.UserInputType === Enum.UserInputType.MouseMovement) setFromX(i.Position.X);
		});
		const up = UserInputService.InputEnded.Connect((i) => {
			if (i.UserInputType === Enum.UserInputType.MouseButton1) setDragging(false);
		});
		return () => {
			move.Disconnect();
			up.Disconnect();
		};
	}, [dragging, props.owned]);

	return (
		<frame
			Size={new UDim2(1, 0, 0, 40)}
			BackgroundTransparency={1}
			Event={{
				InputBegan: (_, input) => {
					if (amount < 1) return;
					const bar = barRef.current;
					if (over(bar, input.Position, bar?.AbsoluteSize.Y ?? 0) || over(handRef.current, input.Position))
						return;
					beginItemDrag(input);
				},
			}}
		>
			<imagelabel
				Image={props.icon}
				Size={UDim2.fromScale(0.7, 0.75)}
				Position={UDim2.fromScale(0.05, 0.5)}
				AnchorPoint={new Vector2(0, 0.5)}
				ZIndex={2}
				Event={{
					InputBegan: (_, i) => {
						if (i.UserInputType === Enum.UserInputType.MouseButton1) beginItemDrag(i);
					},
				}}
			>
				<uiaspectratioconstraint AspectRatio={1} />
			</imagelabel>

			{/* hand = drop */}
			<imagebutton
				Image={"rbxassetid://137537839033667"}
				Size={UDim2.fromScale(0.7, 0.7)}
				Position={UDim2.fromScale(0.8, 0.5)}
				AnchorPoint={new Vector2(0, 0.5)}
				ZIndex={2}
				BorderSizePixel={0}
				BackgroundColor3={UICONSTS.color.custom_color_mid_dark}
				Event={{
					Activated: () => {
						if (props.ammoType === undefined || amount < 1) return;
						props.onDrop?.(props.ammoType, amount);
					},
				}}
			>
				<uicorner CornerRadius={new UDim(0, 4)} />
				<uiaspectratioconstraint AspectRatio={1} />
			</imagebutton>

			{props.category === "Shells" && props.ammoType !== undefined && (
				<frame Size={UDim2.fromScale(1, 1)} BackgroundTransparency={1} ZIndex={2}>
					<textbutton Text="▲" TextSize={9} Size={new UDim2(0, 14, 0, 14)} Position={UDim2.fromScale(0.93, 0.25)}
						AnchorPoint={new Vector2(0.5, 0.5)} BackgroundColor3={UICONSTS.color.custom_color_mid_dark}
						Event={{ Activated: () => moveAmmo(props.ammoType!, -1) }} />
					<textbutton Text="▼" TextSize={9} Size={new UDim2(0, 14, 0, 14)} Position={UDim2.fromScale(0.93, 0.75)}
						AnchorPoint={new Vector2(0.5, 0.5)} BackgroundColor3={UICONSTS.color.custom_color_mid_dark}
						Event={{ Activated: () => moveAmmo(props.ammoType!, 1) }} />
					</frame>
				)}

			<textlabel
				Text={props.name}
				TextSize={9}
				Size={UDim2.fromScale(0.59, 0.4)}
				Position={UDim2.fromScale(0.18, 0.14)}
				TextXAlignment={"Left"}
				BackgroundTransparency={1}
			/>

			{/* the bar: click anywhere to jump, hold to drag */}
			<textbutton
				ref={barRef}
				Text=""
				AutoButtonColor={false}
				BorderSizePixel={0}
				BackgroundColor3={UICONSTS.color.custom_color_mid}
				Size={UDim2.fromScale(0.59, 0.16)}
				Position={UDim2.fromScale(0.18, 0.6)}
				Event={{
					InputBegan: (_, input) => {
						if (input.UserInputType !== Enum.UserInputType.MouseButton1) return;
						setDragging(true);
						setFromX(input.Position.X);
					},
				}}
			>
				{/* slider */}
				<frame
					Size={new UDim2(0, 5, 2, 0)}
					Position={UDim2.fromScale(scaleX, 0.5)}
					AnchorPoint={new Vector2(0.5, 0.5)}
					BackgroundColor3={UICONSTS.color.custom_color_dark}
					BorderSizePixel={0}
				>
					{/* amount that will be dropped */}
					<textlabel
						Text={tostring(amount)}
						Size={new UDim2(0, 30, 0, 12)}
						AnchorPoint={new Vector2(0.5, 0)}
						Position={UDim2.fromScale(0.5, 1.1)}
						TextSize={9}
						BackgroundTransparency={1}
					/>
				</frame>

				{/* total owned */}
				<textlabel
					Text={tostring(props.owned)}
					Size={new UDim2(0, 30, 0, 12)}
					AnchorPoint={new Vector2(1, 1)}
					Position={UDim2.fromScale(1, -0.4)}
					TextSize={9}
					BackgroundTransparency={1}
				/>
			</textbutton>
		</frame>
	);
}

function ChipRow(props: SpareItem): Element {
	const begin = useItemDrag(props.icon, (slot) => RemoteEvents.requestSpareToSlot.fire(props.itemName, 1, slot));
	return (
		<frame Size={new UDim2(1, 0, 0, 40)} BackgroundTransparency={1} Event={{ InputBegan: (_, i) => begin(i) }}>
			<imagelabel
				Image={props.icon}
				Size={new UDim2(0, 30, 0, 30)}
				Position={new UDim2(0, 10, 0.5, 0)}
				AnchorPoint={new Vector2(0, 0.5)}
				BackgroundTransparency={1}
			/>
			<textlabel
				Text={props.name}
				TextSize={9}
				Size={new UDim2(1, -56, 1, 0)}
				Position={new UDim2(0, 48, 0, 0)}
				TextXAlignment={"Left"}
				BackgroundTransparency={1}
			/>
		</frame>
	);
}
