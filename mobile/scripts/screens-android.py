#!/usr/bin/env python3
"""Goes through the first run on an emulator and takes a picture of each screen: screens-android.py app.apk folder

Uses adb alone. Test tools such as Maestro switch off accessibility services, and the voice button is one.
"""
import pathlib
import re
import subprocess
import sys
import time

APP = "com.speaknib.www"
apk, out = sys.argv[1], pathlib.Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)


def adb(*args, check=True):
    return subprocess.run(["adb", *args], check=check, capture_output=True, timeout=180).stdout


def screen():
    adb("shell", "uiautomator", "dump", "/sdcard/screen.xml", check=False)
    return adb("shell", "cat", "/sdcard/screen.xml", check=False).decode(errors="replace")


def find(text, seconds=40, pause=1):
    """The middle of the first thing on screen whose text starts like this."""
    end = time.time() + seconds
    while time.time() < end:
        for node in re.findall(r"<node [^>]*>", screen()):
            if re.search(rf'(?:text|content-desc|hint)="{text}', node):
                x1, y1, x2, y2 = map(int, re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', node).groups())
                return (x1 + x2) // 2, (y1 + y2) // 2
        time.sleep(pause)
    shot("failed")
    sys.exit(f"Not on screen: {text}")


def tap(text, seconds=40):
    adb("shell", "input", "tap", *map(str, find(text, seconds)))


def shot(name, wait=3.0):
    time.sleep(wait)
    (out / f"{name}.png").write_bytes(adb("exec-out", "screencap", "-p"))


adb("install", "-r", "-g", apk)
service = f"{APP}/dev.zameel.speaknib.voice.BubbleService"
adb("shell", "settings", "put", "secure", "enabled_accessibility_services", service)
adb("shell", "settings", "put", "secure", "accessibility_enabled", "1")
# a slow emulator says that its own apps do not respond
adb("shell", "settings", "put", "global", "hide_error_dialogs", "1")
adb("shell", "am", "broadcast", "-a", "android.intent.action.CLOSE_SYSTEM_DIALOGS", check=False)
adb("shell", "settings", "put", "secure", "show_ime_with_hard_keyboard", "1")
adb("shell", "settings", "put", "global", "sysui_demo_allowed", "1")
for extra in (["enter"], ["clock", "-e", "hhmm", "0941"], ["battery", "-e", "level", "100", "-e", "plugged", "false"],
              ["network", "-e", "wifi", "show", "-e", "level", "4", "-e", "fully", "true"], ["notifications", "-e", "visible", "false"]):
    adb("shell", "am", "broadcast", "-a", "com.android.systemui.demo", "-e", "command", *extra)

adb("shell", "am", "start", "-W", "-n", f"{APP}/.MainActivity")
find("Talk, and", 90)
shot("1-hello")
tap("Next")
find("How it works")
shot("2-how", 3.5)
tap("Set it up")
find("What will you speak")
shot("3-language")
tap("(Download, |Next)")
find("Say something")
shot("4-microphone")
tap("Continue")
find("(Let Speaknib type|The voice button is on)")
shot("5-button")
# Each look at the screen switches accessibility services off for a moment, so leave the app alone for a while before
# anything that needs the voice button.
QUIET = 12
# With the button on, this step has a Next; when it comes on late, the app goes on by itself.
for _ in range(12):
    time.sleep(QUIET)
    now = screen()
    if "Tap the box" in now:
        break
    if 'text="Next"' in now:
        tap("Next", 5)
find("Tap the box", 60, QUIET)
box = find("Tap here")
time.sleep(QUIET)
adb("shell", "input", "tap", *map(str, box))
shot("6-keyboard", 15)
adb("shell", "input", "keyevent", "BACK")
time.sleep(1)
tap("Skip")
find("Or tap it")
adb("shell", "input", "keyevent", "BACK")
time.sleep(1)
tap("Skip")
find("Spell your people")
shot("c-names")
tap("Not now")
tap("Start using Speaknib")
find("(Ready, even offline|The voice button)")
shot("7-home", QUIET)


def add(what, *fields):
    tap(f"New {what}")
    for name, text in fields:
        tap(name)
        adb("shell", "input", "text", text.replace(" ", "%s"))
    tap("Save")
    find(f"New {what}")


tap("Dictionary")
for name in ("Anjali", "Kozhikode", "Zameel"):
    add("word", ("Write it like this", name))
shot("8-dictionary")
tap("Style")
find("Your style")
shot("9-style")
tap("Snippets")
add("snippet", ("When I say", "sign off"), ("Type this", "Thanks, talk to you soon."))
add("snippet", ("When I say", "my address"), ("Type this", "12 Rose Street, Kochi"))
shot("a-snippets")
tap("Home")
tap("Settings")
shot("b-settings", QUIET)
print(*sorted(p.name for p in out.iterdir()))
