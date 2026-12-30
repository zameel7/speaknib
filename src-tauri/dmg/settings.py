# The window that opens with the .dmg, for dmgbuild (scripts/release-mac.sh). The background shows the arrow and the
# words; the two icons go at its ends.
app = defines["app"]  # noqa: F821
files = [app]
symlinks = {"Applications": "/Applications"}
icon_locations = {"Speaknib.app": (200, 236), "Applications": (520, 236)}
background = defines["background"]  # noqa: F821
icon = defines["icon"]  # noqa: F821
format = "UDZO"
window_rect = ((300, 220), (720, 548))
default_view = "icon-view"
show_status_bar = show_tab_view = show_toolbar = show_pathbar = show_sidebar = False
icon_size = 96
text_size = 14
