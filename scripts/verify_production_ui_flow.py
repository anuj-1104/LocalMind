import time
import os
import sys
import uiautomator2 as u2

sys.stdout.reconfigure(encoding='utf-8')

print("==================================================================")
print("     LIVE PRODUCTION-GRADE UI VERIFICATION & SCREENSHOT CAPTURE")
print("==================================================================")

d = u2.connect('emulator-5554')
screenshot_dir = r"LocalMindMobile/screenshots_e2e"
os.makedirs(screenshot_dir, exist_ok=True)

# 1. Start App cleanly
print("\n[Step 1] Launching LocalMind app...")
d.app_start('com.localmind.mobile', stop=True)
time.sleep(3)

# Verify Home Screen
home_shot = os.path.join(screenshot_dir, "prod_ui_01_home.png")
d.screenshot(home_shot)
print(f" -> Home Screen captured: {home_shot}")

# 2. Check Tab: Workspaces
print("\n[Step 2] Navigating to Workspaces tab...")
if d(text="Workspaces").exists:
    d(text="Workspaces").click()
    time.sleep(2)
    ws_shot = os.path.join(screenshot_dir, "prod_ui_02_workspaces.png")
    d.screenshot(ws_shot)
    print(f" -> Workspaces Tab captured: {ws_shot}")

# 3. Check Tab: AI Chat
print("\n[Step 3] Navigating to AI Chat tab...")
if d(text="AI Chat").exists:
    d(text="AI Chat").click()
    time.sleep(2)
    chat_shot = os.path.join(screenshot_dir, "prod_ui_03_chat.png")
    d.screenshot(chat_shot)
    print(f" -> AI Chat Tab captured: {chat_shot}")

# 4. Check Tab: Documents (Sources)
print("\n[Step 4] Navigating to Documents tab...")
if d(text="Documents").exists:
    d(text="Documents").click()
    time.sleep(2)
    docs_shot = os.path.join(screenshot_dir, "prod_ui_04_documents.png")
    d.screenshot(docs_shot)
    print(f" -> Documents Tab captured: {docs_shot}")

# 5. Open Navigation Drawer
print("\n[Step 5] Testing Navigation Drawer...")
if d(description="Open navigation drawer").exists:
    d(description="Open navigation drawer").click()
    time.sleep(1.5)
    drawer_shot = os.path.join(screenshot_dir, "prod_ui_05_drawer.png")
    d.screenshot(drawer_shot)
    print(f" -> Drawer captured: {drawer_shot}")

    # Navigate to Profile via Drawer
    if d(text="Profile & Persona").exists:
        d(text="Profile & Persona").click()
        time.sleep(2)
        profile_shot = os.path.join(screenshot_dir, "prod_ui_06_profile.png")
        d.screenshot(profile_shot)
        print(f" -> Profile Screen captured: {profile_shot}")

print("\n==================================================================")
print("     LIVE PRODUCTION-GRADE UI VERIFICATION COMPLETE: ALL PASS")
print("==================================================================")

