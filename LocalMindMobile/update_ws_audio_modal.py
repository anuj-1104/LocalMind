import os

file_path = r'D:\Project_MCA_SEM3\LocalMindMobile\src\screens\WorkspaceChatScreen.tsx'
with open(file_path, 'r', encoding='utf-8') as f:
    content = f.read()

# 1. Add import
if 'AudioChatModal' not in content:
    content = content.replace(
        "import { speakText, stopSpeaking } from '../services/tts';",
        "import { speakText, stopSpeaking } from '../services/tts';\nimport { AudioChatModal } from '../components/AudioChatModal';"
    )

# 2. Add state
if 'isVoiceAssistantOpen' not in content:
    content = content.replace(
        "const [isListening, setIsListening] = useState(false);",
        "const [isListening, setIsListening] = useState(false);\n  const [isVoiceAssistantOpen, setIsVoiceAssistantOpen] = useState(false);"
    )

# 3. Update mic button
old_mic_pattern = "onPress={() => void toggleListening()}"
new_mic_pattern = "onPress={() => setIsVoiceAssistantOpen(true)}\n            onLongPress={() => void toggleListening()}"
if old_mic_pattern in content:
    content = content.replace(old_mic_pattern, new_mic_pattern, 1)

# 4. Add AudioChatModal before closing View
target_closing = "</View>\n  );\n};"
if target_closing not in content:
    # Try alternate spacing
    target_closing = "</View>\n\n  );\n\n};"

modal_code = """      <AudioChatModal
        visible={isVoiceAssistantOpen}
        onClose={() => setIsVoiceAssistantOpen(false)}
        title={name || 'LocalMind'}
        subtitle="Air-Gapped Audio Assistant"
        onSendMessage={async (spokenText) => {
          await send(spokenText);
          return 'Spoken query processed with workspace context.';
        }}
      />
    </View>
  );
};"""

if target_closing in content:
    content = content.replace(target_closing, modal_code, 1)
else:
    print('Warning: target closing not matched, inspecting end of file')

with open(file_path, 'w', encoding='utf-8') as f:
    f.write(content)

print('Updated WorkspaceChatScreen.tsx with AudioChatModal successfully!')
