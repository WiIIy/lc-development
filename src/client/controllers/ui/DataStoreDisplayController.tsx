// src/client/controllers/ui/DataStoreDisplayController.ts
import { Controller, OnStart } from "@flamework/core";
import Make from "@rbxts/make";
import { HttpService, Workspace } from "@rbxts/services";
import { RemoteEvents } from "client/network";
import { PLACEHOLDER_BLTH_ICON } from "shared/data/items/icons";

const FACE = Enum.NormalId.Front; // change if the text shows up on the wrong side of the part
const CANVAS = new Vector2(1000, 700);

const COLORS = {
	bg: Color3.fromRGB(18, 18, 22),
	panel: Color3.fromRGB(32, 32, 40),
	text: Color3.fromRGB(235, 235, 240),
	dim: Color3.fromRGB(150, 150, 160),
	accent: Color3.fromRGB(230, 90, 90),
};

function line(content: string, height: number, color = COLORS.text, bold = false, order = 0): TextLabel {
	return Make("TextLabel", {
		Text: content,
		Size: new UDim2(1, 0, 0, height),
		BackgroundTransparency: 1,
		TextColor3: color,
		Font: bold ? Enum.Font.ArialBold : Enum.Font.Arial,
		TextSize: height - 8,
		TextXAlignment: Enum.TextXAlignment.Left,
		LayoutOrder: order,
	});
}

function formatTime(seconds: number): string {
	const total = math.floor(seconds);
	const h = math.floor(total / 3600);
	const m = math.floor((total % 3600) / 60);
	return `${h}h ${m}m ${total % 60}s`;
}

function itemCell(item: ItemData): Frame {
	const empty = item.name === "";
	const label = empty ? "empty" : (item.amount ?? 1) > 1 ? `${item.name} x${item.amount}` : item.name;
	return Make("Frame", {
		Size: new UDim2(0, 110, 0, 110),
		BackgroundColor3: COLORS.panel,
		BorderSizePixel: 0,
		Children: [
			Make("UICorner", { CornerRadius: new UDim(0, 8) }),
			Make("ImageLabel", {
				Position: new UDim2(0, 6, 0, 6),
				Size: new UDim2(1, -12, 1, -36),
				BackgroundTransparency: 1,
				Image: item.icon === PLACEHOLDER_BLTH_ICON ? "" : item.icon,
				ScaleType: Enum.ScaleType.Fit,
			}),
			Make("TextLabel", {
				Position: new UDim2(0, 4, 1, -28),
				Size: new UDim2(1, -8, 0, 24),
				BackgroundTransparency: 1,
				Text: label,
				TextColor3: empty ? COLORS.dim : COLORS.text,
				Font: Enum.Font.Gotham,
				TextSize: 16,
				TextTruncate: Enum.TextTruncate.AtEnd,
			}),
		],
	});
}

function itemSection(title: string, items: ItemData[], order: number): Frame {
	const scroller = Make("ScrollingFrame", {
		Size: new UDim2(1, 0, 0, 130),
		BackgroundColor3: COLORS.bg,
		BorderSizePixel: 0,
		ScrollingDirection: Enum.ScrollingDirection.X,
		CanvasSize: new UDim2(0, 0, 0, 0),
		AutomaticCanvasSize: Enum.AutomaticSize.X,
		ScrollBarThickness: 6,
		Active: true,
		LayoutOrder: 2,
		Children: [
			Make("UIListLayout", {
				FillDirection: Enum.FillDirection.Horizontal,
				Padding: new UDim(0, 8),
				VerticalAlignment: Enum.VerticalAlignment.Center,
			}),
			Make("UIPadding", { PaddingLeft: new UDim(0, 8), PaddingRight: new UDim(0, 8) }),
		],
	});
	for (const item of items) itemCell(item).Parent = scroller;

	return Make("Frame", {
		Size: new UDim2(1, 0, 0, 0),
		AutomaticSize: Enum.AutomaticSize.Y,
		BackgroundTransparency: 1,
		LayoutOrder: order,
		Children: [
			Make("UIListLayout", { SortOrder: Enum.SortOrder.LayoutOrder, Padding: new UDim(0, 4) }),
			line(title, 30, COLORS.accent, true, 1),
			scroller,
		],
	});
}

function deathSection(deaths: DeathStats, order: number): Frame {
	const section = Make("Frame", {
		Size: new UDim2(1, 0, 0, 0),
		AutomaticSize: Enum.AutomaticSize.Y,
		BackgroundTransparency: 1,
		LayoutOrder: order,
		Children: [
			Make("UIListLayout", { SortOrder: Enum.SortOrder.LayoutOrder }),
			line(`Deaths: ${deaths.total}   |   Keybind deaths: ${deaths.keybind}`, 30, COLORS.accent, true, 1),
		],
	});

	const rows: [string, number][] = [];
	for (const [cause, count] of pairs(deaths.causes)) rows.push([cause as string, count as number]);
	rows.sort((a, b) => (a[1] !== b[1] ? a[1] > b[1] : a[0] < b[0]));

	if (rows.size() === 0) line("No deaths recorded", 26, COLORS.dim, false, 2).Parent = section;
	rows.forEach(([cause, count], i) => {
		line(`${cause}: ${count}`, 26, COLORS.text, false, 2 + i).Parent = section;
	});
	return section;
}

@Controller({})
export class DataStoreDisplayController implements OnStart {
	private latest: ProfileData | undefined;
	private content: ScrollingFrame | undefined;
	private lastSignature: string | undefined;

	onStart(): void {
		RemoteEvents.profileSync.connect((data) => {
			this.latest = data;
			this.refresh();
		});
		RemoteEvents.requestProfileSync.fire(); // in case the first server sync happened before we listened

		task.spawn(() => {
			const part = Workspace.WaitForChild("DataStoreDisplay", 10) as BasePart | undefined;
			if (part === undefined) {
				warn("[DataStoreDisplay] Workspace.DataStoreDisplay not found after 10s, display disabled");
				return;
			}
			this.content = this.mount(part);
			this.refresh();
		});
	}

	private mount(part: BasePart): ScrollingFrame {
		const content = Make("ScrollingFrame", {
			Size: new UDim2(1, 0, 1, 0),
			BackgroundColor3: COLORS.bg,
			BorderSizePixel: 0,
			ScrollingDirection: Enum.ScrollingDirection.Y,
			CanvasSize: new UDim2(0, 0, 0, 0),
			AutomaticCanvasSize: Enum.AutomaticSize.Y,
			ScrollBarThickness: 10,
			Active: true,
			Children: [
				Make("UIListLayout", { SortOrder: Enum.SortOrder.LayoutOrder, Padding: new UDim(0, 10) }),
				Make("UIPadding", {
					PaddingTop: new UDim(0, 12),
					PaddingBottom: new UDim(0, 12),
					PaddingLeft: new UDim(0, 16),
					PaddingRight: new UDim(0, 16),
				}),
			],
		});

		Make("SurfaceGui", {
			Name: "DataStoreDisplayGui",
			Adornee: part,
			Parent: part, // client-created, so it only ever shows your own data
			Face: FACE,
			SizingMode: Enum.SurfaceGuiSizingMode.FixedSize,
			CanvasSize: CANVAS,
			ZIndexBehavior: Enum.ZIndexBehavior.Sibling,
			Active: true,
			Children: [content],
		});
		return content;
	}

	/** everything except currentSlot, so slot switching alone never triggers a redraw */
	private signature(data: ProfileData): string | undefined {
		const [ok, encoded] = pcall(() => HttpService.JSONEncode({ ...data, currentSlot: undefined }));
		return ok ? (encoded as string) : undefined; // unencodable data -> always redraw
	}

	private refresh() {
		const content = this.content;
		const data = this.latest;
		if (content === undefined || data === undefined) return;

		const signature = this.signature(data);
		if (signature !== undefined && signature === this.lastSignature) return;
		this.lastSignature = signature;

		for (const child of content.GetChildren()) {
			if (!child.IsA("UIListLayout") && !child.IsA("UIPadding")) child.Destroy();
		}

		const hotbar = data.Items.filter((item) => item.slotType === "Hotbar");
		const backpack = data.Items.filter((item) => item.slotType === "Backpack");

		const stats = Make("Frame", {
			Size: new UDim2(1, 0, 0, 0),
			AutomaticSize: Enum.AutomaticSize.Y,
			BackgroundTransparency: 1,
			LayoutOrder: 2,
			Children: [
				Make("UIListLayout", { SortOrder: Enum.SortOrder.LayoutOrder }),
				line(`Scrips: ${data.Scrips}`, 30, COLORS.text, false, 1),
				line(`Playtime: ${formatTime(data.TotalPlaytime)}`, 30, COLORS.text, false, 2),
				line(
					`Dossiers: ${data.dossiers.size()}   |   Recycled IDs: ${data.recycledDossierIDs.size()}`,
					30,
					COLORS.text,
					false,
					3,
				),
			],
		});

		line("PERSONAL DATA", 48, COLORS.text, true, 1).Parent = content;
		stats.Parent = content;
		deathSection(data.Deaths, 3).Parent = content;
		itemSection("HOTBAR", hotbar, 4).Parent = content;
		itemSection("BACKPACK", backpack, 5).Parent = content;
	}
}
