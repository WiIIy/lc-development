import React, { Element, useEffect, useState } from "@rbxts/react";
import { Workspace } from "@rbxts/services";
import { getStatusEffectIcon, getStatusEffectIconColor } from "shared/data/items/icons";

const CORNER = new UDim(1, 0); // new UDim(1, 0) for a full circle

export function formatDebuffName(status: StatusEffect): string {
	if (status.bodyPart) {
		const base = `${status.id} (${status.bodyPart})`;
		return status.treated === true ? `${base} (treated)` : base;
	}
	return status.id;
}

interface Props {
	effect: StatusEffect;
	size: UDim2;
	showBackground: boolean;
	textSize?: number;
}

export function StatusEffectIcon({ effect, size, showBackground, textSize = 9 }: Props): Element {
	const timed = effect.durationLeft !== undefined && effect.startTime !== undefined;
	const [hover, setHover] = useState(false);
	const [now, setNow] = useState(Workspace.GetServerTimeNow());

	useEffect(() => {
		if (timed) {
			let alive = true;
			task.spawn(() => {
				while (alive) {
					task.wait(0.5);
					setNow(Workspace.GetServerTimeNow());
				}
			});
			return () => { alive = false; };
		}
		return undefined;
	}, [timed]);

	const left = timed ? math.max(0, math.ceil(effect.startTime! + effect.durationLeft! - now)) : undefined;

	return (
		<frame
			Size={size}
			BackgroundTransparency={1}
			Event={{ MouseEnter: () => setHover(true), MouseLeave: () => setHover(false) }}
		>
			<uiaspectratioconstraint AspectRatio={1} />
			{/* inner frame clips, so the tooltip above isn't cut off */}
			<frame
				Size={UDim2.fromScale(1, 1)}
				BackgroundColor3={new Color3(0, 0, 0)}
				BackgroundTransparency={showBackground ? 0 : 1}
				BorderSizePixel={0}
			>
				{timed && <uicorner CornerRadius={CORNER} />}
				{timed && !showBackground && <uistroke Thickness={1} Transparency={0.4} Color={new Color3(1, 1, 1)} />}
				{showBackground && (
					<imagelabel Size={UDim2.fromScale(1, 1)} Image="rbxassetid://88850639803220" BackgroundTransparency={1}>
						{timed && <uicorner CornerRadius={CORNER} />}
					</imagelabel>
				)}
				<imagelabel
					Size={UDim2.fromScale(1, 1)}
					Image={getStatusEffectIcon(effect.id)}
					ImageColor3={getStatusEffectIconColor(effect.id)}
					BackgroundTransparency={1}
				>
					{timed && <uicorner CornerRadius={CORNER} />}
				</imagelabel>
				{left !== undefined && (
					<textlabel
						Size={UDim2.fromScale(1, 1)}
						BackgroundTransparency={1}
						Text={tostring(left)}
						TextSize={textSize}
						TextColor3={new Color3(1, 1, 1)}
						TextStrokeTransparency={0.3}
						ZIndex={5}
					/>
				)}
			</frame>
			{hover && (
				<textlabel
					Text={formatDebuffName(effect)}
					AutomaticSize="XY"
					Position={UDim2.fromScale(0.5, 0.2)}
					AnchorPoint={new Vector2(0, 1)}
					BackgroundColor3={new Color3(0, 0, 0)}
					BackgroundTransparency={0.3}
					TextColor3={new Color3(1, 1, 1)}
					TextSize={11}
					ZIndex={10}
				>
					<uipadding PaddingTop={new UDim(0, 4)} PaddingBottom={new UDim(0, 4)} PaddingLeft={new UDim(0, 6)} PaddingRight={new UDim(0, 6)} />
					<uistroke Thickness={1} Transparency={0.5} />
					<uicorner CornerRadius={new UDim(0, 4)} />
				</textlabel>
			)}
		</frame>
	);
}
