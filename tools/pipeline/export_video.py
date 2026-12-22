# blender --background --factory-startup --python export_video.py -- <frames dir> <first> <count> <w> <h> <out.webm|out.mp4> [#background]
# webm: VP9 with transparency. mp4: H.264 on a solid background (H.264 cannot hold transparency). Run faststart.py on the mp4 afterwards.
import bpy, sys, os

d, a, n, w, h, out, *bg = sys.argv[sys.argv.index("--") + 1 :]
a, n, w, h = int(a), int(n), int(w), int(h)
kind = out.rsplit(".", 1)[1]
s = bpy.context.scene
r = s.render
s.frame_start, s.frame_end = 1, n
r.resolution_x, r.resolution_y, r.resolution_percentage = w, h, 100
r.fps, r.fps_base = 30, 1
s.view_settings.view_transform = "Standard"
s.view_settings.look = "None"
s.sequencer_colorspace_settings.name = "sRGB"
st = s.sequence_editor_create().strips
if kind == "mp4":
    c = st.new_effect("bg", "COLOR", 1, 1, length=n)
    c.color = [int(bg[0][k : k + 2], 16) / 255 for k in (1, 3, 5)]
f = sorted(os.listdir(d))[a : a + n]
i = st.new_image("f", os.path.join(d, f[0]), 2, 1, fit_method="ORIGINAL")
for x in f[1:]:
    i.elements.append(x)
i.frame_final_duration = n
i.blend_type = "ALPHA_OVER"
r.film_transparent = True
r.use_sequencer = True
r.use_compositing = False
r.image_settings.media_type = "VIDEO"
r.image_settings.file_format = "FFMPEG"
g = r.ffmpeg
g.audio_codec = "NONE"
if kind == "webm":
    g.format = "WEBM"
    g.codec = "WEBM"
    g.constant_rate_factor = "MEDIUM"
    g.ffmpeg_preset = "GOOD"
    g.gopsize = 90
    r.image_settings.color_mode = "RGBA"
if kind == "mp4":
    g.format = "MPEG4"
    g.codec = "H264"
    g.constant_rate_factor = "HIGH"
    g.ffmpeg_preset = "GOOD"
    g.gopsize = 30
    r.image_settings.color_mode = "RGB"
# preset GOOD keeps H.264 at level 4.0, which every phone's video chip plays (BEST gives level 5.0)
r.use_file_extension = False
r.filepath = out
bpy.ops.render.render(animation=True)
print("WROTE", out, os.path.getsize(out) // 1024, "KB")
