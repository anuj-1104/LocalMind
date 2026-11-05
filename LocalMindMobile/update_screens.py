import re

# 1. Update HomeScreen.tsx
with open(r'LocalMindMobile/src/screens/HomeScreen.tsx', 'r', encoding='utf-8') as f:
    home_content = f.read()

if "BrandEmblem" not in home_content:
    home_content = home_content.replace(
        "import LinearGradient from 'react-native-linear-gradient';",
        "import LinearGradient from 'react-native-linear-gradient';\nimport { BrandEmblem } from '../components/BrandEmblem';"
    )

home_content = re.sub(
    r'<Image\s+source=\{require\(\'\.\./assets/app_logo\.png\'\)\}[^>]+/>',
    r'<BrandEmblem size={28} />',
    home_content
)

old_empty_card = """            <AppText size={12} color={theme.colors.textSecondary} align="center" style={{ marginTop: 2 }}>
              Upload PDFs or notes to generate Audio Overviews and grounded AI responses.
            </AppText>
          </Card>"""

new_empty_card = """            <AppText size={12} color={theme.colors.textSecondary} align="center" style={{ marginTop: 2 }}>
              Upload PDFs or notes to generate Audio Overviews and grounded AI responses.
            </AppText>
            <PressableScale
              onPress={() => nav.navigate('Files' as never)}
              style={[
                styles.emptyActionBtn,
                {
                  backgroundColor: theme.colors.primary,
                },
              ]}>
              <Icon name="plus" size={15} color={theme.colors.onPrimary} />
              <AppText size={12} weight="bold" color={theme.colors.onPrimary} style={{ marginLeft: 4 }}>
                Add First Source
              </AppText>
            </PressableScale>
          </Card>"""

# Normalize CRLF/LF for replacement
home_content = home_content.replace(old_empty_card.replace('\r\n', '\n'), new_empty_card)
home_content = home_content.replace(old_empty_card.replace('\n', '\r\n'), new_empty_card)

if "emptyActionBtn:" not in home_content:
    home_content = home_content.replace(
        "emptySourcesCard: {",
        """emptyActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: radius.pill,
    marginTop: 12,
  },
  emptySourcesCard: {"""
    )

with open(r'LocalMindMobile/src/screens/HomeScreen.tsx', 'w', encoding='utf-8') as f:
    f.write(home_content)

print("HomeScreen updated successfully.")

# 2. Update ChatScreen.tsx - replace raster logo in header
with open(r'LocalMindMobile/src/screens/ChatScreen.tsx', 'r', encoding='utf-8') as f:
    chat_content = f.read()

if "BrandEmblem" not in chat_content:
    chat_content = chat_content.replace(
        "import { AppText } from '../components/AppText';",
        "import { AppText } from '../components/AppText';\nimport { BrandEmblem } from '../components/BrandEmblem';"
    )

chat_content = re.sub(
    r'<Image\s+source=\{require\(\'\.\./assets/app_logo\.png\'\)\}[^>]+/>',
    r'<BrandEmblem size={28} />',
    chat_content
)

with open(r'LocalMindMobile/src/screens/ChatScreen.tsx', 'w', encoding='utf-8') as f:
    f.write(chat_content)

print("ChatScreen updated successfully.")

# 3. Update WelcomeScreen.tsx and OnboardingScreen.tsx to replace any remaining raster logo
with open(r'LocalMindMobile/src/screens/WelcomeScreen.tsx', 'r', encoding='utf-8') as f:
    welcome_content = f.read()

if "BrandEmblem" not in welcome_content:
    welcome_content = welcome_content.replace(
        "import { AppText } from '../components/AppText';",
        "import { AppText } from '../components/AppText';\nimport { BrandEmblem } from '../components/BrandEmblem';"
    )

welcome_content = re.sub(
    r'<Image\s+source=\{require\(\'\.\./assets/app_logo\.png\'\)\}[^>]+/>',
    r'<Icon name="brain" size={isCompact ? 44 : 54} color={theme.dark ? "#FFFFFF" : "#FFFFFF"} />',
    welcome_content
)

with open(r'LocalMindMobile/src/screens/WelcomeScreen.tsx', 'w', encoding='utf-8') as f:
    f.write(welcome_content)

print("WelcomeScreen updated successfully.")

with open(r'LocalMindMobile/src/screens/OnboardingScreen.tsx', 'r', encoding='utf-8') as f:
    onboard_content = f.read()

onboard_content = re.sub(
    r'<Image\s+source=\{require\(\'\.\./assets/app_logo\.png\'\)\}[^>]+/>',
    r'<Icon name="brain" size={20} color={theme.dark ? "#A5B4FC" : "#4F46E5"} />',
    onboard_content
)

with open(r'LocalMindMobile/src/screens/OnboardingScreen.tsx', 'w', encoding='utf-8') as f:
    f.write(onboard_content)

print("OnboardingScreen updated successfully.")

# 4. Update AdminScreen.tsx - add top app bar with Back button
with open(r'LocalMindMobile/src/screens/AdminScreen.tsx', 'r', encoding='utf-8') as f:
    admin_content = f.read()

if "useNavigation" not in admin_content:
    admin_content = admin_content.replace(
        "import {StyleSheet, View} from 'react-native';",
        "import {Pressable, StyleSheet, View} from 'react-native';\nimport {useNavigation} from '@react-navigation/native';"
    )
    admin_content = admin_content.replace(
        "export const AdminScreen: React.FC = () => {",
        "export const AdminScreen: React.FC = () => {\n  const navigation = useNavigation();"
    )
    header_bar = """    <Screen scroll contentContainerStyle={styles.container}>
      <View style={styles.topHeaderBar}>
        <Pressable
          onPress={() => navigation.goBack()}
          hitSlop={10}
          style={styles.backBtn}
          accessibilityRole="button"
          accessibilityLabel="Go back">
          <Icon name="arrow-left" size={20} color={theme.colors.textPrimary} />
        </Pressable>
        <AppText variant="subtitle" weight="bold" color={theme.colors.textPrimary} style={{marginLeft: 12}}>
          Admin & Diagnostics
        </AppText>
      </View>"""
    admin_content = admin_content.replace(
        "    <Screen scroll contentContainerStyle={styles.container}>",
        header_bar
    )
    admin_styles = """  topHeaderBar: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(150,150,150,0.2)',
  },
  container: {"""
    admin_content = admin_content.replace("  container: {", admin_styles)

with open(r'LocalMindMobile/src/screens/AdminScreen.tsx', 'w', encoding='utf-8') as f:
    f.write(admin_content)

print("AdminScreen updated successfully.")

