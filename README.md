local package alterations

node_modules\rbxts-transformer-flamework\out\transformer.js
```.filter(typescript_1.default.isDiagnosticWithLocation)```

to
```.filter(function (diag) { return diag.file !== undefined && diag.start !== undefined; })```

node_modules\@rbxts\react-charm\src\init.luau

```return Charm.listen(getter, setBinding :: (T, T?) -> ())```
to
```return Charm.subscribe(getter, setValue :: (T, T?) -> ())```

```return Charm.subscribe(getter, setBinding :: (T, T?) -> ())```

node_modules\@rbxts\jabby\jecs.luau
``` local jecs = TS.import(script, TS.getModule(script, "@rbxts", "jecs").jecs) ```
to
``` local jecs = TS.import(script, TS.getModule(script, "@rbxts", "jecs").src.jecs) ```

-------------
node_modules\@rbxts\yetanothernet\Bridge.luau

- @rbxts/yetanothernet/Bridge.luau
function Bridge:_getRemotes()
	-- Fix for typescript
	if not script.Parent:FindFirstChild("Remotes") then
		local folder = Instance.new("Folder")
		folder.Name = "Remotes"
		folder.Parent = script.Parent
	end
----------
//yetanothernet keeps breaking UI labs because its requiring a Remotes folder that doesnt exist
 
local ReplicatedStorage = game:GetService("ReplicatedStorage")
...
	local remotes = ReplicatedStorage.Remotes
(had wrong remotes path)

notes
- if react elements are straight up crashing the entire renderer, check for empty elements like <> </> in the code. that's usually the cause

=======


node_modules\@willy\jecs-utils\init.luau

local jecs = require(script.Parent.jecs)

to 

local a = script.Parent.Parent["@rbxts"].jecs.src.jecs
print(a)
local jecs = require(a)

rest of the children too
local a = script.Parent.Parent.Parent["@rbxts"].jecs.src.jecs