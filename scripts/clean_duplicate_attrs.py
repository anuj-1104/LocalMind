# 1. CustomDrawerContent.tsx
p = r'LocalMindMobile/src/components/CustomDrawerContent.tsx'
with open(p, 'r', encoding='utf-8') as f:
    c = f.read()
c = c.replace(
    '          <Pressable\n            accessibilityRole="button"\n            accessibilityLabel="Close navigation drawer"\n            onPress={() => props.navigation.closeDrawer()}',
    '          <Pressable\n            onPress={() => props.navigation.closeDrawer()}'
)
with open(p, 'w', encoding='utf-8', newline='\r\n') as f:
    f.write(c)

# 2. FilesScreen.tsx
p = r'LocalMindMobile/src/screens/FilesScreen.tsx'
with open(p, 'r', encoding='utf-8') as f:
    c = f.read()
c = c.replace(
    '          <Pressable\n            accessibilityRole="button"\n            accessibilityLabel="Open navigation drawer"\n            onPress={() => appNav.openDrawer()}',
    '          <Pressable\n            onPress={() => appNav.openDrawer()}'
)
with open(p, 'w', encoding='utf-8', newline='\r\n') as f:
    f.write(c)

# 3. ProfileScreen.tsx
p = r'LocalMindMobile/src/screens/ProfileScreen.tsx'
with open(p, 'r', encoding='utf-8') as f:
    c = f.read()
c = c.replace(
    '        <Pressable\n          accessibilityRole="button"\n          accessibilityLabel="Go back"\n          onPress={() => {\n            if (nav.canGoBack()) {',
    '        <Pressable\n          onPress={() => {\n            if (nav.canGoBack()) {'
)
c = c.replace(
    '        <Pressable\n          accessibilityRole="button"\n          accessibilityLabel="Toggle theme mode"\n          onPress={() => {\n            const nextPref',
    '        <Pressable\n          onPress={() => {\n            const nextPref'
)
c = c.replace(
    '              <Pressable\n                accessibilityRole="button"\n                accessibilityLabel="Edit user name and avatar"\n                onPress={openEditModal}',
    '              <Pressable\n                onPress={openEditModal}'
)
with open(p, 'w', encoding='utf-8', newline='\r\n') as f:
    f.write(c)

# 4. WorkspacesScreen.tsx
p = r'LocalMindMobile/src/screens/WorkspacesScreen.tsx'
with open(p, 'r', encoding='utf-8') as f:
    c = f.read()
c = c.replace(
    '        <Pressable\n          accessibilityRole="button"\n          accessibilityLabel="Open navigation drawer"\n          onPress={() => appNav.openDrawer()}',
    '        <Pressable\n          onPress={() => appNav.openDrawer()}'
)
with open(p, 'w', encoding='utf-8', newline='\r\n') as f:
    f.write(c)

print('Duplicate accessibility attributes cleanly resolved!')

