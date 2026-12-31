/* eslint-disable roblox-ts/lua-truthiness */
import React, { useState, useRef, Element, useEffect } from "@rbxts/react";
import { GuiService, Players, UserInputService } from "@rbxts/services";
import { CHIP_COLORS, UICONSTS } from "../Uistyle";
import { slotAtMouse, guiUnderMouse, overSpare } from "./dropTarget";
import { createDragGhost, DragGhost } from "./DragGhost";
import { getDisplayName } from "shared/data/items/all";

// const playerGui = Players.LocalPlayer.WaitForChild("PlayerGui") as PlayerGui;

interface HotbarItemProps extends ItemData {
	visible: boolean;
	onDrop: (draggedItem: ItemData, targetSlot: string) => void; //drop item on valid slot
	onDropGround: (item: ItemData) => void; //drop item outside of UI
	initialPos: UDim2;
	initialSize: UDim2;
	onQuickMove: (item: ItemData) => void;
	onContext?: (it: ItemData) => void;
	onDropSpare: (item: ItemData) => void;
	onHeldChange?: (slot: string, held: boolean) => void;
}

const isShiftHeld = () =>
	UserInputService.IsKeyDown(Enum.KeyCode.LeftShift) || UserInputService.IsKeyDown(Enum.KeyCode.RightShift);

const getSlotIdFromName = (name: string, expectedPrefix: string, expectedSlotPrefix: string): string | undefined => {
	const parts = name.split("_");
	if (parts.size() === 2 && parts[0] === expectedPrefix && parts[1].sub(1, 1) === expectedSlotPrefix) {
		return parts[1];
	}
	return undefined;
};

export function HotbarItem(props: HotbarItemProps): Element {
	const [itemNameVisible, setItemNameVisible] = useState(false);
	const frameRef = useRef<Frame>();
	const [dragKey, setDragKey] = useState(0);

	const [held, setHeld] = useState(false);
	const heldRef = useRef(false);
	const visibleRef = useRef(props.visible);

	visibleRef.current = props.visible;
	const finishRef = useRef<() => void>(() => {});

	const ghostRef = useRef<DragGhost>();
	const [dragging, setDragging] = useState(false);
	useEffect(() => () => ghostRef.current?.destroyGhost(), []);

	function onMouseEnter() {
		if (props.name) setItemNameVisible(true);
	}

	function onMouseLeave() {
		setItemNameVisible(false);
	}

	function onDragStart() {
		if (isShiftHeld()) return;
		if (frameRef.current) {
			heldRef.current = true;
			setHeld(true);
			frameRef.current.ZIndex = 100;
			setItemNameVisible(false);
			ghostRef.current?.destroyGhost();
			ghostRef.current = createDragGhost(props.icon, frameRef.current.AbsoluteSize.X);
			setDragging(true);
		}
	}

	function finishDrag() {
		if (!heldRef.current || !frameRef.current) return;
		heldRef.current = false;
		setHeld(false);
		ghostRef.current?.destroyGhost();
		ghostRef.current = undefined;
		setDragging(false);

		const closedMidDrag = !visibleRef.current; // backpack was closed while dragging
		frameRef.current.ZIndex = 10;
		setDragKey((k) => k + 1);

		const targetSlotId = slotAtMouse(frameRef.current);
		if (targetSlotId !== undefined) {
			props.onDrop(props, targetSlotId);
		} else if (!closedMidDrag) {
			if (overSpare(frameRef.current)) {
				props.onDropSpare(props);
			} else {
				const under = guiUnderMouse(frameRef.current);
				const isOverContainer = under.some(
					(g) =>
						g.Name === "Hotbar slots" ||
						g.Name === "BackpackContainer" ||
						g.Name === "OffhandHolder" ||
						g.Name === "ChipHolder",
				);
				if (!isOverContainer) props.onDropGround(props);
			}
		}
		// closedMidDrag + no valid slot: do nothing, it snaps back below

		Promise.delay(0.05)
			.then(() => {
				if (frameRef.current) frameRef.current.Position = props.initialPos;
			})
			.catch((e) => warn(`HotbarItem position reset error: ${e}`));
	}
	finishRef.current = finishDrag;

	function onDrag(rbx: UIDragDetector, dragOffset: Vector2) {
		ghostRef.current?.destroyGhost();
		ghostRef.current = undefined;
		setDragging(false);

		if (!frameRef.current) return;
		if (isShiftHeld()) return;
		if (frameRef.current) {
			frameRef.current.Position = UDim2.fromOffset(dragOffset.X, dragOffset.Y);
		}
	}

	//doesnt lock the item in center of screen when backapack is closed
	useEffect(() => {
		if (!held) return;
		const c = UserInputService.InputEnded.Connect((i) => {
			if (i.UserInputType === Enum.UserInputType.MouseButton1) finishRef.current();
		});
		return () => c.Disconnect();
	}, [held]);

	//so while item is being dragged, closing tab doesnt close the modal that centers the mouse just yet
	useEffect(() => {
		props.onHeldChange?.(props.slot, held);
		return () => {
			// if this item unmounts mid-drag, don't leave the modal stuck open
			if (held) props.onHeldChange?.(props.slot, false);
		};
	}, [held]);

	const isEmpty = props.name === "";

	function onInputBegan(rbx: Frame, input: InputObject) {
		if (input.UserInputType === Enum.UserInputType.MouseButton2) {
			if (!isEmpty) props.onContext?.(props);
			return;
		}
		if (input.UserInputType !== Enum.UserInputType.MouseButton1) return;
		if (!isShiftHeld() || isEmpty) return;
		props.onQuickMove(props);
	}

	const noIcon = props.icon === "";

	return (
		<frame
			key={props.slot}
			ref={frameRef}
			ZIndex={10}
			Visible={!isEmpty && (props.visible || held)}
			Size={props.initialSize}
			BackgroundTransparency={1}
			AnchorPoint={new Vector2(0.5, 0.5)}
			Position={props.initialPos}
			Event={{
				MouseEnter: onMouseEnter,
				MouseLeave: onMouseLeave,
				InputBegan: onInputBegan,
			}}
		>
			{/*forgot why i set zindex 10 but i believe the zindex here isnt affecting shit so i resorted to moving everything else back by -1 instead of using this*/}
			{!isEmpty && (
				<uidragdetector
					key={`drag_${props.slot}_${dragKey}`}
					DragRelativity={"Absolute"}
					DragStyle={"TranslatePlane"}
					Event={{
						DragStart: onDragStart,
						DragContinue: onDrag,
						DragEnd: () => finishRef.current(),
					}}
				/>
			)}
			{!isEmpty && (
				<imagelabel
					Image={props.icon}
					ImageTransparency={dragging ? 1 : 0}
					Size={UDim2.fromScale(1, 1)}
					BackgroundTransparency={1}
					AnchorPoint={new Vector2(0.5, 0.5)}
					Position={UDim2.fromScale(0.5, 0.5)}
					BackgroundColor3={CHIP_COLORS[props.name] ?? UICONSTS.color.darkgray}
				>
					{/* displays item amount if stackable */}
					{props.amount !== undefined && props.amount > 1 && !dragging && (
						<textlabel
							Size={UDim2.fromScale(0.5, 0.5)}
							Position={UDim2.fromScale(1, 0)}
							AnchorPoint={new Vector2(1, 0)}
							BackgroundTransparency={1}
							Text={tostring(props.amount)}
							TextColor3={UICONSTS.color.white}
							TextStrokeTransparency={0}
							TextXAlignment={Enum.TextXAlignment.Center}
							TextYAlignment={Enum.TextYAlignment.Top}
							ZIndex={12}
						>
							<uipadding PaddingLeft={new UDim(0, 3)} PaddingTop={new UDim(0, 2)} />
						</textlabel>
					)}
					{/* displays item name */}
					{itemNameVisible && (
						<textlabel
							Size={UDim2.fromScale(1, 0.4)}
							Position={UDim2.fromScale(0.5, -0.1)}
							BackgroundColor3={UICONSTS.color.black}
							BackgroundTransparency={0.3}
							ZIndex={11}
							Visible={itemNameVisible}
							TextColor3={UICONSTS.color.white}
							Text={getDisplayName(props.name)}
							AutomaticSize={"X"}
						>
							<uipadding PaddingLeft={new UDim(0, 5)} PaddingRight={new UDim(0, 5)} />
						</textlabel>
					)}

					<uicorner CornerRadius={new UDim(0, 4)} />
				</imagelabel>
			)}
			<uiaspectratioconstraint />
		</frame>
	);
}
