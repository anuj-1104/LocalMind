import os

path = r'D:\Project_MCA_SEM3\LocalMindMobile\src\constants\endpoints.ts'
with open(path, 'r', encoding='utf-8') as f:
    text = f.read()

target = "notesSync: 'api/mobile/notes/sync',"
replacement = "notesSync: 'api/mobile/notes/sync',\n    voiceAsk: 'api/mobile/voice/ask',"

if target in text and 'voiceAsk' not in text:
    text = text.replace(target, replacement, 1)
    with open(path, 'w', encoding='utf-8') as f:
        f.write(text)
    print('endpoints.ts updated successfully!')
else:
    print('Skipped or already present')
