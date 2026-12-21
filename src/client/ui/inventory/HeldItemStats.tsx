// client/ui/inventory/HeldItemStats.tsx (new)
import React, { Element, useEffect, useState } from "@rbxts/react";
import { Players } from "@rbxts/services";
import { useInventoryItems } from "../hooks/useInventoryItems";
import { InventoryStore } from "../stores/InventoryStore";
import { ALL_SHOTGUNS, OFFHAND_SLOT } from "shared/data/items/all";
import { HELD_HAND_ATTRIBUTE } from "shared/data/items/weldItems";
import { isMagOut } from "client/clientutils/guns/magOut";
import { isMultiAmmo } from "shared/data/items/stats/guns/ammoTypes";
import { FIRE } from "shared/data/settings/fireSettings";

interface StatRow { label: string; text: string; fraction: number; color: Color3 }

const GOOD = Color3.fromRGB(110, 200, 110);
const BAD = Color3.fromRGB(210, 70, 60);
const NEUTRAL = Color3.fromRGB(235, 235, 235);

const SHELL_LABEL: Record<string, string> = {
	buck: "BUCKSHOT", bird: "BIRDSHOT", flechette: "FLECHETTE", dragon: "INCENDIARY", beanbag: "BEANBAG",
};
const SHELL_COLOR: Record<string, Color3> = {
	buck: Color3.fromRGB(235, 235, 235), bird: Color3.fromRGB(200, 220, 160), flechette: Color3.fromRGB(150, 200, 255),
	dragon: Color3.fromRGB(255, 130, 50), beanbag: Color3.fromRGB(240, 220, 120),
};

/** One place that knows the units: ammo cur/max, fuel in litres, condition in percent. */
export function getStatRows(item: ItemData, shell?: string): StatRow[] {
	const rows: StatRow[] = [];
	const frac = (cur: number, max: number) => (max > 0 ? math.clamp(cur / max, 0, 1) : 0);

	if (item.currentAmmo !== undefined && item.maxAmmo !== undefined) {
		rows.push({
			label: shell !== undefined ? (SHELL_LABEL[shell] ?? shell.upper()) : "AMMO",
			text: `${item.currentAmmo}/${item.maxAmmo}`,
			fraction: frac(item.currentAmmo, item.maxAmmo),
			color: item.currentAmmo <= 0 ? BAD : NEUTRAL,
		});
	}
	if (item.currentFuel !== undefined && item.maxFuel !== undefined) {
		const f = frac(item.currentFuel, item.maxFuel);
		rows.push({ label: "FUEL", text: `${math.floor(item.currentFuel)}L`, fraction: f, color: BAD.Lerp(NEUTRAL, f) });
	}
	// condition removed from here
	return rows;
}

/** Condition is shown as small plain text (no bar, no label). */
export function getConditionText(item: ItemData): { text: string; color: Color3 } | undefined {
	if (item.condition === undefined) return undefined;
	const f = math.clamp(item.condition / 100, 0, 1);
	return { text: `${math.round(item.condition)}%`, color: BAD.Lerp(GOOD, f) };
}

function Stat(props: { row: StatRow }): Element {
	return (
		<frame Size={UDim2.fromOffset(72, 30)} BackgroundTransparency={1}>
			<textlabel Text={props.row.label} TextSize={8} TextColor3={new Color3(0.7, 0.7, 0.7)}
				Size={new UDim2(1, 0, 0, 10)} BackgroundTransparency={1} />
			<textlabel Text={props.row.text} TextSize={14} TextColor3={props.row.color}
				Position={UDim2.fromOffset(0, 9)} Size={new UDim2(1, 0, 0, 14)} BackgroundTransparency={1} />
			<frame Position={UDim2.fromOffset(0, 25)} Size={new UDim2(1, 0, 0, 3)}
				BackgroundColor3={new Color3(0.15, 0.15, 0.15)} BorderSizePixel={0}>
				<frame Size={UDim2.fromScale(props.row.fraction, 1)} BackgroundColor3={props.row.color} BorderSizePixel={0} />
			</frame>
		</frame>
	);
}

export function HeldItemStats(): Element {
	const items = useInventoryItems(); // re-renders on every inventorySync
	const [akimbo, setAkimbo] = useState(false);
    const [mainHand, setMainHand] = useState<Hand>("Right");
    const [magState, setMagState] = useState<{ Left: boolean; Right: boolean }>({ Left: false, Right: false });
    const [nextShell, setNextShell] = useState<{ Left?: string; Right?: string }>({});
    const [afterShell, setAfterShell] = useState<{ Left?: string; Right?: string }>({});
    const [fuel, setFuel] = useState<number>();

    useEffect(() => {
        let conns: RBXScriptConnection[] = [];
        const bind = (char: Model | undefined) => {
            for (const c of conns) c.Disconnect();
            conns = [];
            if (char === undefined) return;
            const read = () => {
                setAkimbo(char.GetAttribute("OffhandRole") === "Akimbo");
                setMainHand(char.GetAttribute(HELD_HAND_ATTRIBUTE) === "Left" ? "Left" : "Right");
                setMagState({ Left: isMagOut("Left"), Right: isMagOut("Right") });
                const attr = (name: string) => {
                    const v = char.GetAttribute(name);
                    return typeIs(v, "string") ? v : undefined;
                };
                setNextShell({ Left: attr("NextLeft"), Right: attr("NextRight") });
                setAfterShell({ Left: attr("AfterLeft"), Right: attr("AfterRight") });

                const f = char.GetAttribute("Fuel");
                setFuel(typeIs(f, "number") ? f : undefined);
            };
            read();
            conns.push(char.GetAttributeChangedSignal("OffhandRole").Connect(read));
            conns.push(char.GetAttributeChangedSignal(HELD_HAND_ATTRIBUTE).Connect(read));
            conns.push(char.GetAttributeChangedSignal("MagOutLeft").Connect(read));
            conns.push(char.GetAttributeChangedSignal("MagOutRight").Connect(read));

            conns.push(char.GetAttributeChangedSignal("NextLeft").Connect(read));
            conns.push(char.GetAttributeChangedSignal("NextRight").Connect(read));
            conns.push(char.GetAttributeChangedSignal("AfterLeft").Connect(read));
            conns.push(char.GetAttributeChangedSignal("AfterRight").Connect(read));

            conns.push(char.GetAttributeChangedSignal("Fuel").Connect(read));
        };
        bind(Players.LocalPlayer.Character);
        const added = Players.LocalPlayer.CharacterAdded.Connect(bind);
        return () => {
            added.Disconnect();
            for (const c of conns) c.Disconnect();
        };
    }, []);

	const main = items.find((i) => i.slot === "H" + InventoryStore.getCurrentSlot());
    const off = akimbo ? items.find((i) => i.slot === OFFHAND_SLOT) : undefined;
    const offHand: Hand = mainHand === "Right" ? "Left" : "Right";

   const groups: {
	name: string;
	hand: Hand;
	rows: StatRow[];
	cond: { text: string; color: Color3 } | undefined;
	magOut: boolean;
    shell?: string;
    }[] = [];


    const candidates: { item: ItemData; hand: Hand }[] = [];
    if (main !== undefined) candidates.push({ item: main, hand: mainHand });
    if (off !== undefined) candidates.push({ item: off, hand: offHand });

    for (const { item, hand } of candidates) {
	if (item.name === "") continue;
    const shell = ALL_SHOTGUNS.includes(item.name) ? nextShell[hand] : undefined;
    const shown = item.name === "Jerrycan" && fuel !== undefined
        ? { ...item, currentFuel: fuel, maxFuel: FIRE.oil.capacity }
        : item;
    const rows = getStatRows(shown, shell);
	const cond = getConditionText(item);
	if (rows.size() > 0 || cond !== undefined) {
		groups.push({ name: item.name, hand, rows, cond, magOut: magState[hand], shell: isMultiAmmo(item.name) ? afterShell[hand] : undefined,});
	}
}

    if (groups.size() === 0) return <frame Visible={false} />;

	return (
		<frame AutomaticSize={"XY"} Size={UDim2.fromOffset(0, 0)} AnchorPoint={new Vector2(0.5, 1)}
			Position={UDim2.fromScale(0.5, 0.9)} BackgroundTransparency={1}>
			<uilistlayout
                FillDirection={"Horizontal"}
                HorizontalAlignment={"Center"}
                SortOrder={"LayoutOrder"}
                Padding={new UDim(0, 18)}
            />
            {groups.map((g) => (
                <frame
                    key={`g_${g.hand}`}
                    AutomaticSize={"XY"}
                    Size={UDim2.fromOffset(0, 0)}
                    BackgroundTransparency={1}
                    LayoutOrder={g.hand === "Left" ? 0 : 1}
                >
                   <uilistlayout FillDirection={"Vertical"} SortOrder={"LayoutOrder"} HorizontalAlignment={"Center"} Padding={new UDim(0, 2)} />

                    {/* always reserve the row so the stats don't jump when the mag comes out */}
                    <textlabel
                        LayoutOrder={0}
                        AutomaticSize={"XY"}
                        Size={UDim2.fromOffset(0, 12)}
                        BackgroundTransparency={1}
                        Text={g.magOut ? "MAG OUT" : " "}
                        TextSize={11}
                        TextColor3={Color3.fromRGB(255, 190, 60)}
                        Font={Enum.Font.GothamBold}
                    />

                    <frame LayoutOrder={1} AutomaticSize={"XY"} Size={UDim2.fromOffset(0, 0)} BackgroundTransparency={1}>
                        <uilistlayout FillDirection={"Horizontal"} Padding={new UDim(0, 8)} />
                        {g.rows.map((r) => (
                            <Stat key={r.label} row={r} />
                        ))}
                    </frame>

                    {g.shell !== undefined && (
                        <textlabel
                            LayoutOrder={2}
                            AutomaticSize={"X"}
                            Size={UDim2.fromOffset(0, 11)}
                            BackgroundTransparency={1}
                            Text={`NEXT: ${SHELL_LABEL[g.shell] ?? g.shell.upper()}`}
                            TextSize={10}
                            TextColor3={SHELL_COLOR[g.shell] ?? NEUTRAL}
                            Font={Enum.Font.GothamBold}
                        />
                    )}

                    {g.cond !== undefined && (
                            <textlabel
                                LayoutOrder={3}
                                AutomaticSize={"X"}
                                Size={UDim2.fromOffset(0, 11)}
                                BackgroundTransparency={1}
                                Text={g.cond.text}
                                TextSize={10}
                                TextColor3={NEUTRAL}
                                Font={Enum.Font.Gotham}
                            />
                        )}
                </frame>
            ))}
		</frame>
	);
}