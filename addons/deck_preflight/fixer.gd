@tool
extends RefCounted
## Pro Auto-Fix Kit generator for Godot 4 EditorPlugin.

const BLOAT_EXCLUDE := "*.blend, *.psd, *.kra, *.xcf, tests/*, test/*"


static func apply_kit(root_res: String = "res://") -> Dictionary:
	var root_abs := ProjectSettings.globalize_path(root_res).rstrip("/")
	var files_written: Array[String] = []
	var backup_created := ""

	# 1. Backup & non-destructively merge export_presets.cfg
	var presets_path := root_abs.path_join("export_presets.cfg")
	var existing := ""
	if FileAccess.file_exists(presets_path):
		var rf := FileAccess.open(presets_path, FileAccess.READ)
		if rf != null:
			existing = rf.get_as_text()
			rf.close()
		_write_file(root_abs.path_join("export_presets.cfg.bak"), existing)
		backup_created = "export_presets.cfg.bak"

	var merged := _merge_presets(existing)
	_write_file(presets_path, merged)
	files_written.append("export_presets.cfg")

	# 2. Emit addons/deck_preflight_runtime/DeckCompat.gd
	DirAccess.make_dir_recursive_absolute(root_abs.path_join("addons/deck_preflight_runtime"))
	_write_file(root_abs.path_join("addons/deck_preflight_runtime/DeckCompat.gd"), _deck_compat_gd())
	files_written.append("addons/deck_preflight_runtime/DeckCompat.gd")

	# 3. Emit steam_depot/ VDFs and GitHub Actions CI workflow
	DirAccess.make_dir_recursive_absolute(root_abs.path_join("steam_depot"))
	_write_file(root_abs.path_join("steam_depot/app_build.vdf"), _app_build_vdf())
	_write_file(root_abs.path_join("steam_depot/depot_linux_x64.vdf"), _depot_x64_vdf())
	_write_file(root_abs.path_join("steam_depot/depot_linux_arm64.vdf"), _depot_arm64_vdf())
	files_written.append("steam_depot/app_build.vdf")
	files_written.append("steam_depot/depot_linux_x64.vdf")
	files_written.append("steam_depot/depot_linux_arm64.vdf")

	DirAccess.make_dir_recursive_absolute(root_abs.path_join(".github/workflows"))
	_write_file(root_abs.path_join(".github/workflows/godot4-steam-build.yml"), _github_workflow_yml())
	files_written.append(".github/workflows/godot4-steam-build.yml")

	return {
		"backup": backup_created,
		"files_written": files_written,
	}


static func _write_file(abs_path: String, content: String) -> void:
	var f := FileAccess.open(abs_path, FileAccess.WRITE)
	if f != null:
		f.store_string(content)
		f.close()


static func _merge_presets(existing: String) -> String:
	var trimmed := existing.strip_edges()
	var max_idx := -1
	var re_idx := RegEx.new()
	re_idx.compile("(?m)^\\[preset\\.(\\d+)\\]")
	for m in re_idx.search_all(trimmed):
		max_idx = maxi(max_idx, int(m.get_string(1)))

	var has_x64 := trimmed.contains("Linux - Steam Deck (x86_64)") or trimmed.contains("binary_format/architecture=\"x86_64\"")
	var has_arm64 := trimmed.contains("Linux - Steam Frame (ARM64)") or trimmed.contains("binary_format/architecture=\"arm64\"")

	var next_idx := max_idx + 1
	var out := (trimmed + "\n\n") if not trimmed.is_empty() else ""
	if not has_x64:
		out += _preset_block(next_idx, "Linux - Steam Deck (x86_64)", "x86_64", "build/linux_x64/game.x86_64")
		next_idx += 1
	if not has_arm64:
		out += _preset_block(next_idx, "Linux - Steam Frame (ARM64)", "arm64", "build/linux_arm64/game.arm64")
	return out


static func _preset_block(idx: int, preset_name: String, arch: String, export_path: String) -> String:
	return (
		"[preset.%d]\n\n" % idx
		+ "name=\"%s\"\n" % preset_name
		+ "platform=\"Linux\"\n"
		+ "runnable=true\n"
		+ "advanced_options=false\n"
		+ "dedicated_server=false\n"
		+ "custom_features=\"\"\n"
		+ "export_filter=\"all_resources\"\n"
		+ "include_filter=\"\"\n"
		+ "exclude_filter=\"%s\"\n" % BLOAT_EXCLUDE
		+ "export_path=\"%s\"\n" % export_path
		+ "encrypt_pck=false\n"
		+ "encrypt_directory=false\n\n"
		+ "[preset.%d.options]\n\n" % idx
		+ "binary_format/embed_pck=false\n"
		+ "texture_format/s3tc_bptc=true\n"
		+ "texture_format/etc2_astc=true\n"
		+ "binary_format/architecture=\"%s\"\n\n" % arch
	)


static func _deck_compat_gd() -> String:
	return """extends Node
## DeckCompat — Steam Deck & SteamOS Runtime Compatibility Autoload

const DECK_WIDTH := 1280
const DECK_HEIGHT := 800
const DECK_ASPECT := 1.6

var is_steam_deck: bool = false
var is_steamos: bool = false
var using_gamepad: bool = false


func _ready() -> void:
	is_steam_deck = OS.get_environment("SteamDeck") == "1" or OS.get_environment("STEAM_DECK") == "1"
	is_steamos = is_steam_deck or OS.get_environment("SteamOS") == "1"
	using_gamepad = is_steam_deck or Input.get_connected_joypads().size() > 0
	var vp := get_viewport()
	if vp != null and vp.has_signal("gui_focus_changed"):
		vp.gui_focus_changed.connect(_on_gui_focus_changed)


func _input(event: InputEvent) -> void:
	if event is InputEventJoypadButton or (event is InputEventJoypadMotion and absf(event.axis_value) > 0.35):
		using_gamepad = true
		_recover_controller_focus()
	elif event is InputEventMouseMotion or event is InputEventMouseButton:
		using_gamepad = false


func _recover_controller_focus() -> void:
	var vp := get_viewport()
	if vp == null or vp.gui_get_focus_owner() != null:
		return
	var root := get_tree().current_scene
	if root == null:
		return
	var target := _find_focusable(root)
	if target != null:
		target.grab_focus()


func _find_focusable(node: Node) -> Control:
	if node is Control:
		var ctrl := node as Control
		if ctrl.is_visible_in_tree() and ctrl.focus_mode == Control.FOCUS_ALL:
			if not (ctrl is BaseButton and (ctrl as BaseButton).disabled):
				return ctrl
	for child in node.get_children():
		var found := _find_focusable(child)
		if found != null:
			return found
	return null


func _on_gui_focus_changed(control: Control) -> void:
	if not (is_steam_deck or using_gamepad):
		return
	if control is LineEdit or control is TextEdit:
		if Engine.has_singleton("Steam"):
			var steam: Object = Engine.get_singleton("Steam")
			if steam != null and steam.has_method("showFloatingGamepadTextInput"):
				var r := control.get_global_rect()
				var mode := 1 if control is TextEdit else 0
				steam.call("showFloatingGamepadTextInput", mode, int(r.position.x), int(r.position.y), int(r.size.x), int(r.size.y))


func get_deck_safe_rect(margin_ratio: float = 0.03) -> Rect2:
	var rect := get_viewport().get_visible_rect()
	var px := rect.size.x * clampf(margin_ratio, 0.0, 0.15)
	var py := rect.size.y * clampf(margin_ratio, 0.0, 0.15)
	return Rect2(rect.position + Vector2(px, py), rect.size - Vector2(px * 2.0, py * 2.0))
"""


static func _app_build_vdf() -> String:
	return """"AppBuild"
{
	"AppID" "480" // Replace with your Steam AppID
	"Desc" "Godot 4 Steam Deck (x86_64) & Steam Frame (ARM64) build"
	"ContentRoot" "../build/"
	"BuildOutput" "./output/"
	"SetLive" "beta"
	"Depots"
	{
		"481" "depot_linux_x64.vdf"
		"482" "depot_linux_arm64.vdf"
	}
}
"""


static func _depot_x64_vdf() -> String:
	return """"DepotBuild"
{
	"DepotID" "481"
	"FileMapping"
	{
		"LocalPath" "linux_x64/*"
		"DepotPath" "."
		"recursive" "1"
	}
	"FileExclusion" "*.pdb"
	"FileExclusion" "*.blend"
	"FileExclusion" "*.psd"
}
"""


static func _depot_arm64_vdf() -> String:
	return """"DepotBuild"
{
	"DepotID" "482"
	"FileMapping"
	{
		"LocalPath" "linux_arm64/*"
		"DepotPath" "."
		"recursive" "1"
	}
	"FileExclusion" "*.pdb"
	"FileExclusion" "*.blend"
	"FileExclusion" "*.psd"
}
"""


static func _github_workflow_yml() -> String:
	return """name: Godot 4 Steam Deck & Steam Frame Build

on:
  push:
    tags:
      - 'v*'
  workflow_dispatch:

env:
  GODOT_VERSION: 4.3-stable

jobs:
  export-linux:
    runs-on: ubuntu-24.04
    steps:
      - uses: actions/checkout@v4
      - name: Run Deck Preflight Check
        run: npx --yes deck-preflight scan . --report deck-audit.md
      - uses: chickensoft-games/setup-godot@v2
        with:
          version: ${{ env.GODOT_VERSION }}
          include-templates: true
      - name: Export Linux x86_64 (Steam Deck)
        run: |
          mkdir -p build/linux_x64
          godot --headless --export-release "Linux - Steam Deck (x86_64)" build/linux_x64/game.x86_64
      - name: Export Linux ARM64 (Steam Frame)
        run: |
          mkdir -p build/linux_arm64
          godot --headless --export-release "Linux - Steam Frame (ARM64)" build/linux_arm64/game.arm64
"""
