@tool
extends EditorPlugin

const DockScript = preload("res://addons/deck_preflight/dock.gd")

var _dock: Control = null


func _enter_tree() -> void:
	_dock = DockScript.new()
	_dock.name = "Deck Preflight"
	add_control_to_dock(DOCK_SLOT_RIGHT_UL, _dock)


func _exit_tree() -> void:
	if _dock != null:
		remove_control_from_docks(_dock)
		_dock.queue_free()
		_dock = null
