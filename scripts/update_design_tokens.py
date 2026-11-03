import os

def update_home_screen():
    p = r"LocalMindMobile/src/screens/HomeScreen.tsx"
    with open(p, "r", encoding="utf-8") as f:
        c = f.read()
    c = c.replace(
        "colors={isDark ? ['#171630', '#101222'] : ['#EEF2FF', '#FFFFFF']}",
        "colors={isDark ? ['#181924', '#14141B'] : ['#EEF2FF', '#FFFFFF']}"
    )
    c = c.replace(
        "borderColor: isDark ? 'rgba(133, 133, 255, 0.22)' : '#E0E7FF'",
        "borderColor: isDark ? theme.colors.outlineVariant : '#E0E7FF'"
    )
    with open(p, "w", encoding="utf-8", newline="\r\n") as f:
        f.write(c)
    print("HomeScreen updated!")

def update_research_screen():
    p = r"LocalMindMobile/src/screens/ResearchScreen.tsx"
    with open(p, "r", encoding="utf-8") as f:
        c = f.read()
    c = c.replace(
        "colors={\n              isDark\n                ? ['#141926', '#1A2338', '#111520']\n                : ['#1E1B4B', '#312E81', '#4338CA']\n            }",
        "colors={\n              isDark\n                ? ['#181924', '#14141B', '#0B0B0F']\n                : ['#1E1B4B', '#312E81', '#4338CA']\n            }"
    )
    c = c.replace("borderColor: '#2A344A'", "borderColor: theme.colors.outlineVariant")
    with open(p, "w", encoding="utf-8", newline="\r\n") as f:
        f.write(c)
    print("ResearchScreen updated!")

def update_search_screen():
    p = r"LocalMindMobile/src/screens/SearchScreen.tsx"
    with open(p, "r", encoding="utf-8") as f:
        c = f.read()
    c = c.replace("'#141926'", "theme.colors.surfaceElevated")
    with open(p, "w", encoding="utf-8", newline="\r\n") as f:
        f.write(c)
    print("SearchScreen updated!")

def update_voice_notes_screen():
    p = r"LocalMindMobile/src/screens/VoiceNotesScreen.tsx"
    with open(p, "r", encoding="utf-8") as f:
        c = f.read()
    c = c.replace("colors={['#1F1138', '#140A26', '#0A0514']}", "colors={['#14141B', '#0F1015', '#0B0B0F']}")
    with open(p, "w", encoding="utf-8", newline="\r\n") as f:
        f.write(c)
    print("VoiceNotesScreen updated!")

if __name__ == "__main__":
    update_home_screen()
    update_research_screen()
    update_search_screen()
    update_voice_notes_screen()

