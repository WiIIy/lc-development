// src/client/ui/camera/CameraFeed.tsx
import React, { Element, useEffect, useRef, useState } from "@rbxts/react";
import { cameraViewAtom } from "client/clientAtoms";
import { selectCamera } from "client/clientutils/camera/cameraActions";
import { useAtomValue } from "../hooks/useAtomValue";
import { RemoteEvents } from "client/network";
import { PAN_INTERVAL } from "shared/data/camera/cameraData";

const WHITE = new Color3(1, 1, 1);
const BLACK = new Color3(0, 0, 0);

function PanButton(props: { text: string; direction: 1 | -1; offset: number }): Element {
	const press = useRef(0); // changes on every press/release, which stops the old loop

	const stop = () => {
		press.current++;
	};
	const start = () => {
		const mine = ++press.current;
		task.spawn(() => {
			while (press.current === mine) {
				RemoteEvents.requestPanCamera.fire(props.direction);
				task.wait(PAN_INTERVAL);
			}
		});
	};
	useEffect(() => stop, []); // stop if the feed closes mid-hold

	return (
		<textbutton
			AnchorPoint={new Vector2(0.5, 1)}
			Position={new UDim2(0.5, props.offset, 1, -20)}
			Size={UDim2.fromOffset(56, 40)}
			BackgroundColor3={BLACK}
			BackgroundTransparency={0.4}
			BorderSizePixel={0}
			Font={Enum.Font.GothamBold}
			TextSize={22}
			TextColor3={WHITE}
			Text={props.text}
			Event={{ MouseButton1Down: start, MouseButton1Up: stop, MouseLeave: stop }}
		/>
	);
}

function Clock(): Element {
	const [now, setNow] = useState(os.date("%Y-%m-%d  %H:%M:%S"));
	useEffect(() => {
		let alive = true;
		task.spawn(() => {
			while (alive) {
				setNow(os.date("%Y-%m-%d  %H:%M:%S")); // client's local time
				task.wait(0.25);
			}
		});
		return () => {
			alive = false;
		};
	}, []);

	return (
		<textlabel
			AnchorPoint={new Vector2(1, 0)}
			Position={new UDim2(1, -20, 0, 20)}
			Size={UDim2.fromOffset(280, 24)}
			BackgroundTransparency={1}
			Font={Enum.Font.Code}
			TextSize={20}
			TextColor3={WHITE}
			TextStrokeTransparency={0.3}
			TextXAlignment={Enum.TextXAlignment.Right}
			Text={now}
		/>
	);
}

export function CameraFeed(): Element | undefined {
	const view = useAtomValue(cameraViewAtom);
	if (view === undefined) return undefined;

	return (
		<frame Size={UDim2.fromScale(1, 1)} BackgroundTransparency={1}>
			<Clock />
			<PanButton text="◀" direction={-1} offset={-34} />
			<PanButton text="▶" direction={1} offset={34} />

			<scrollingframe
				AnchorPoint={new Vector2(1, 1)}
				Position={new UDim2(1, -20, 1, -20)}
				Size={UDim2.fromOffset(220, 240)}
				BackgroundColor3={BLACK}
				BackgroundTransparency={0.4}
				BorderSizePixel={0}
				CanvasSize={new UDim2()}
				AutomaticCanvasSize={Enum.AutomaticSize.Y}
				ScrollingDirection={Enum.ScrollingDirection.Y}
				ScrollBarThickness={4}
			>
				<uilistlayout SortOrder={Enum.SortOrder.LayoutOrder} />
				{view.cameras.map((entry, i) => {
					const selected = entry.part === view.current;
					return (
						<textbutton
							key={`Camera_${i}`}
							LayoutOrder={i}
							Size={new UDim2(1, 0, 0, 28)}
							BackgroundTransparency={1}
							Font={selected ? Enum.Font.GothamBold : Enum.Font.Gotham}
							TextSize={15}
							TextColor3={WHITE}
							TextXAlignment={Enum.TextXAlignment.Left}
							TextTruncate={Enum.TextTruncate.AtEnd}
							Text={`  ${entry.label}`}
							Event={{ Activated: () => selectCamera(entry.part) }}
						/>
					);
				})}
			</scrollingframe>

			<textlabel
				AnchorPoint={new Vector2(0, 1)}
				Position={new UDim2(0, 20, 1, -20)}
				Size={UDim2.fromOffset(200, 70)}
				BackgroundColor3={BLACK}
				BackgroundTransparency={0.4}
				BorderSizePixel={0}
				Font={Enum.Font.Gotham}
				TextSize={14}
				TextColor3={WHITE}
				TextXAlignment={Enum.TextXAlignment.Left}
				RichText
				Text={"  <b>Q</b>  previous camera\n  <b>E</b>  next camera\n  <b>X</b>  exit"}
			/>
		</frame>
	);
}
