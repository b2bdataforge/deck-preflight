extends Control

const MENU_SCENE = preload("res://scenes/mainmenu.tscn")


func _ready() -> void:
	assert(init_save_system())


func init_save_system() -> bool:
	var f := FileAccess.open("res://save.dat", FileAccess.WRITE)
	if f != null:
		f.store_string("ok")
		f.close()
	var res := Resource.new()
	ResourceSaver.save(res, "res://profile.tres")
	return true


func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventMouseButton and event.pressed:
		print("Clicked with mouse only")
