import re

# ────────────────────────────────────────────────────────────
# 1. Update ChatScreen.tsx
# ────────────────────────────────────────────────────────────
chat_path = r"D:\Project_MCA_SEM3\LocalMindMobile\src\screens\ChatScreen.tsx"
with open(chat_path, "r", encoding="utf-8") as f:
    chat_content = f.read()

# Replace empty chat suggestions
old_empty_suggestions = """    const suggestions = [
      {
        icon: 'text-box-search-outline' as const,
        title: 'Summarize documents',
        subtitle: 'Extract executive insights & core takeaways',
        prompt: 'Please provide a structured summary of my documents highlighting key takeaways.',
      },
      {
        icon: 'school-outline' as const,
        title: 'Create study flashcards',
        subtitle: 'Build active-recall flashcard deck',
        prompt: 'Create 5 study flashcards based on my notes with clear definitions.',
      },
      {
        icon: 'help-circle-outline' as const,
        title: 'Practice exam quiz',
        subtitle: 'Test your memory with 4-choice questions',
        prompt: 'Generate a 4-question practice quiz with multiple-choice options and explanations.',
      },
      {
        icon: 'lightbulb-on-outline' as const,
        title: 'Explain complex concepts',
        subtitle: 'Break down difficult topics with analogies',
        prompt: 'Explain the core concept from my documents in simple terms with an analogy.',
      },
    ];"""

new_empty_suggestions = """    const suggestions = [
      {
        icon: 'text-box-search-outline' as const,
        title: 'Deep analysis',
        subtitle: 'Explore core topics, concepts & findings',
        prompt: 'Please provide an in-depth analysis of the documents highlighting the core concepts and findings.',
      },
      {
        icon: 'checkbox-marked-circle-outline' as const,
        title: 'Action items',
        subtitle: 'Extract actionable steps and priorities',
        prompt: 'Extract all actionable next steps, tasks, and implementation priorities from my notes.',
      },
      {
        icon: 'compare-horizontal' as const,
        title: 'Compare perspectives',
        subtitle: 'Contrast viewpoints and approaches',
        prompt: 'Compare the different perspectives, viewpoints, and methodologies presented in the material.',
      },
      {
        icon: 'lightbulb-on-outline' as const,
        title: 'Explain complex concepts',
        subtitle: 'Break down difficult topics with analogies',
        prompt: 'Explain the core concept from my documents in simple terms with an analogy.',
      },
    ];"""

if old_empty_suggestions in chat_content:
    chat_content = chat_content.replace(old_empty_suggestions, new_empty_suggestions)
    print("Updated ChatScreen.tsx empty suggestions!")
else:
    print("Warning: old_empty_suggestions not found in ChatScreen.tsx")

# Replace empty chat subtitle
chat_content = chat_content.replace(
    "Ask questions, summarize documents, or practice concepts with your offline AI.",
    "Ask questions, analyze documents, and explore insights with your offline AI."
)

# Update hero suggestion grid cards in ChatScreen.tsx
# Replace Study Guide with Deep Analysis
chat_content = re.sub(
    r"<Pressable\s+onPress=\{\(\) => void send\('Generate a comprehensive study guide[^']*'\)\}.*?<AppText size=\{13\} weight=\"bold\" style=\{\{ marginTop: 6 \}\}>Study Guide</AppText>\s*<AppText size=\{11\} color=\{theme\.colors\.textSecondary\} style=\{\{ marginTop: 2 \}\}>Key concepts & test prep</AppText>\s*</Pressable>",
    """<Pressable
                  onPress={() => void send('Provide an in-depth analysis of the core concepts, topics, and structures discussed in our documents.')}
                  style={({ pressed }) => [
                    styles.suggestionCard,
                    { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
                    pressed && { opacity: 0.8 },
                  ]}>
                  <View style={[styles.oneClickBadge, { backgroundColor: theme.dark ? 'rgba(255, 255, 255, 0.06)' : `${theme.colors.primary}18` }]}>
                    <Icon name="lightning-bolt" size={10} color={theme.dark ? theme.colors.textSecondary : theme.colors.primary} />
                    <AppText size={9} weight="bold" color={theme.dark ? theme.colors.textSecondary : theme.colors.primary}>Analysis</AppText>
                  </View>
                  <Icon name="text-box-search-outline" size={20} color={theme.dark ? theme.colors.primary : theme.colors.primary} />
                  <AppText size={13} weight="bold" style={{ marginTop: 6 }}>Deep Analysis</AppText>
                  <AppText size={11} color={theme.colors.textSecondary} style={{ marginTop: 2 }}>Core concepts & findings</AppText>
                </Pressable>""",
    chat_content,
    flags=re.DOTALL
)

# Replace Briefing Doc (Summary) with Explain Clearly
chat_content = re.sub(
    r"<Pressable\s+onPress=\{\(\) => void send\('Create an executive briefing document[^']*'\)\}.*?<AppText size=\{13\} weight=\"bold\" style=\{\{ marginTop: 6 \}\}>Briefing Doc</AppText>\s*<AppText size=\{11\} color=\{theme\.colors\.textSecondary\} style=\{\{ marginTop: 2 \}\}>Summary & highlights</AppText>\s*</Pressable>",
    """<Pressable
                  onPress={() => void send('Explain the key concepts from our material in clear, intuitive terms with practical examples.')}
                  style={({ pressed }) => [
                    styles.suggestionCard,
                    { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
                    pressed && { opacity: 0.8 },
                  ]}>
                  <View style={[styles.oneClickBadge, { backgroundColor: theme.dark ? 'rgba(255, 255, 255, 0.06)' : '#0EA5E918' }]}>
                    <Icon name="lightning-bolt" size={10} color={theme.dark ? theme.colors.textSecondary : '#0EA5E9'} />
                    <AppText size={9} weight="bold" color={theme.dark ? theme.colors.textSecondary : '#0EA5E9'}>Clarity</AppText>
                  </View>
                  <Icon name="lightbulb-on-outline" size={20} color={theme.dark ? theme.colors.textPrimary : '#0EA5E9'} />
                  <AppText size={13} weight="bold" style={{ marginTop: 6 }}>Explain Clearly</AppText>
                  <AppText size={11} color={theme.colors.textSecondary} style={{ marginTop: 2 }}>Intuitive breakdown</AppText>
                </Pressable>""",
    chat_content,
    flags=re.DOTALL
)

# Replace FAQ & Quiz with Action Plan
chat_content = re.sub(
    r"<Pressable\s+onPress=\{\(\) => void send\('Draft a comprehensive FAQ[^']*'\)\}.*?<AppText size=\{13\} weight=\"bold\" style=\{\{ marginTop: 6 \}\}>FAQ & Quiz</AppText>\s*<AppText size=\{11\} color=\{theme\.colors\.textSecondary\} style=\{\{ marginTop: 2 \}\}>Practice questions & review</AppText>\s*</Pressable>",
    """<Pressable
                  onPress={() => void send('Extract all actionable next steps, recommendations, and execution priorities from the material.')}
                  style={({ pressed }) => [
                    styles.suggestionCard,
                    { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
                    pressed && { opacity: 0.8 },
                  ]}>
                  <View style={[styles.oneClickBadge, { backgroundColor: theme.dark ? 'rgba(255, 255, 255, 0.06)' : '#10B98118' }]}>
                    <Icon name="lightning-bolt" size={10} color={theme.dark ? theme.colors.textSecondary : '#10B981'} />
                    <AppText size={9} weight="bold" color={theme.dark ? theme.colors.textSecondary : '#10B981'}>Actionable</AppText>
                  </View>
                  <Icon name="checkbox-marked-circle-outline" size={20} color={theme.dark ? theme.colors.textPrimary : '#10B981'} />
                  <AppText size={13} weight="bold" style={{ marginTop: 6 }}>Action Plan</AppText>
                  <AppText size={11} color={theme.colors.textSecondary} style={{ marginTop: 2 }}>Next steps & priorities</AppText>
                </Pressable>""",
    chat_content,
    flags=re.DOTALL
)

with open(chat_path, "w", encoding="utf-8") as f:
    f.write(chat_content)
print("Finished updating ChatScreen.tsx!")

# ────────────────────────────────────────────────────────────
# 2. Update WorkspaceChatScreen.tsx
# ────────────────────────────────────────────────────────────
ws_chat_path = r"D:\Project_MCA_SEM3\LocalMindMobile\src\screens\WorkspaceChatScreen.tsx"
with open(ws_chat_path, "r", encoding="utf-8") as f:
    ws_content = f.read()

# Replace empty workspace state cards
# Replace Executive Summary with Deep Analysis
ws_content = re.sub(
    r"<PressableScale\s+onPress=\{\(\) => void send\('Summarize all documents in this workspace[^']*'\)\}.*?<AppText size=\{13\} weight=\"bold\" style=\{\{ marginTop: 6 \}\}>Executive Summary</AppText>\s*<AppText size=\{11\} color=\{theme\.colors\.textSecondary\} style=\{\{ marginTop: 2 \}\}>Core takeaways & themes</AppText>\s*</PressableScale>",
    """<PressableScale
          onPress={() => void send('Provide an in-depth analysis of the core concepts, topics, and structures across these documents.')}
          style={[
            styles.promptCard,
            { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
          ]}>
          <View style={[styles.promptBadge, { backgroundColor: theme.dark ? 'rgba(255, 255, 255, 0.06)' : `${theme.colors.primary}18` }]}>
            <Icon name="lightning-bolt" size={10} color={theme.colors.primary} />
            <AppText size={9} weight="bold" color={theme.colors.primary}>Analysis</AppText>
          </View>
          <Icon name="text-box-search-outline" size={20} color={theme.colors.primary} style={{ marginTop: 4 }} />
          <AppText size={13} weight="bold" style={{ marginTop: 6 }}>Deep Analysis</AppText>
          <AppText size={11} color={theme.colors.textSecondary} style={{ marginTop: 2 }}>Core concepts & findings</AppText>
        </PressableScale>""",
    ws_content,
    flags=re.DOTALL
)

# Replace Flashcards with Compare Perspectives
ws_content = re.sub(
    r"<Pressable\s+onPress=\{\(\) => \{\s*navigation\.navigate\('Slides',.*?\}\}\s*style=\{.*?<AppText size=\{13\} weight=\"bold\" style=\{\{ marginTop: 6 \}\}>Flashcards</AppText>\s*<AppText size=\{11\} color=\{theme\.colors\.textSecondary\} style=\{\{ marginTop: 2 \}\}>Interactive recall deck</AppText>\s*</Pressable>",
    """<Pressable
          onPress={() => void send('Compare the different perspectives, viewpoints, and methodologies presented across these documents.')}
          style={({ pressed }) => [
            styles.promptCard,
            { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
            pressed && { opacity: 0.8 },
          ]}>
          <View style={[styles.promptBadge, { backgroundColor: theme.dark ? 'rgba(255, 255, 255, 0.06)' : '#8B5CF618' }]}>
            <Icon name="lightning-bolt" size={10} color="#8B5CF6" />
            <AppText size={9} weight="bold" color="#8B5CF6">Compare</AppText>
          </View>
          <Icon name="compare-horizontal" size={20} color="#8B5CF6" style={{ marginTop: 4 }} />
          <AppText size={13} weight="bold" style={{ marginTop: 6 }}>Compare Perspectives</AppText>
          <AppText size={11} color={theme.colors.textSecondary} style={{ marginTop: 2 }}>Contrast viewpoints & ideas</AppText>
        </Pressable>""",
    ws_content,
    flags=re.DOTALL
)

# Remove quickStudioShelf completely
ws_content = re.sub(
    r"\{\/\* Modern Studio Quick Action Shelf \*\/}.*?<\/View>\s*<\/View>\s*<View style=\{\[styles\.inputBar",
    r"<View style={[styles.inputBar",
    ws_content,
    flags=re.DOTALL
)
# Alternative pattern if regex didn't match
if "styles.quickStudioShelf" in ws_content:
    ws_content = re.sub(
        r"\{\/\* Modern Studio Quick Action Shelf \*\/}.*?<\/ScrollView>\s*<\/View>",
        "",
        ws_content,
        flags=re.DOTALL
    )

# Clean up StudioActionsModal actions (remove summary, flashcards, quiz, mindmap)
# Replace with high-reliability document analysis actions
old_actions_block = """        actions={[

          {

            key: 'summary',

            icon: 'text-box-search-outline',

            iconColor: theme.colors.primary,

            iconBg: `${theme.colors.primary}18`,

            label: 'Executive Summary',

            description: 'Synthesize all workspace documents into structured insights',

            onPress: () => {

              setShowStudioSheet(false);

              void send('Summarize all documents in this workspace with core takeaways and main themes.');

            },

          },

          {

            key: 'flashcards',

            icon: 'cards-outline',

            iconColor: '#8B5CF6',

            iconBg: '#8B5CF618',

            label: 'Study Flashcards',

            description: 'Animated 3D card deck with flip reveal & mastery tracking',

            onPress: () => {

              setShowStudioSheet(false);

              navigation.navigate('Slides', {

                topic: `Flashcards: ${name}`,

                workspaceId,

                flashcardMode: true,

              });

            },

          },

          {

            key: 'quiz',

            icon: 'help-circle-outline',

            iconColor: '#F59E0B',

            iconBg: '#F59E0B18',

            label: 'Test Prep Practice Quiz',

            description: 'Multiple-choice exam questions with answers and explanations',

            onPress: () => {

              setShowStudioSheet(false);

              void send('Generate a 4-question test prep quiz with multiple choice options (A, B, C, D), correct answers, and explanations based on the uploaded workspace documents.');

            },

          },

          {

            key: 'mindmap',

            icon: 'sitemap-outline',

            iconColor: '#06B6D4',

            iconBg: '#06B6D418',

            label: 'Visual Concept Mind Map',

            description: 'Hierarchical Mermaid knowledge graph linking key ideas',

            onPress: () => {

              setShowStudioSheet(false);

              void send('Generate a hierarchical Mermaid mind map (graph TD) connecting all key concepts and subtopics from the workspace documents.');

            },

          },"""

new_actions_block = """        actions={[

          {

            key: 'analysis',

            icon: 'text-box-search-outline',

            iconColor: theme.colors.primary,

            iconBg: `${theme.colors.primary}18`,

            label: 'Deep Analysis',

            description: 'In-depth analysis of core concepts and topics in your documents',

            onPress: () => {

              setShowStudioSheet(false);

              void send('Provide an in-depth analysis of the core concepts, topics, and structures across these documents.');

            },

          },

          {

            key: 'actions',

            icon: 'checkbox-marked-circle-outline',

            iconColor: '#10B981',

            iconBg: '#10B98118',

            label: 'Action Items & Priorities',

            description: 'Extract actionable tasks, deadlines, and next steps',

            onPress: () => {

              setShowStudioSheet(false);

              void send('Extract all key action items, tasks, and implementation priorities from these documents.');

            },

          },

          {

            key: 'compare',

            icon: 'compare-horizontal',

            iconColor: '#8B5CF6',

            iconBg: '#8B5CF618',

            label: 'Compare Perspectives',

            description: 'Contrast differing viewpoints, frameworks, and methodologies',

            onPress: () => {

              setShowStudioSheet(false);

              void send('Compare the different perspectives, viewpoints, and methodologies presented across these documents.');

            },

          },"""

if old_actions_block in ws_content:
    ws_content = ws_content.replace(old_actions_block, new_actions_block)
    print("Replaced actions in StudioActionsModal in WorkspaceChatScreen.tsx!")
else:
    print("Warning: old_actions_block not exact match, using regex")
    ws_content = re.sub(
        r"actions=\{\[\s*\{\s*key: 'summary'.*?key: 'mindmap'.*?onPress: \(\) => \{\s*setShowStudioSheet\(false\);\s*void send\('Generate a hierarchical Mermaid mind map.*?'\);\s*\},?\s*\},?",
        new_actions_block + "\n",
        ws_content,
        flags=re.DOTALL
    )

with open(ws_chat_path, "w", encoding="utf-8") as f:
    f.write(ws_content)
print("Finished updating WorkspaceChatScreen.tsx!")

