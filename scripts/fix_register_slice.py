p = r'LocalMindMobile/src/screens/RegisterScreen.tsx'
with open(p, 'r', encoding='utf-8') as f:
    lines = f.readlines()

new_block = [
    '            <Pressable\n',
    '              accessibilityRole="button"\n',
    '              accessibilityLabel={`Server status: ${connectionStatus}`}\n',
    "              onPress={() => navigation.navigate('ServerConnection')}\n",
    '              style={[\n',
    '                styles.serverBadge,\n',
    '                {\n',
    '                  backgroundColor: colors.surfaceVariant,\n',
    '                  borderColor: colors.outlineVariant,\n',
    '                },\n',
    '              ]}>\n',
]

lines[113:126] = new_block
with open(p, 'w', encoding='utf-8', newline='\r\n') as f:
    f.writelines(lines)
print('RegisterScreen cleanly updated by line slice!')

