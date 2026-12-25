//src/client/ui/inventory/Inventory.tsx
import React, { Element, useRef, useState, useEffect } from "@rbxts/react";
import { UserInputService, Players, Workspace, ContextActionService } from "@rbxts/services";
import { useInventoryItems } from "../hooks/useInventoryItems";
import { HotbarItem } from "./HotbarItem";
import { HotbarSlot } from "./HotbarSlot";
import { RemoteEvents } from "client/network";
import { BackpackSlot } from "./BackpackSlot";
import { ItemActionsInfo } from "./ItemActionsInfo";
import { BodyStats } from "./BodyStats";
import { PlayerList } from "./PlayerList";
import { UICONSTS } from "../Uistyle";
import { SpareItem, SpareItems } from "./SpareItems";
import {
	HOTBAR_SLOT_NUMBERS,
	BACKPACK_SLOT_NUMBERS,
	VALID_HOTBAR_SLOTS,
	OFFHAND_SLOT_NUMBERS,
	AMMO_BY_ITEM,
	CHIP_SLOT_NUMBERS,
	ALL_CHIPS,
} from "shared/data/items/all";
import { getItemIcon, ITEM_ICON_MAP } from "shared/data/items/icons";
import { SpareItemCategories } from "shared/data/items/stats/guns/ammoStats";
import { useSlotLayouts } from "../hooks/useSlotLayouts";
import { AMMO_TYPES, AMMO_LABEL, isShell } from "shared/data/items/stats/guns/ammoTypes";
import { useAmmoReserves } from "../hooks/useAmmoReserves";
import { HeldItemStats } from "./HeldItemStats";
import { healthRegenAtom, inventoryOpenAtom, saturationAtom, speedAtom } from "client/clientAtoms";
import { useAtom } from "@rbxts/react-charm";
import { useOffhandState } from "../hooks/useOffhandState";
import { useChipSpares } from "../hooks/useChipSpares";
import { StatReadout } from "./StatReadout";
import { canBeCrutch } from "shared/data/items/itemRegistry";
import { ammoOrderAtom } from "../stores/AmmoPriorityStore";

// print("INV imports", {
// 	ItemActionsInfo, HeldItemStats, BodyStats, PlayerList, SpareItems,
// 	StatReadout, HotbarItem, HotbarSlot, BackpackSlot,
// });
//Notes
//add shift clicking
//two tab modes: hold / toggle

// const HOTBAR_SLOT_NUMBERS = ["H1", "H2", "H3", "H4", "H5", "H6", "H7"];
// const BACKPACK_SLOT_NUMBERS = ["B1", "B2", "B3", "B4", "B5", "B6", "B7"];

const SELECT_SLOT_ACTIONS = HOTBAR_SLOT_NUMBERS.map((n) => `SelectHotbarSlot${n}`);

type SlotLayouts = { [slot: string]: SlotLayoutData | undefined };

function resolveSpareItemCategory(itemName: string): string | undefined {
	for (const [category, items] of pairs(SpareItemCategories)) {
		// eslint-disable-next-line roblox-ts/lua-truthiness, roblox-ts/no-any
		if (items.includes(itemName)) {
			return category;
		}
	}
}

interface InventoryProps {
	previewMode?: boolean;
}

export function useSpare(name: string): number {
	const [n, setN] = useState((Players.LocalPlayer.GetAttribute(`Spare_${name}`) as number | undefined) ?? 0);
	useEffect(() => {
		const c = Players.LocalPlayer.GetAttributeChangedSignal(`Spare_${name}`).Connect(() =>
			setN((Players.LocalPlayer.GetAttribute(`Spare_${name}`) as number | undefined) ?? 0),
		);
		return () => c.Disconnect();
	}, [name]);
	return n;
}

export function Inventory({ previewMode = false }: InventoryProps): Element {
	const backPackVisible = useAtom(inventoryOpenAtom);
	const inventoryRef = useRef<Frame>();
	const hotbarSlotsRef = useRef<Frame>();
	const backpackSlotsRef = useRef<Frame>();
	const [modalTrue, setModalTrue] = useState(false);

	const chipHolderRef = useRef<Frame>();
	const chipSlotLayouts = useSlotLayouts(chipHolderRef, inventoryRef, CHIP_SLOT_NUMBERS, [backPackVisible]);

	const actualStore = useInventoryItems() ?? [];

	const offhandHolderRef = useRef<Frame>();
	const [crutchPrompt, setCrutchPrompt] = useState<ItemData | undefined>();

	const [heldSlots, setHeldSlots] = useState<string[]>([]);
	const heldCountRef = useRef(0);
	const tabHeldRef = useRef(false);

	const anyHeld = heldSlots.size() > 0;
	heldCountRef.current = heldSlots.size();

	const ammoOrder = useAtom(ammoOrderAtom);

	//left/right
	const { side: offhandSide, locked: offhandLocked } = useOffhandState();
	const offhandSlotLayouts = useSlotLayouts(offhandHolderRef, inventoryRef, OFFHAND_SLOT_NUMBERS, [offhandSide]);
	// const offhandSlotLayouts = useSlotLayouts(offhandHolderRef, inventoryRef, OFFHAND_SLOT_NUMBERS);
	// print("inve -", actualStore, backPackVisible, inventoryRef, hotbarSlotsRef);

	const savedItems = [
		{ amount: 1, icon: "rbxassetid://92013585204915", slot: "H1", name: "Claw", slotType: "Hotbar" as SlotType },
		{
			amount: 1,
			icon: "rbxassetid://130034847070965",
			slot: "H2",
			name: "Fireaxe",
			slotType: "Hotbar" as SlotType,
		},
		// Preview items
	];

	const ITEM_BY_AMMO: Record<string, string> = {};
	for (const [item, t] of pairs(AMMO_BY_ITEM)) ITEM_BY_AMMO[t] = item;

	const reserves = useAmmoReserves();
	const chipSpares = useChipSpares();

	const handleHeldChange = (slot: string, held: boolean) => {
		setHeldSlots((prev) => {
			const without = prev.filter((s) => s !== slot);
			return held ? [...without, slot] : without;
		});
	};

	// const spareItems: SpareItem[] = AMMO_TYPES.map((t) => ({
	// 	category: "Ammo",
	// 	ammoType: t,
	// 	name: AMMO_LABEL[t],
	// 	icon: "",
	// 	owned: reserves[t],
	// 	selectedDropAmount: 0,
	// 	itemName: ITEM_BY_AMMO[t],
	// }));

	const ammoEntries: SpareItem[] = ammoOrder.map((t) => ({
		category: isShell(t) ? "Shells" : "Ammo",
		ammoType: t,
		itemName: ITEM_BY_AMMO[t],
		name: AMMO_LABEL[t],
		icon: "",
		owned: reserves[t],
		selectedDropAmount: 0,
	}));
	const chipEntries: SpareItem[] = ALL_CHIPS.map((c) => ({
		category: "Chips",
		itemName: c,
		name: c.upper(),
		icon: ITEM_ICON_MAP[c] ?? "",
		owned: chipSpares[c],
		selectedDropAmount: 1,
	}));
	const spareItems = [...ammoEntries, ...chipEntries];

	const handleDropAmmo = (t: AmmoType, amount: number) => RemoteEvents.requestDropAmmo.fire(t, amount);

	let inventoryStore: ItemData[] = [];
	// let itemStore: //TBA

	inventoryStore = [
		...["H1", "H2", "H3", "H4", "H5", "H6", "H7"].map((slot) => {
			const foundItem = savedItems.find((item) => item.slot === slot);
			return {
				slot,
				slotType: "Hotbar" as SlotType,
				name: "",
				icon: "",
				amount: 0,
				...foundItem,
			};
		}),
		...["B1", "B2", "B3", "B4", "B5", "B6", "B7"].map((slot) => {
			const foundItem = savedItems.find((item) => item.slot === slot);
			return {
				slot,
				slotType: "Backpack" as SlotType,
				name: "",
				icon: "",
				amount: 0,
				...foundItem,
			};
		}),
		...["O1"].map((slot) => ({
			slot,
			slotType: "Offhand" as SlotType,
			name: "",
			icon: "",
			amount: 0,
			...savedItems.find((i) => i.slot === slot),
		})),
	] as ItemData[];

	if (!previewMode) {
		inventoryStore = actualStore;
	}
	// ? (
	// : //["amount"] = 1,
	//   //  ["icon"] = "rbxassetid://92013585204915",
	//   //  ["name"] = "Claw",
	//   //  ["slot"] = "H1",
	//   //  ["slotType"] = "Hotbar"

	//   // 		{ amount: 1, icon: "rbxassetid://92013585204915", slot: "H1", name: "Claw", slotType: "Hotbar" },
	//   // 		{ amount: 1, icon: "rbxassetid://130034847070965", slot: "H2", name: "Fireaxe", slotType: "Hotbar" },
	//   // 		{ amount: 0, slot: "B7", slotType: "Backpack" },
	//   //   ] as ItemData[])
	//   ;
	const hotbarSlotLayouts = useSlotLayouts(hotbarSlotsRef, inventoryRef, HOTBAR_SLOT_NUMBERS);
	const backpackSlotLayouts = useSlotLayouts(backpackSlotsRef, inventoryRef, BACKPACK_SLOT_NUMBERS, [
		backPackVisible,
	]);

	useEffect(() => {
		const inputBegan = UserInputService.InputBegan.Connect((inp, proc) => {
			if (!proc && inp.KeyCode === Enum.KeyCode.Tab) {
				tabHeldRef.current = true;
				setModalTrue(true);
				inventoryOpenAtom(true);
			}
		});
		const inputEnded = UserInputService.InputEnded.Connect((inp, proc) => {
			if (!proc && inp.KeyCode === Enum.KeyCode.Tab) {
				tabHeldRef.current = false;
				inventoryOpenAtom(false);
				// keep the cursor free while an item is still being dragged
				if (heldCountRef.current === 0) setModalTrue(false);
			}
		});
		return () => {
			inputBegan.Disconnect();
			inputEnded.Disconnect();
		};
	}, []);

	useEffect(() => {
		if (!anyHeld && !tabHeldRef.current) setModalTrue(false);
	}, [anyHeld]);

	const handleDrop = (draggedItem: ItemData, targetSlotId: string) => {
		RemoteEvents.requestMoveOrSwapItem.fire(draggedItem.slot, targetSlotId);
	};

	const handleDropGround = (item: ItemData) => {
		RemoteEvents.requestDropItem.fire(item.slot);
	};

	//shift click
	const handleQuickMove = (item: ItemData) => {
		if (item.name === "") return;

		// hotbar -> backpack, backpack -> hotbar
		const targetSlots = item.slotType === "Hotbar" ? BACKPACK_SLOT_NUMBERS : HOTBAR_SLOT_NUMBERS;

		const emptySlot = targetSlots.find((slotId) => {
			const found = inventoryStore.find((i) => i.slot === slotId);
			return found !== undefined && found.name === "";
		});

		if (emptySlot === undefined) return; // target section is full, do nothing

		RemoteEvents.requestMoveOrSwapItem.fire(item.slot, emptySlot);
	};

	const promptLayout =
		crutchPrompt !== undefined
			? hotbarSlotLayouts[crutchPrompt.slot] ??
			  backpackSlotLayouts[crutchPrompt.slot] ??
			  offhandSlotLayouts[crutchPrompt.slot]
			: undefined;

	return (
		<frame key={"Inventory"} ref={inventoryRef} Size={UDim2.fromScale(1, 1)} BackgroundTransparency={1}>
			<ItemActionsInfo />
			<HeldItemStats />
			<BodyStats visible={backPackVisible || previewMode} chipRef={chipHolderRef} />
			<PlayerList previewMode={previewMode} />

			{/*backpack contents background*/}
			<frame
				Size={UDim2.fromScale(0.25, 0.5)}
				AnchorPoint={new Vector2(1, 1)}
				Position={UDim2.fromScale(0.99, 0.99)}
				BackgroundColor3={UICONSTS.color.custom_color_mid_dark}
				ZIndex={-2}
				Visible={backPackVisible || previewMode}
			>
				<textbutton
					Text=""
					AutoButtonColor={false}
					BackgroundTransparency={1}
					BorderSizePixel={0}
					Size={UDim2.fromScale(1, 1)}
					ZIndex={-2}
				/>
				<uiaspectratioconstraint AspectRatio={1.4 / 2} />
				<frame
					key={"BackpackContainer"}
					Size={UDim2.fromScale(0.96, 0.98)}
					AnchorPoint={new Vector2(0.5, 1)}
					Position={UDim2.fromScale(0.5, 0.99)}
					ZIndex={-1}
					BackgroundTransparency={1}
					BackgroundColor3={UICONSTS.color.custom_color_mid_dark}
				>
					{/*backpack (top 8 slot section) */}
					<frame
						ref={backpackSlotsRef}
						key={"Backpack Contents"}
						Size={UDim2.fromScale(1, 0.4)}
						AnchorPoint={new Vector2(0.5, 0)}
						Position={UDim2.fromScale(0.5, 0.02)}
						BackgroundColor3={UICONSTS.color.custom_color_mid}
						BorderColor3={new Color3(0.3, 0.3, 0.3)}
						BorderSizePixel={1}
						ZIndex={-1}
					>
						<uiaspectratioconstraint AspectRatio={200 / 110} />
						<uigridlayout
							FillDirection={"Horizontal"}
							FillDirectionMaxCells={4}
							CellSize={UDim2.fromScale(0.23, 0.5)}
							CellPadding={UDim2.fromOffset(5, -5)}
							HorizontalAlignment={"Center"}
							VerticalAlignment={"Center"}
						/>
						{BACKPACK_SLOT_NUMBERS.map((slotNum) => (
							<BackpackSlot key={`BackpackSlot_${slotNum}`} />
						))}
					</frame>

					<SpareItems previewMode={previewMode} spareItems={spareItems} onDropAmmo={handleDropAmmo} />
				</frame>
			</frame>
			<textbutton Modal={modalTrue} Transparency={1} TextTransparency={1} />

			{/*the actual draggable items. this block was problematic and still hard to display on story*/}
			{inventoryStore.map((item) => {
				const isHotbar = item.slotType === "Hotbar";
				const isOffhand = item.slotType === "Offhand";

				const isChip = item.slotType === "Chip";
				let layout = isHotbar
					? hotbarSlotLayouts[item.slot]
					: isOffhand
					? offhandSlotLayouts[item.slot]
					: isChip
					? chipSlotLayouts[item.slot]
					: backpackSlotLayouts[item.slot];
				if (previewMode && !layout) {
					layout = {
						position: isHotbar ? UDim2.fromScale(0.4, 0.95) : UDim2.fromScale(0.8, 0.5),
						size: UDim2.fromOffset(60, 60),
					};
				}
				if (!layout || !item) return; // Added check for item

				// above the return, after the layouts are computed

				const { position, size } = layout;
				const centerOffset = UDim2.fromOffset(size.X.Offset / 2, size.Y.Offset / 2);
				const centeredPosition = position.add(centerOffset);
				const isVisible =
					isHotbar || isOffhand || ((item.slotType === "Backpack" || isChip) && backPackVisible);
				// eslint-disable-next-line roblox-ts/lua-truthiness
				const iconId = getItemIcon(item.name);

				return (
					<HotbarItem
						key={(isHotbar ? "HotbarItem_" : "BackpackItem_") + item.slot}
						slot={item.slot}
						name={item.name}
						icon={iconId}
						slotType={item.slotType}
						amount={item.amount}
						visible={isVisible}
						onDrop={handleDrop}
						onQuickMove={handleQuickMove}
						onDropGround={handleDropGround}
						initialSize={size}
						initialPos={centeredPosition}
						onContext={(it) => setCrutchPrompt(canBeCrutch(it.name) ? it : undefined)}
						onDropSpare={(it) => {
							// print("fire request slot to spare,", it);
							RemoteEvents.requestSlotToSpare.fire(it.slot);
						}}
						onHeldChange={handleHeldChange}
					/>
				);
			})}

			{crutchPrompt !== undefined && promptLayout !== undefined && (
				<textbutton
					key="CrutchPromptCatcher"
					Text=""
					BackgroundTransparency={1}
					Size={UDim2.fromScale(1, 1)}
					ZIndex={49}
					Event={{ Activated: () => setCrutchPrompt(undefined) }}
				/>
			)}
			{crutchPrompt !== undefined && promptLayout !== undefined && (
				<textbutton
					key="CrutchPromptButton"
					Text="Use as crutch"
					TextSize={11}
					ZIndex={50}
					TextColor3={new Color3(1, 1, 1)}
					BackgroundColor3={new Color3(0.12, 0.12, 0.12)}
					Size={UDim2.fromOffset(92, 22)}
					AnchorPoint={new Vector2(0.5, 1)}
					Position={promptLayout.position.add(UDim2.fromOffset(promptLayout.size.X.Offset / 2, -4))}
					Event={{
						Activated: () => {
							RemoteEvents.requestToggleCrutch.fire(crutchPrompt.slot);
							setCrutchPrompt(undefined);
						},
					}}
				/>
			)}

			{/*hotbar slot background*/}
			<frame
				key={"Hotbar slots"}
				ref={hotbarSlotsRef}
				Size={UDim2.fromScale(0.36, 0.08)}
				AnchorPoint={new Vector2(0.5, 1)}
				Position={UDim2.fromScale(0.5, 0.99)}
				BackgroundColor3={new Color3(0.1, 0.1, 0.1)}
				BorderSizePixel={1}
				BorderColor3={new Color3(0.3, 0.3, 0.3)}
				ZIndex={-1}
			>
				<uipadding PaddingLeft={new UDim(0, 7)} PaddingRight={new UDim(0, 7)} />
				<uilistlayout
					FillDirection={"Horizontal"}
					HorizontalAlignment={"Center"}
					VerticalAlignment={"Center"}
					Padding={new UDim(0, 6)}
				/>
				<uiaspectratioconstraint AspectRatio={HOTBAR_SLOT_NUMBERS.size() + 0.4} />
				{VALID_HOTBAR_SLOTS.map((slotNum) => (
					<HotbarSlot key={`HotbarSlot_H${slotNum}`} slotNumber={slotNum} />
				))}
			</frame>

			<frame
				key="OffhandAnchor"
				BackgroundTransparency={1}
				ZIndex={-1}
				Size={UDim2.fromScale(0.36, 0.08)}
				AnchorPoint={new Vector2(0.5, 1)}
				Position={UDim2.fromScale(0.5, 0.99)}
			>
				<StatReadout
					position={
						offhandSide === "Left"
							? new UDim2(-1 / (HOTBAR_SLOT_NUMBERS.size() + 0.4), -14, 1, 0)
							: new UDim2(0, -8, 1, 0)
					}
				/>
				<uiaspectratioconstraint AspectRatio={HOTBAR_SLOT_NUMBERS.size() + 0.4} />
				<frame
					key="OffhandHolder"
					ref={offhandHolderRef}
					Size={UDim2.fromScale(1 / (HOTBAR_SLOT_NUMBERS.size() + 0.4), 1)}
					AnchorPoint={new Vector2(offhandSide === "Left" ? 1 : 0, 0.5)}
					Position={offhandSide === "Left" ? new UDim2(0, -6, 0.5, 0) : new UDim2(1, 6, 0.5, 0)}
					BackgroundColor3={offhandLocked ? new Color3(0.3, 0.08, 0.08) : new Color3(0.1, 0.1, 0.1)}
					BorderSizePixel={1}
					BorderColor3={new Color3(0.3, 0.3, 0.3)}
					ZIndex={-1}
				>
					{/* <uipadding PaddingLeft={new UDim(0, 7)} PaddingRight={new UDim(0, 7)} /> */}
					<OffhandSlot locked={offhandLocked} />
				</frame>
			</frame>
		</frame>
	);
}

export function OffhandSlot(props: { locked: boolean }): Element {
	return (
		<frame
			key="OffhandSlot_O1"
			Size={UDim2.fromScale(1, 1)}
			BackgroundTransparency={0}
			AnchorPoint={new Vector2(0, 0.5)}
			Position={UDim2.fromScale(0, 0.5)}
			ZIndex={0}
			BackgroundColor3={UICONSTS.color.darkgray}
			BorderSizePixel={0}
			// BorderColor3={new Color3(1, 1, 1)} /* + HotbarSlot's exact props */
		>
			{props.locked && (
				<textlabel
					Size={UDim2.fromScale(1, 1)}
					BackgroundTransparency={1}
					Text="X"
					TextScaled
					TextColor3={new Color3(0.8, 0.2, 0.2)}
				/>
			)}
			<uiaspectratioconstraint AspectRatio={1} />
		</frame>
	);
}

// const spareItems: SpareItem[] = [
// 	{
// 		category: "Ammo",
// 		name: ".45 ACP",
// 		icon: "",
// 		owned: 45,
// 		selectedDropAmount: 38,
// 	},
// 	{
// 		category: "Ammo",
// 		name: "7.62 NATO",
// 		icon: "",
// 		owned: 10,
// 		selectedDropAmount: 0,
// 	},
// 	{
// 		category: "Ammo",
// 		name: "BB Pellet",
// 		icon: "",
// 		owned: 10,
// 		selectedDropAmount: 0,
// 	},
// 	{
// 		category: "Material",
// 		name: "Rusted Nail",
// 		icon: "",
// 		owned: 10,
// 		selectedDropAmount: 7,
// 	},
// 	{
// 		category: "Material",
// 		name: "String",
// 		icon: "",
// 		owned: 30,
// 		selectedDropAmount: 1,
// 	},
// 	{
// 		category: "Material",
// 		name: "Black Powder",
// 		icon: "",
// 		owned: 32,
// 		selectedDropAmount: 32,
// 	},
// ];
