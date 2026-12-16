@tool
extends PanelContainer
## Dark-slate (#0b1220) Godot 4 Editor Dock for Deck Preflight.

const Scanner = preload("res://addons/deck_preflight/scanner.gd")
const Fixer = preload("res://addons/deck_preflight/fixer.gd")

const POLAR_ORG_ID := "60405e01-f298-4487-9dea-37761f3a953f"
const POLAR_BENEFIT_ID := "f285041c-1142-4482-b88c-35df53147364"
const POLAR_CHECKOUT_URL := "https://buy.polar.sh/polar_cl_vJhNBikfdgcwQDbFNc6cScUC8uiZQ59tKbb2A3SrKjv"
const POLAR_ACTIVATE_URL := "https://api.polar.sh/v1/customer-portal/license-keys/activate"
const LICENSE_FILE := "user://deck_preflight_license.json"

var _score_label: Label
var _summary_label: Label
var _results_box: RichTextLabel
var _license_input: LineEdit
var _license_status: Label
var _fix_button: Button
var _http: HTTPRequest
var _is_pro: bool = false


func _ready() -> void:
	custom_minimum_size = Vector2(300, 420)
	_apply_dark_slate_theme()
	_build_ui()
	_load_saved_license()


func _apply_dark_slate_theme() -> void:
	var bg := StyleBoxFlat.new()
	bg.bg_color = Color("#0b1220")
	bg.border_color = Color("#1e293b")
	bg.set_border_width_all(1)
	bg.set_content_margin_all(12)
	add_theme_stylebox_override("panel", bg)


func _build_ui() -> void:
	var root := VBoxContainer.new()
	root.add_theme_constant_override("separation", 10)
	add_child(root)

	var title := Label.new()
	title.text = "Deck Preflight — Steam Deck & SteamOS"
	title.add_theme_color_override("font_color", Color("#38bdf8"))
	title.add_theme_font_size_override("font_size", 15)
	root.add_child(title)

	var subtitle := Label.new()
	subtitle.text = "Offline 5-bucket readiness scanner (zero telemetry)"
	subtitle.add_theme_color_override("font_color", Color("#94a3b8"))
	subtitle.add_theme_font_size_override("font_size", 12)
	root.add_child(subtitle)

	var scan_btn := Button.new()
	scan_btn.text = "Run Steam Deck Preflight Scan"
	scan_btn.pressed.connect(_on_scan_pressed)
	root.add_child(scan_btn)

	_score_label = Label.new()
	_score_label.text = "Readiness Score: -- / 100"
	_score_label.add_theme_color_override("font_color", Color("#e2e8f0"))
	_score_label.add_theme_font_size_override("font_size", 14)
	root.add_child(_score_label)

	_summary_label = Label.new()
	_summary_label.text = "Click Scan to audit project.godot, presets, scenes & scripts."
	_summary_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_summary_label.add_theme_color_override("font_color", Color("#94a3b8"))
	root.add_child(_summary_label)

	_results_box = RichTextLabel.new()
	_results_box.bbcode_enabled = true
	_results_box.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_results_box.custom_minimum_size = Vector2(0, 180)
	var card_bg := StyleBoxFlat.new()
	card_bg.bg_color = Color("#0f172a")
	card_bg.border_color = Color("#1e293b")
	card_bg.set_border_width_all(1)
	card_bg.set_content_margin_all(8)
	_results_box.add_theme_stylebox_override("normal", card_bg)
	root.add_child(_results_box)

	var sep := HSeparator.new()
	root.add_child(sep)

	var pro_title := Label.new()
	pro_title.text = "Pro Auto-Fix Kit ($29 One-Time Polar License)"
	pro_title.add_theme_color_override("font_color", Color("#10b981"))
	pro_title.add_theme_font_size_override("font_size", 13)
	root.add_child(pro_title)

	var key_row := HBoxContainer.new()
	key_row.add_theme_constant_override("separation", 6)
	root.add_child(key_row)

	_license_input = LineEdit.new()
	_license_input.placeholder_text = "DFP-XXXX-XXXX-XXXX"
	_license_input.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	key_row.add_child(_license_input)

	var act_btn := Button.new()
	act_btn.text = "Activate"
	act_btn.pressed.connect(_on_activate_pressed)
	key_row.add_child(act_btn)

	_license_status = Label.new()
	_license_status.text = "Not activated — Free offline scan mode."
	_license_status.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_license_status.add_theme_color_override("font_color", Color("#94a3b8"))
	root.add_child(_license_status)

	var actions_row := HBoxContainer.new()
	actions_row.add_theme_constant_override("separation", 6)
	root.add_child(actions_row)

	_fix_button = Button.new()
	_fix_button.text = "Generate Steam Deck & Depot Kit"
	_fix_button.disabled = true
	_fix_button.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_fix_button.pressed.connect(_on_fix_pressed)
	actions_row.add_child(_fix_button)

	var buy_btn := Button.new()
	buy_btn.text = "Get Pro ($29)"
	buy_btn.pressed.connect(func() -> void: OS.shell_open(POLAR_CHECKOUT_URL))
	actions_row.add_child(buy_btn)

	_http = HTTPRequest.new()
	_http.request_completed.connect(_on_polar_response)
	add_child(_http)


func _load_saved_license() -> void:
	if not FileAccess.file_exists(LICENSE_FILE):
		return
	var f := FileAccess.open(LICENSE_FILE, FileAccess.READ)
	if f == null:
		return
	var parsed: Variant = JSON.parse_string(f.get_as_text())
	f.close()
	if parsed is Dictionary:
		var d: Dictionary = parsed
		if str(d.get("organization_id", "")) == POLAR_ORG_ID and str(d.get("benefit_id", "")) == POLAR_BENEFIT_ID and not str(d.get("activation_id", "")).is_empty():
			_is_pro = true
			_fix_button.disabled = false
			_license_status.text = "Pro License Active (ID: %s)" % str(d.get("activation_id", ""))
			_license_status.add_theme_color_override("font_color", Color("#10b981"))


func _on_scan_pressed() -> void:
	var report := Scanner.scan_project("res://")
	var score: int = int(report["score"])
	_score_label.text = "Readiness Score: %d / 100" % score
	_summary_label.text = "Scanned %d files — %d CRITICAL, %d HIGH, %d MEDIUM" % [
		int(report["files_scanned"]),
		int(report["critical"]),
		int(report["high"]),
		int(report["medium"]),
	]

	var findings: Array = report["findings"]
	if findings.is_empty():
		_results_box.text = "[color=#10b981]All 5 Steam Deck & SteamOS buckets passed with 0 issues![/color]"
		return

	var out := ""
	for f in findings:
		var sev := str(f["severity"])
		var col := "#f43f5e" if sev == "CRITICAL" else ("#f59e0b" if sev == "HIGH" else "#38bdf8")
		out += "[b][color=%s][%s][/color] %s:%d[/b]\n" % [col, sev, str(f["file"]), int(f["line"])]
		out += "  %s\n" % str(f["message"])
		out += "  [color=#10b981]Fix:[/color] %s\n\n" % str(f["fix"])
	_results_box.text = out


func _on_activate_pressed() -> void:
	var key := _license_input.text.strip_edges()
	if key.is_empty():
		_license_status.text = "Enter your Polar license key first."
		return
	_license_status.text = "Activating license key with Polar..."
	var payload := JSON.stringify({
		"key": key,
		"organization_id": POLAR_ORG_ID,
		"label": "Godot Editor (%s)" % OS.get_name(),
	})
	var headers := PackedStringArray(["Content-Type: application/json", "Accept: application/json"])
	var err := _http.request(POLAR_ACTIVATE_URL, headers, HTTPClient.METHOD_POST, payload)
	if err != OK:
		_license_status.text = "HTTPRequest failed (code %d)." % err


func _on_polar_response(_result: int, response_code: int, _headers: PackedStringArray, body: PackedByteArray) -> void:
	var text := body.get_string_from_utf8()
	var parsed: Variant = JSON.parse_string(text)
	if response_code < 200 or response_code >= 300 or not (parsed is Dictionary):
		_license_status.text = "Activation failed (HTTP %d). Check key or purchase Pro." % response_code
		_license_status.add_theme_color_override("font_color", Color("#f43f5e"))
		return

	var data: Dictionary = parsed
	var lk: Dictionary = data.get("license_key", data)
	var benefit_id := str(lk.get("benefit_id", ""))
	var org_id := str(lk.get("organization_id", POLAR_ORG_ID))
	var status := str(lk.get("status", "granted"))
	var act_id := str(data.get("id", ""))

	if org_id != POLAR_ORG_ID or benefit_id != POLAR_BENEFIT_ID or status != "granted" or act_id.is_empty():
		_license_status.text = "Key is not valid for Deck Preflight Pro."
		_license_status.add_theme_color_override("font_color", Color("#f43f5e"))
		return

	var f := FileAccess.open(LICENSE_FILE, FileAccess.WRITE)
	if f != null:
		f.store_string(JSON.stringify({
			"key": _license_input.text.strip_edges(),
			"activation_id": act_id,
			"organization_id": org_id,
			"benefit_id": benefit_id,
		}))
		f.close()

	_is_pro = true
	_fix_button.disabled = false
	_license_status.text = "Pro License Activated! Ready to generate Steam Deck & Depot Kit."
	_license_status.add_theme_color_override("font_color", Color("#10b981"))


func _on_fix_pressed() -> void:
	if not _is_pro:
		_license_status.text = "Activate a Pro license first."
		return
	var res := Fixer.apply_kit("res://")
	var written: Array = res["files_written"]
	_results_box.text = "[color=#10b981][b]Steam Deck & Depot Kit Generated![/b][/color]\n\n"
	if not str(res["backup"]).is_empty():
		_results_box.text += "Backup created: %s\n" % str(res["backup"])
	for w in written:
		_results_box.text += " - %s\n" % str(w)
	_results_box.text += "\nNext: Add addons/deck_preflight_runtime/DeckCompat.gd to Project Settings -> Autoload."
