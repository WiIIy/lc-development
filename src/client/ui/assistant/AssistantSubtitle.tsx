import React, { Element, useEffect, useRef } from "@rbxts/react";
import { TweenService } from "@rbxts/services";
import { useAtom } from "@rbxts/react-charm";
import { ASSISTANT_STYLE, HOLD_BASE, HOLD_PER_CHAR, MIN_TYPE_TIME, TYPE_CPS } from "shared/data/assistants/assistantConfig";
import { assistantLineAtom } from "client/clientutils/assistants/assistantSay";

export function AssistantSubtitle(): Element {
	const line = useAtom(assistantLineAtom);
	const ref = useRef<TextLabel>();

	useEffect(() => {
		const label = ref.current;
		if (line === undefined || label === undefined) return;

		const [n] = utf8.len(line.text);
		const len = n === false ? line.text.size() : n;
		const typeTime = math.max(MIN_TYPE_TIME, len / TYPE_CPS);

		label.MaxVisibleGraphemes = 0;
		const tween = TweenService.Create(label, new TweenInfo(typeTime, Enum.EasingStyle.Linear), {
			MaxVisibleGraphemes: len,
		});
		tween.Play();

		const done = task.delay(typeTime + HOLD_BASE + len * HOLD_PER_CHAR, () => {
			if (assistantLineAtom()?.id === line.id) assistantLineAtom(undefined);
		});
		return () => {
			tween.Cancel();
			task.cancel(done);
		};
	}, [line?.id]);

	const style = line !== undefined ? ASSISTANT_STYLE[line.chip] : undefined;
	return (
		<textlabel
			ref={ref}
			Visible={true}
			// Visible={line !== undefined}
			Text={line?.text ?? ""}
			AnchorPoint={new Vector2(0.5, 0)}
			Position={UDim2.fromScale(0.5, 0.03)}
			Size={UDim2.fromScale(0.4, 0)}
			BackgroundTransparency={1}
			AutomaticSize={"Y"}
			TextSize={9}
			TextWrapped={true}
			TextColor3={style?.color ?? new Color3(1, 1, 1)}
			TextStrokeColor3={style?.stroke ?? new Color3(0, 0, 0)}
			TextStrokeTransparency={0.5}
		/>
	);
}
