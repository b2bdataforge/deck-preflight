@tool
extends RefCounted
## Pure-GDScript 5-bucket Steam Deck & SteamOS offline audit engine.

const IGNORED_DIRS := [".git", ".godot", "node_modules", "dist", "release-artifacts", "steam_depot"]
const BLOAT_EXTS := ["blend", "psd", "kra", "xcf"]
const INTERACTIVE_CONTROLS := [
	"Button", "TextureButton", "LinkButton", "MenuButton", "OptionButton",
	"CheckBox", "CheckButton", "LineEdit", "TextEdit", "CodeEdit",
	"Slider", "HSlider", "VSlider", "SpinBox", "TabBar", "ItemList", "Tree"
]


static func scan_project(root_res: String = "res://") -> Dictionary:
	var root_abs := ProjectSettings.globalize_path(root_res).rstrip("/")
	var walk := _walk_dir(root_abs, "")
	var findings: Array[Dictionary] = []

	var project_godot := _read_text(root_abs.path_join("project.godot"))
	var export_presets := _read_text(root_abs.path_join("export_presets.cfg"))
	var exclude_patterns := _extract_exclude_patterns(export_presets)

	if project_godot.is_empty():
		_add(findings, "CRITICAL", "SteamOS Crash / Read-Only PCK", "project.godot", 1,
			"Missing project.godot in project root.",
			"Open a valid Godot 4 project before running Deck Preflight.")
	else:
		_scan_project_godot(project_godot, findings)

	_scan_export_presets(export_presets, findings)

	var files_scanned := (1 if not project_godot.is_empty() else 0) + (1 if not export_presets.is_empty() else 0)
	var files_list: Array = walk["files"]
	var lower_map: Dictionary = walk["lower_map"]
	var gdignored: Dictionary = walk["gdignored"]

	for rel_file in files_list:
		var rel: String = str(rel_file)
		var ext := rel.get_extension().to_lower()

		if BLOAT_EXTS.has(ext):
			if not _is_under_gdignore(rel, gdignored) and not _is_excluded(rel, exclude_patterns):
				_add(findings, "MEDIUM", "PCK Bloat & Release Hygiene", rel, 1,
					"Raw source asset \"%s\" (.%s) is not excluded and may bloat the release .pck." % [rel, ext],
					"Add *.%s to export_presets.cfg exclude_filter or add a .gdignore file." % ext)
			continue

		if ext != "gd" and ext != "tscn":
			continue
		if rel.begins_with("addons/deck_preflight/") or rel.begins_with("addons/deck_preflight_runtime/"):
			continue

		files_scanned += 1
		var content := _read_text(root_abs.path_join(rel))
		if ext == "gd":
			_scan_gdscript(rel, content, lower_map, findings)
		elif ext == "tscn":
			_scan_tscn(rel, content, lower_map, findings)

	var dirs_list: Array = walk["dirs"]
	for rel_dir in dirs_list:
		var d: String = str(rel_dir)
		var base := d.get_file().to_lower()
		if base == "test" or base == "tests":
			if not _is_under_gdignore(d, gdignored) and not _is_excluded(d + "/dummy.gd", exclude_patterns):
				_add(findings, "MEDIUM", "PCK Bloat & Release Hygiene", d + "/", 1,
					"Test directory \"%s/\" is not excluded via .gdignore or exclude_filter." % d,
					"Add .gdignore inside \"%s/\" or add \"%s/*\" to exclude_filter." % [d, d])

	var critical := 0
	var high := 0
	var medium := 0
	for f in findings:
		match str(f["severity"]):
			"CRITICAL": critical += 1
			"HIGH": high += 1
			_: medium += 1

	var score := clampi(100 - (critical * 20 + high * 10 + medium * 5), 0, 100)
	return {
		"files_scanned": files_scanned,
		"findings": findings,
		"critical": critical,
		"high": high,
		"medium": medium,
		"score": score,
	}


static func _add(
	findings: Array[Dictionary],
	severity: String,
	bucket: String,
	file: String,
	line: int,
	message: String,
	fix: String
) -> void:
	findings.append({
		"severity": severity,
		"bucket": bucket,
		"file": file,
		"line": line,
		"message": message,
		"fix": fix,
	})


static func _read_text(abs_path: String) -> String:
	if not FileAccess.file_exists(abs_path):
		return ""
	var f := FileAccess.open(abs_path, FileAccess.READ)
	if f == null:
		return ""
	var text := f.get_as_text()
	f.close()
	return text


static func _walk_dir(abs_root: String, rel_dir: String) -> Dictionary:
	var result := {"files": [], "dirs": [], "lower_map": {}, "gdignored": {}}
	var stack: Array[String] = [rel_dir]
	while not stack.is_empty():
		var cur_rel: String = stack.pop_back()
		var cur_abs := abs_root if cur_rel.is_empty() else abs_root.path_join(cur_rel)
		var da := DirAccess.open(cur_abs)
		if da == null:
			continue
		if not cur_rel.is_empty() and FileAccess.file_exists(cur_abs.path_join(".gdignore")):
			result["gdignored"][cur_rel] = true
		da.list_dir_begin()
		var entry := da.get_next()
		while not entry.is_empty():
			if entry != "." and entry != "..":
				var child_rel := entry if cur_rel.is_empty() else cur_rel + "/" + entry
				if da.current_is_dir():
					if not IGNORED_DIRS.has(entry):
						result["dirs"].append(child_rel)
						result["lower_map"][child_rel.to_lower()] = child_rel
						stack.append(child_rel)
				else:
					result["files"].append(child_rel)
					result["lower_map"][child_rel.to_lower()] = child_rel
			entry = da.get_next()
		da.list_dir_end()
	return result


static func _is_under_gdignore(rel_path: String, gdignored: Dictionary) -> bool:
	var parts := rel_path.split("/")
	var prefix := ""
	for i in range(parts.size()):
		prefix = parts[i] if i == 0 else prefix + "/" + parts[i]
		if gdignored.has(prefix):
			return true
	return false


static func _extract_exclude_patterns(presets_text: String) -> Array[String]:
	var patterns: Array[String] = []
	var re := RegEx.new()
	re.compile("(?m)^exclude_filter\\s*=\\s*\"([^\"]*)\"")
	for m in re.search_all(presets_text):
		for raw_p in m.get_string(1).split(","):
			var p := raw_p.strip_edges()
			if not p.is_empty():
				patterns.append(p)
	return patterns


static func _is_excluded(rel_path: String, patterns: Array[String]) -> bool:
	for p in patterns:
		if rel_path.matchn(p) or rel_path.get_file().matchn(p):
			return true
	return false


static func _scan_project_godot(content: String, findings: Array[Dictionary]) -> void:
	var lines := content.split("\n")
	var section := ""
	var stretch_mode := ""
	var stretch_aspect := "keep"
	var viewport_w := 1152
	var viewport_h := 648
	var win_mode := 0
	var resizable := true
	var etc2_enabled := false

	var in_input := false
	var current_action := ""
	var current_action_line := 1
	var current_action_buf := ""

	for i in range(lines.size()):
		var raw := lines[i].strip_edges()
		var line_no := i + 1
		if raw.begins_with("[") and raw.ends_with("]"):
			if in_input and not current_action.is_empty():
				_check_input_action(current_action, current_action_line, current_action_buf, findings)
				current_action = ""
				current_action_buf = ""
			section = raw.substr(1, raw.length() - 2).strip_edges()
			in_input = (section == "input")
			continue

		if in_input:
			var eq := raw.find("=")
			if eq > 0 and raw.substr(eq + 1).strip_edges().begins_with("{"):
				if not current_action.is_empty():
					_check_input_action(current_action, current_action_line, current_action_buf, findings)
				current_action = raw.substr(0, eq).strip_edges()
				current_action_line = line_no
				current_action_buf = raw
			elif not current_action.is_empty():
				current_action_buf += "\n" + raw
			continue

		if section == "display":
			if raw.begins_with("window/stretch/mode="):
				stretch_mode = raw.get_slice("=", 1).strip_edges().trim_prefix("\"").trim_suffix("\"")
			elif raw.begins_with("window/stretch/aspect="):
				stretch_aspect = raw.get_slice("=", 1).strip_edges().trim_prefix("\"").trim_suffix("\"")
			elif raw.begins_with("window/size/viewport_width="):
				viewport_w = int(raw.get_slice("=", 1).strip_edges())
			elif raw.begins_with("window/size/viewport_height="):
				viewport_h = int(raw.get_slice("=", 1).strip_edges())
			elif raw.begins_with("window/size/mode="):
				win_mode = int(raw.get_slice("=", 1).strip_edges())
			elif raw.begins_with("window/size/resizable="):
				resizable = raw.get_slice("=", 1).strip_edges() != "false"
		elif section == "rendering":
			if raw.begins_with("textures/vram_compression/import_etc2_astc="):
				etc2_enabled = raw.get_slice("=", 1).strip_edges() == "true"

	if in_input and not current_action.is_empty():
		_check_input_action(current_action, current_action_line, current_action_buf, findings)

	if stretch_mode != "canvas_items" and stretch_mode != "viewport":
		_add(findings, "HIGH", "Steam Deck 1280x800 16:10 & Legibility", "project.godot", 1,
			"Display stretch mode is \"%s\"; UI will not scale cleanly to Steam Deck 1280x800." % (stretch_mode if not stretch_mode.is_empty() else "disabled"),
			"Set display/window/stretch/mode=\"canvas_items\" or \"viewport\".")

	var ratio := float(viewport_w) / maxf(1.0, float(viewport_h))
	if stretch_aspect == "ignore":
		_add(findings, "HIGH", "Steam Deck 1280x800 16:10 & Legibility", "project.godot", 1,
			"Display stretch aspect is \"ignore\", distorting visuals on 16:10 (1280x800).",
			"Set display/window/stretch/aspect=\"expand\".")
	elif (stretch_aspect == "keep" or stretch_aspect == "keep_width" or stretch_aspect == "keep_height") and absf(ratio - 1.6) > 0.08:
		_add(findings, "HIGH", "Steam Deck 1280x800 16:10 & Legibility", "project.godot", 1,
			"Viewport %dx%d with stretch/aspect=\"%s\" letterboxes or clips on 1280x800 (16:10)." % [viewport_w, viewport_h, stretch_aspect],
			"Set display/window/stretch/aspect=\"expand\" with responsive Control anchors.")

	if not resizable and win_mode == 0:
		_add(findings, "HIGH", "Steam Deck 1280x800 16:10 & Legibility", "project.godot", 1,
			"Non-resizable windowed mode traps Gamescope scaling on SteamOS.",
			"Enable window/size/resizable=true or default to fullscreen on SteamOS.")

	if not etc2_enabled:
		_add(findings, "MEDIUM", "Steam Deck x86_64 & Steam Frame ARM64 Presets", "project.godot", 1,
			"ETC2/ASTC texture compression is disabled (needed for Steam Frame ARM64).",
			"Enable rendering/textures/vram_compression/import_etc2_astc=true.")


static func _check_input_action(action_name: String, line_no: int, buf: String, findings: Array[Dictionary]) -> void:
	if not buf.contains("InputEventJoypadButton") and not buf.contains("InputEventJoypadMotion"):
		_add(findings, "HIGH", "Controller-Only Navigation & InputMap", "project.godot", line_no,
			"InputMap action \"%s\" has no Joypad binding." % action_name,
			"Add InputEventJoypadButton or InputEventJoypadMotion to \"%s\"." % action_name)


static func _scan_export_presets(content: String, findings: Array[Dictionary]) -> void:
	if content.is_empty():
		_add(findings, "MEDIUM", "Steam Deck x86_64 & Steam Frame ARM64 Presets", "export_presets.cfg", 1,
			"Missing export_presets.cfg (no Linux x86_64 or ARM64 presets).",
			"Use the Pro Auto-Fix Kit to generate Steam Deck (x86_64) & Steam Frame (ARM64) presets.")
		return

	var has_x64 := false
	var has_arm64 := false
	var blocks := content.split("[preset.")
	for idx in range(1, blocks.size()):
		var b := blocks[idx]
		if b.findn("platform=\"Linux\"") != -1 or b.findn("platform=\"Linux/X11\"") != -1:
			if idx + 1 < blocks.size() and blocks[idx + 1].begins_with(b.get_slice("]", 0) + ".options]"):
				var opts := blocks[idx + 1]
				if opts.contains("binary_format/architecture=\"arm64\""):
					has_arm64 = true
				else:
					has_x64 = true
			else:
				has_x64 = true

	if not has_x64:
		_add(findings, "MEDIUM", "Steam Deck x86_64 & Steam Frame ARM64 Presets", "export_presets.cfg", 1,
			"No Linux x86_64 export preset found for Steam Deck.",
			"Add a Linux x86_64 export preset via Pro Auto-Fix Kit.")
	if not has_arm64:
		_add(findings, "MEDIUM", "Steam Deck x86_64 & Steam Frame ARM64 Presets", "export_presets.cfg", 1,
			"No Linux arm64 export preset found for Valve Steam Frame.",
			"Add a Linux arm64 export preset via Pro Auto-Fix Kit.")


static func _scan_gdscript(rel_file: String, content: String, lower_map: Dictionary, findings: Array[Dictionary]) -> void:
	var lines := content.split("\n")
	var re_write := RegEx.new()
	re_write.compile("FileAccess\\.open\\s*\\(\\s*[\"']res://[^\"']*[\"']\\s*,\\s*FileAccess\\.(WRITE|READ_WRITE|WRITE_READ)")
	var re_saver := RegEx.new()
	re_saver.compile("ResourceSaver\\.save\\s*\\([^)]*[\"']res://[^\"']*[\"']")
	var re_load := RegEx.new()
	re_load.compile("\\b(?:preload|load|ResourceLoader\\.load)\\s*\\(\\s*[\"']res://([^\"']+)[\"']")
	var re_assert := RegEx.new()
	re_assert.compile("\\bassert\\s*\\((.+)\\)")
	var re_call := RegEx.new()
	re_call.compile("[A-Za-z_][A-Za-z0-9_]*\\s*\\(")

	var has_mouse := false
	var mouse_line := 1
	var has_controller := false

	for i in range(lines.size()):
		var line := lines[i]
		var line_no := i + 1
		if line.strip_edges().begins_with("#"):
			continue

		if re_write.search(line) != null:
			_add(findings, "CRITICAL", "SteamOS Crash / Read-Only PCK", rel_file, line_no,
				"FileAccess.open() writes to read-only \"res://\" path (crashes on SteamOS).",
				"Write runtime data under \"user://\" instead.")
		if re_saver.search(line) != null:
			_add(findings, "CRITICAL", "SteamOS Crash / Read-Only PCK", rel_file, line_no,
				"ResourceSaver.save() targets read-only \"res://\" path.",
				"Save runtime resources under \"user://\" instead.")

		for m in re_load.search_all(line):
			var ref_path := m.get_string(1)
			var exact: String = str(lower_map.get(ref_path.to_lower(), ""))
			if not exact.is_empty() and exact != ref_path:
				_add(findings, "CRITICAL", "SteamOS Crash / Read-Only PCK", rel_file, line_no,
					"Case mismatch: loads \"res://%s\" but disk file is \"res://%s\"." % [ref_path, exact],
					"Update path to exact casing \"res://%s\"." % exact)

		if line.contains("InputEventMouseButton") or line.contains("is_mouse_button_pressed") or line.contains("MOUSE_BUTTON_LEFT"):
			if not has_mouse:
				has_mouse = true
				mouse_line = line_no
		if line.contains("is_action_") or line.contains("InputEventJoypad") or line.contains("ui_accept"):
			has_controller = true

		var am := re_assert.search(line)
		if am != null and re_call.search(am.get_string(1)) != null:
			_add(findings, "MEDIUM", "Steam Deck x86_64 & Steam Frame ARM64 Presets", rel_file, line_no,
				"assert() invokes a function call that is stripped in release SteamOS exports.",
				"Assign the call result to a variable before assert().")

	if has_mouse and not has_controller:
		_add(findings, "HIGH", "Controller-Only Navigation & InputMap", rel_file, mouse_line,
			"Mouse-only click handler without controller or InputMap action equivalent.",
			"Use InputMap actions with Joypad bindings instead of raw mouse events.")


static func _scan_tscn(rel_file: String, content: String, lower_map: Dictionary, findings: Array[Dictionary]) -> void:
	var lines := content.split("\n")
	var re_ext := RegEx.new()
	re_ext.compile("^\\[ext_resource\\b[^\\]]*path=\"res://([^\"]+)\"")
	var re_node := RegEx.new()
	re_node.compile("^\\[node\\s+name=\"([^\"]+)\"(?:\\s+type=\"([^\"]+)\")?")
	var re_font := RegEx.new()
	re_font.compile("(?:theme_override_font_sizes/font_size|font_size)\\s*=\\s*(\\d+)")

	var node_name := ""
	var node_type := ""

	for i in range(lines.size()):
		var line := lines[i]
		var line_no := i + 1

		var em := re_ext.search(line)
		if em != null:
			var ref_path := em.get_string(1)
			var exact: String = str(lower_map.get(ref_path.to_lower(), ""))
			if not exact.is_empty() and exact != ref_path:
				_add(findings, "CRITICAL", "SteamOS Crash / Read-Only PCK", rel_file, line_no,
					"ExtResource case mismatch: \"res://%s\" vs disk \"res://%s\"." % [ref_path, exact],
					"Fix ext_resource path to \"res://%s\"." % exact)
			continue

		var nm := re_node.search(line)
		if nm != null:
			node_name = nm.get_string(1)
			node_type = nm.get_string(2)
			continue
		if line.begins_with("["):
			node_name = ""
			node_type = ""
			continue

		var fm := re_font.search(line)
		if fm != null:
			var px := int(fm.get_string(1))
			if px > 0 and px < 14:
				_add(findings, "HIGH", "Steam Deck 1280x800 16:10 & Legibility", rel_file, line_no,
					"Font size %dpx on \"%s\" is below 14px handheld legibility floor." % [px, node_name],
					"Increase font_size to at least 14px (16-18px recommended).")

		if INTERACTIVE_CONTROLS.has(node_type) and line.strip_edges().begins_with("focus_mode = 0"):
			_add(findings, "HIGH", "Controller-Only Navigation & InputMap", rel_file, line_no,
				"Interactive %s \"%s\" has focus_mode = 0 (unreachable via gamepad)." % [node_type, node_name],
				"Set focus_mode = 2 (FOCUS_ALL).")
