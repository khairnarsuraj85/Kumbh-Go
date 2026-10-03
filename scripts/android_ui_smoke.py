"""Exercise appearance and capture actual Android UI; no external services required."""

import json
import re
import secrets
import struct
import subprocess
import sys
import time
import xml.etree.ElementTree as ET
from pathlib import Path

app = sys.argv[1]
package = {"KumbhGo": "com.kumbhgo", "KumbhGoPartner": "com.kumbhgopartner"}[app]
output = Path("ui-evidence") / app
output.mkdir(parents=True, exist_ok=True)
completed = []


def adb(*args):
    return subprocess.check_output(["adb", *args], timeout=45).decode("utf-8", "replace")


def tree():
    for _ in range(3):
        adb("shell", "uiautomator", "dump", "/sdcard/kumbhgo-ui.xml")
        snapshot = ET.fromstring(adb("shell", "cat", "/sdcard/kumbhgo-ui.xml"))
        nodes = list(snapshot.iter("node"))
        if not any(n.get("text") == "Pixel Launcher isn't responding" for n in nodes):
            return snapshot
        # The Google emulator's launcher can ANR during cold boot. Dismiss only
        # this identified system-app dialog; never dismiss a KumbhGo ANR.
        close = next(n for n in nodes if n.get("text") == "Close app")
        left, top, right, bottom = map(int, re.findall(r"\d+", close.get("bounds")))
        adb("shell", "input", "tap", str((left + right) // 2), str((top + bottom) // 2))
        completed.append("Closed emulator Pixel Launcher ANR (not KumbhGo)")
        time.sleep(2)
    raise AssertionError("Emulator Pixel Launcher remained unresponsive")


def find(label):
    matches = []
    for node in tree().iter("node"):
        if label in (node.get("text"), node.get("content-desc")):
            coords = list(map(int, re.findall(r"\d+", node.get("bounds", ""))))
            if len(coords) == 4 and coords[2] > coords[0] and coords[3] > coords[1]:
                matches.append((node, coords))
    # Field renders a visible label and an EditText with the same accessible name.
    # Prefer the actual input/control to a non-interactive text label.
    matches.sort(key=lambda match: (
        match[0].get("class") != "android.widget.EditText",
        match[0].get("clickable") != "true",
    ))
    return matches[0] if matches else None


def tap(label, scroll=False):
    for attempt in range(12):
        match = find(label)
        if match:
            _, (left, top, right, bottom) = match
            width, height = display_size()
            # UIAutomator can expose clipped ScrollView children underneath the
            # system navigation bar. Bring the whole control into view first.
            if not scroll or (top >= height * 0.08 and bottom <= height * 0.90):
                adb("shell", "input", "tap", str((left + right) // 2), str((top + bottom) // 2))
                time.sleep(0.8)
                return
            if top < height * 0.08:
                adb("shell", "input", "swipe", str(width // 2), str(height // 4), str(width // 2), str(height * 3 // 4), "400")
                continue
        if scroll and (attempt > 0 or match):
            width, height = display_size()
            adb("shell", "input", "swipe", str(width // 2), str(height * 3 // 4), str(width // 2), str(height // 4), "400")
        time.sleep(1)
    raise AssertionError(f"UI control not found: {label}")


def display_size():
    size = re.findall(r"(\d+)x(\d+)", adb("shell", "wm", "size"))[-1]
    return tuple(map(int, size))


def screenshot(name, expected_rotation=None):
    # Dumping first waits for the UI to become idle. Wait for the software GPU
    # too; immediately capturing after rotation can return the previous frame.
    for attempt in range(8):
        snapshot = tree()
        loading = any(n.get("class") == "android.widget.ProgressBar" for n in snapshot.iter("node"))
        time.sleep(3)
        png = subprocess.check_output(["adb", "exec-out", "screencap", "-p"], timeout=30)
        width, height = struct.unpack(">II", png[16:24])
        landscape = snapshot.get("rotation") in ("1", "3")
        rotation_ready = expected_rotation is None or snapshot.get("rotation") == str(expected_rotation)
        if (width > height) == landscape and not loading and rotation_ready:
            break
    else:
        raise AssertionError(f"Display did not settle for screenshot: {name}")
    (output / f"{name}.png").write_bytes(png)
    (output / f"{name}.xml").write_text(ET.tostring(snapshot, encoding="unicode"), encoding="utf-8")
    completed.append(name)


def launch():
    adb("shell", "am", "force-stop", package)
    adb("shell", "am", "start", "-W", "-n", package + "/.MainActivity")
    time.sleep(4)


def select_theme(label):
    tap("Appearance")
    tap(label)
    match = find(label)
    assert match and match[0].get("checked") == "true", f"Theme not selected: {label}"
    tap("Done")


try:
    adb("logcat", "-c")
    adb("shell", "settings", "put", "secure", "show_ime_with_hard_keyboard", "1")
    launch()
    select_theme("Light")
    screenshot("light-portrait")
    select_theme("Dark")
    screenshot("dark-portrait")
    launch()
    tap("Appearance")
    assert find("Dark")[0].get("checked") == "true", "Dark preference did not persist"
    tap("Done")
    select_theme("Default (system)")
    for mode, expected in (("yes", "dark"), ("no", "light")):
        adb("shell", "cmd", "uimode", "night", mode)
        time.sleep(2)
        tap("Appearance")
        assert find(f"Default follows your phone. Currently {expected}.")
        tap("Done")
        screenshot("default-system-" + expected)

    overlays = adb("shell", "cmd", "overlay", "list")
    for suffix, name in (("navbar.threebutton", "three-button-navigation"), ("display.cutout.emulation.tall", "display-cutout")):
        overlay = "com.android.internal.systemui." + suffix if suffix.startswith("navbar") else "com.android.internal." + suffix
        if overlay in overlays:
            adb("shell", "cmd", "overlay", "enable", "--user", "0", overlay)
            screenshot(name)
            if "cutout" in suffix:
                adb("shell", "cmd", "overlay", "disable", "--user", "0", overlay)
        else:
            completed.append(name + ": unavailable on this emulator image")

    adb("shell", "settings", "put", "system", "accelerometer_rotation", "0")
    adb("shell", "wm", "fixed-to-user-rotation", "enabled")
    adb("shell", "wm", "user-rotation", "lock", "1")
    # UiAutomation restores the rotation it observed when connecting. Let WM
    # finish rotating before the next dump connects, or it can restore portrait.
    time.sleep(5)
    (output / "landscape-window.txt").write_text(adb("shell", "dumpsys", "window", "displays"), encoding="utf-8")
    screenshot("landscape", expected_rotation=1)
    adb("shell", "wm", "user-rotation", "lock", "0")
    time.sleep(5)
    adb("shell", "wm", "size", "720x1280")
    adb("shell", "wm", "density", "320")
    adb("shell", "settings", "put", "system", "font_scale", "1.5")
    launch()
    screenshot("small-screen-large-text", expected_rotation=0)
    tap("Get started", scroll=True)
    tap("Continue", scroll=True)
    if app == "KumbhGoPartner":
        tap("Continue", scroll=True)
    tap("Phone number", scroll=True)
    adb("shell", "input", "text", "919111111111")
    screenshot("login-keyboard")
    scroll_views = [n for n in tree().iter("node") if n.get("class") == "android.widget.ScrollView"]
    assert scroll_views, "Login form scroll container is missing"
    form_bottom = int(re.findall(r"\d+", scroll_views[0].get("bounds"))[-1])
    assert form_bottom < display_size()[1] * 0.85, "Form did not resize above the Android keyboard"
    adb("shell", "input", "keyevent", "4")
    # Return to a normal size before registering a disposable local account.
    adb("shell", "wm", "size", "reset")
    adb("shell", "wm", "density", "reset")
    adb("shell", "settings", "put", "system", "font_scale", "1.0")
    # A font-scale change can recreate the Android activity; start the flow fresh.
    launch()
    tap("Get started", scroll=True)
    tap("Continue", scroll=True)
    if app == "KumbhGoPartner":
        tap("Continue", scroll=True)
    tap("New here? Create account", scroll=True)
    # Scroll back to the top of the registration form.
    adb("shell", "input", "swipe", "500", "500", "500", "1800", "400")
    tap("Full name")
    adb("shell", "input", "text", "UI%spreview")
    adb("shell", "input", "keyevent", "4")
    tap("Phone number", scroll=True)
    adb("shell", "input", "text", "919111111111")
    adb("shell", "input", "keyevent", "4")
    tap("Password (12+ characters)", scroll=True)
    adb("shell", "input", "text", "UiPreview" + secrets.token_hex(12))
    adb("shell", "input", "keyevent", "4")
    tap("Create account", scroll=True)
    time.sleep(5)
    screenshot("signed-in")
    if app == "KumbhGo":
        assert find("Home"), "Customer home navigation did not load after signup"
        tap("Profile")
        screenshot("account-appearance")
        tap("Dark", scroll=True)
        screenshot("account-dark")
        (output / "dark-window.txt").write_text(adb("shell", "dumpsys", "window", "windows"), encoding="utf-8")
        (output / "dark-system-ui.txt").write_text(adb("shell", "dumpsys", "activity", "service", "com.android.systemui/.SystemUIService"), encoding="utf-8")
        launch()
        screenshot("dark-home-restarted")
        tap("Profile")
        screenshot("dark-account-restarted")
    else:
        assert find("Your service"), "Partner onboarding did not load after signup"
    assert adb("shell", "pidof", package).strip(), "App process exited"
except Exception:
    screenshot("failure")
    raise
finally:
    logs = adb("logcat", "-d", "-s", "ReactNativeJS:E", "AndroidRuntime:E")
    (output / "runtime.log").write_text(logs, encoding="utf-8")
    (output / "scenarios.json").write_text(json.dumps(completed, indent=2), encoding="utf-8")
    if re.search(r"FATAL EXCEPTION|JavascriptException|ReactNativeJS:.*(?:TypeError|ReferenceError)", logs):
        raise AssertionError("Android runtime errors; inspect runtime.log")

print(json.dumps({"app": app, "completed": completed}, indent=2))
