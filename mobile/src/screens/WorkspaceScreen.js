import React, { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme';
import SourcesTab from './SourcesTab';
import ChatTab from './ChatTab';
import StudyTab from './StudyTab';
import GraphTab from './GraphTab';

export default function WorkspaceScreen({ notebook, onBack }) {
  const { colors, isDark, toggleTheme } = useTheme();
  const initialCount = notebook?.sources?.length ?? notebook?.source_count ?? 0;
  const [activeTab, setActiveTab] = useState(initialCount > 0 ? 'chat' : 'sources');
  const [sourceCount, setSourceCount] = useState(initialCount);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]}>
      {/* Workspace Header */}
      <View style={[styles.header, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
        <TouchableOpacity onPress={onBack} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>
            {notebook.title}
          </Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            {sourceCount} tài liệu nguồn
          </Text>
        </View>
        <TouchableOpacity
          onPress={toggleTheme}
          style={[styles.themeBtn, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
        >
          <Ionicons name={isDark ? 'sunny' : 'moon'} size={17} color={isDark ? '#fbbf24' : colors.textSecondary} />
        </TouchableOpacity>
      </View>

      {/* Active Tab Content */}
      <View style={{ flex: 1 }}>
        {activeTab === 'sources' && (
          <SourcesTab notebookId={notebook.id} onSourcesCountChange={setSourceCount} />
        )}
        {activeTab === 'chat' && <ChatTab notebookId={notebook.id} />}
        {activeTab === 'study' && <StudyTab notebookId={notebook.id} />}
        {activeTab === 'graph' && <GraphTab notebookId={notebook.id} />}
      </View>

      {/* Bottom Tab Bar */}
      <View style={[styles.tabBar, { backgroundColor: colors.surface, borderTopColor: colors.border }]}>
        {[
          { key: 'sources', label: `Tài liệu`, icon: 'folder-open' },
          { key: 'chat', label: 'Chat AI', icon: 'chatbubbles' },
          { key: 'study', label: 'Ôn tập', icon: 'school' },
          { key: 'graph', label: 'Đồ thị', icon: 'git-network' },
        ].map((tab) => {
          const active = activeTab === tab.key;
          const activeColor = tab.key === 'graph' ? colors.accent : colors.primary;
          return (
            <TouchableOpacity
              key={tab.key}
              onPress={() => setActiveTab(tab.key)}
              style={styles.tabItem}
            >
              <Ionicons
                name={active ? tab.icon : `${tab.icon}-outline`}
                size={22}
                color={active ? activeColor : colors.textMuted}
              />
              <Text
                style={[
                  styles.tabLabel,
                  { color: active ? activeColor : colors.textMuted, fontWeight: active ? '700' : '500' },
                ]}
              >
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  backBtn: { padding: 6 },
  title: { fontSize: 16, fontWeight: '700' },
  subtitle: { fontSize: 12 },
  themeBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    paddingTop: 8,
    paddingBottom: 6,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  tabLabel: { fontSize: 11 },
});
