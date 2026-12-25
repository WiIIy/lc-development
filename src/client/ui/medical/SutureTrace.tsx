// src/client/ui/medical/SutureTrace.tsx
import React, { Element, useMemo } from "@rbxts/react";
import { sutureAtom } from "client/clientAtoms";
import { useAtomValue } from "../hooks/useAtomValue";

const THREAD = Color3.fromRGB(10, 10, 10);
const SEWN = Color3.fromRGB(225, 225, 225);
const STITCH = Color3.fromRGB(215, 40, 40);
const HIT = Color3.fromRGB(70, 190, 110);
const MISSED = Color3.fromRGB(95, 45, 45);
const SKIN = Color3.fromRGB(255, 255, 255);

function segment(key: string, a: Vector2, b: Vector2, color: Color3, width: number, z: number): Element {
	const d = b.sub(a);
	const mid = a.add(b).div(2);
	return (
		<frame
			key={key}
			AnchorPoint={new Vector2(0.5, 0.5)}
			Position={UDim2.fromOffset(mid.X, mid.Y)}
			Size={UDim2.fromOffset(d.Magnitude + 2, width)}
			Rotation={math.deg(math.atan2(d.Y, d.X))}
			BackgroundColor3={color}
			BorderSizePixel={0}
			ZIndex={z}
		/>
	);
}

/** segments every 2 path points, up to `to` */
function thread(points: Vector2[], to: number, color: Color3, width: number, z: number): Element[] {
	const out: Element[] = [];
	for (let i = 0; i < to; i += 2) {
		out.push(segment(`${z}_${i}`, points[i], points[math.min(i + 2, to)], color, width, z));
	}
	return out;
}

function Dot(props: { at: Vector2; size: number; color: Color3; z: number; ring?: boolean }): Element {
	return (
		<frame
			AnchorPoint={new Vector2(0.5, 0.5)}
			Position={UDim2.fromOffset(props.at.X, props.at.Y)}
			Size={UDim2.fromOffset(props.size, props.size)}
			BackgroundColor3={props.color}
			BorderSizePixel={0}
			ZIndex={props.z}
		>
			<uicorner CornerRadius={new UDim(1, 0)} />
			{props.ring === true && <uistroke Thickness={3} Color={new Color3(0, 0, 0)} />}
		</frame>
	);
}

export function SutureTrace(): Element | undefined {
	const state = useAtomValue(sutureAtom);
	const points = state?.points;
	// the full thread never changes during a puzzle, so only build it once
	const track = useMemo(
		() => (points !== undefined ? thread(points, points.size() - 1, THREAD, 5, 2) : []),
		[points],
	);
	if (state === undefined || points === undefined) return undefined;

	const middle = points.reduce((sum, p) => sum.add(p), Vector2.zero).div(points.size());

	return (
		<frame key="SutureTrace" Size={UDim2.fromScale(1, 1)} BackgroundTransparency={1}>
			{/* patch of skin, so the black thread reads against any scene */}
			<frame
				AnchorPoint={new Vector2(0.5, 0.5)}
				Position={UDim2.fromOffset(middle.X, middle.Y)}
				Size={UDim2.fromOffset(440, 440)}
				BackgroundColor3={SKIN}
				BackgroundTransparency={0.1}
				BorderSizePixel={0}
			>
				<uicorner CornerRadius={new UDim(0, 24)} />
			</frame>
			{track}
			{thread(points, state.progress, SEWN, 3, 3)}
			{state.stitches.map((s, i) => (
				<Dot
					key={`Stitch_${i}`}
					at={s.position}
					size={12}
					color={s.hit ? HIT : s.passed ? MISSED : STITCH}
					z={4}
				/>
			))}
			<Dot key="Needle" at={points[state.progress]} size={20} color={new Color3(1, 1, 1)} z={5} ring />
		</frame>
	);
}
