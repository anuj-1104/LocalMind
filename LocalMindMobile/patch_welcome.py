import re

with open(r'LocalMindMobile/src/screens/WelcomeScreen.tsx', 'r', encoding='utf-8') as f:
    c = f.read()

# Replace the LinearGradient shield with BrandEmblem
old_pattern = r'<View style=\{\[styles\.logoShieldWrapper, isCompact && styles\.logoShieldWrapperCompact\]\}>[\s\S]*?</LinearGradient>\s*</View>'
new_code = '<View style={[styles.logoShieldWrapper, isCompact && styles.logoShieldWrapperCompact]}>\n              <BrandEmblem size={isCompact ? 56 : 68} glow />\n            </View>'

c = re.sub(old_pattern, new_code, c)

with open(r'LocalMindMobile/src/screens/WelcomeScreen.tsx', 'w', encoding='utf-8') as f:
    f.write(c)

print('WelcomeScreen emblem patched successfully.')

