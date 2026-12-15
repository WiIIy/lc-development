import React, { useEffect, useState } from "@rbxts/react";
import { RunService } from "@rbxts/services";
import { CharacterExpression, getCharacterExpression } from "./expressions";

interface AnimatedFaceProps {
	characterName: string;
	initialExpression?: string;
	/** Gives the controller a function to change the expression */
	register: (setter: (expressionName: string) => void) => void;
}

const SPRITE_SHEET_COLS = 4;
const SHEET_SIZE = 1024;
const FRAMES_PER_SHEET = 16;

const BLANK_EXPRESSION: CharacterExpression = {
	imageSheets: ["0"],
	totalFrames: 1,
	frameSpeed: 1,
	looping: true,
};

export const AnimatedFaceSprite = (props: AnimatedFaceProps) => {
	const [expressionName, setExpressionName] = useState(props.initialExpression ?? "neutral");
	const [currentFrame, setCurrentFrame] = useState(0);

	// Hand the setter to the controller once
	useEffect(() => {
		props.register(setExpressionName);
	}, []);

	const expression =
		getCharacterExpression(props.characterName, expressionName) ??
		getCharacterExpression(props.characterName, "neutral") ??
		BLANK_EXPRESSION;

	const { imageSheets, totalFrames, frameSpeed, looping } = expression;

	// Restart animation whenever the expression changes
	useEffect(() => {
		setCurrentFrame(0);
	}, [expressionName]);

	// Animation loop
	useEffect(() => {
		let lastTime = tick();
		let finished = false;

		const conn = RunService.RenderStepped.Connect(() => {
			if (finished) return;

			const now = tick();
			if (now - lastTime < frameSpeed) return;
			lastTime = now;

			setCurrentFrame((prev) => {
				const Next = prev + 1;
				if (Next >= totalFrames) {
					if (looping) return 0;
					finished = true;
					return totalFrames - 1;
				}
				return Next;
			});
		});

		return () => conn.Disconnect();
	}, [expressionName, totalFrames, frameSpeed, looping]);

	const sheetIndex = math.floor(currentFrame / FRAMES_PER_SHEET);
	const frameInSheet = currentFrame % FRAMES_PER_SHEET;
	const row = math.floor(frameInSheet / SPRITE_SHEET_COLS);
	const col = frameInSheet % SPRITE_SHEET_COLS;
	const cell = SHEET_SIZE / SPRITE_SHEET_COLS;

	const sheetId = imageSheets[sheetIndex];
	const imageUrl = sheetId !== undefined ? `rbxassetid://${sheetId}` : "rbxassetid://0";

	return (
		<imagelabel
			Image={imageUrl}
			Size={UDim2.fromScale(1, 0.9)}
			Position={new UDim2(0.5, 0, 0.45, 0)}
			AnchorPoint={new Vector2(0.5, 0.5)}
			ImageRectSize={new Vector2(cell, cell)}
			ImageRectOffset={new Vector2(cell * col, cell * row)}
			BackgroundTransparency={1}
		/>
	);
};