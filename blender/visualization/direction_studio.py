"""Isolate a Directions thumbnail after exporting the untouched house."""
import bpy
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view


def prepare_direction_studio(scene):
    camera = scene.camera
    scene.render.film_transparent = True
    scene.render.image_settings.color_mode = 'RGBA'
    scene.render.filter_size = 1.15
    bpy.context.view_layer.update()
    points = []
    for obj in scene.objects:
        if obj.type != 'MESH' or obj.hide_render:
            continue
        if obj.get('below_grade') or obj.name.startswith(('Ground_Context', 'PCC_', 'Pedestal_')):
            obj.hide_render = True
            continue
        points.extend(obj.matrix_world @ Vector(p) for p in obj.bound_box)

    # Frame the complete plot including parking and landscape. Use lens shift
    # to centre the projected silhouette without changing the viewing angle.
    view = [world_to_camera_view(scene, camera, p) for p in points]
    if not view or min(p.z for p in view) <= 0:
        return
    left, right = min(p.x for p in view), max(p.x for p in view)
    bottom, top = min(p.y for p in view), max(p.y for p in view)
    scale = min(.91 / max(.001, right-left), .83 / max(.001, top-bottom))
    camera.data.lens *= scale
    camera.data.shift_x = scale * ((left+right)/2 - .5)
    camera.data.shift_y = (scale * ((bottom+top)/2 - .5) + .02) * scene.render.resolution_y / scene.render.resolution_x
