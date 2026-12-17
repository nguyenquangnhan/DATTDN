import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme';
import { clearChatHistory, getChatHistory, sendChatSync } from '../api';

const SUGGESTED_PROMPTS = [
  'Tóm tắt các nội dung chính trong tài liệu',
  'Liệt kê các thông tin, mốc thời gian và số liệu quan trọng',
  'Những khái niệm hoặc chủ thể chính trong tài liệu là gì?',
];

export default function ChatTab({ notebookId }) {
  const { colors } = useTheme();
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [sending, setSending] = useState(false);
  const [copiedId, setCopiedId] = useState(null);
  const listRef = useRef(null);

  const loadHistory = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const history = await getChatHistory(notebookId);
      if (Array.isArray(history)) {
        setMessages(
          history.map((m, idx) => ({
            id: m.id || `hist-${idx}`,
            role: m.role,
            content: m.content,
            sources: m.sources_used || [],
          }))
        );
      }
    } catch (err) {
      console.error('Error loading chat history:', err);
    } finally {
      setLoadingHistory(false);
    }
  }, [notebookId]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const scrollToEnd = () => {
    setTimeout(() => {
      listRef.current?.scrollToEnd({ animated: true });
    }, 100);
  };

  const handleSend = async (textToSend) => {
    const q = (textToSend ?? input).trim();
    if (!q || sending) return;

    const userMsg = { id: `u-${Date.now()}`, role: 'user', content: q, sources: [] };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setSending(true);
    scrollToEnd();

    try {
      const res = await sendChatSync(notebookId, q);
      const botMsg = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: res.answer || 'Không có phản hồi.',
        sources: res.sources || [],
      };
      setMessages((prev) => [...prev, botMsg]);
      scrollToEnd();
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          content: `Xin lỗi, đã có lỗi xảy ra: ${err.message}`,
          sources: [],
        },
      ]);
      scrollToEnd();
    } finally {
      setSending(false);
    }
  };

  const handleClear = () => {
    Alert.alert('Xóa lịch sử chat', 'Xóa toàn bộ cuộc hội thoại trong notebook này?', [
      { text: 'Hủy', style: 'cancel' },
      {
        text: 'Xóa',
        style: 'destructive',
        onPress: async () => {
          try {
            await clearChatHistory(notebookId);
            setMessages([]);
          } catch (err) {
            Alert.alert('Lỗi', err.message || 'Không thể xóa lịch sử');
          }
        },
      },
    ]);
  };

  const handleCopy = async (text, id) => {
    await Clipboard.setStringAsync(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1600);
  };

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: colors.bg }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 92 : 0}
    >
      {/* Top toolbar */}
      {messages.length > 0 && (
        <View style={[styles.subBar, { borderBottomColor: colors.border, backgroundColor: colors.surface }]}>
          <Text style={[styles.subBarText, { color: colors.textSecondary }]}>
            Hybrid GraphRAG · Trích dẫn trang
          </Text>
          <TouchableOpacity onPress={handleClear} style={styles.clearBtn}>
            <Ionicons name="trash-outline" size={14} color={colors.danger} />
            <Text style={[styles.clearText, { color: colors.danger }]}>Xóa chat</Text>
          </TouchableOpacity>
        </View>
      )}

      {loadingHistory ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.listContent}
          onContentSizeChange={scrollToEnd}
          ListEmptyComponent={
            <View style={styles.emptyWrap}>
              <View style={[styles.emptyIcon, { backgroundColor: colors.primarySoft }]}>
                <Ionicons name="sparkles" size={30} color={colors.primary} />
              </View>
              <Text style={[styles.emptyTitle, { color: colors.text }]}>
                Hỏi đáp thông minh trên tài liệu
              </Text>
              <Text style={[styles.emptySub, { color: colors.textSecondary }]}>
                Chọn nhanh gợi ý bên dưới hoặc nhập câu hỏi của bạn.
              </Text>
              <View style={styles.promptsWrap}>
                {SUGGESTED_PROMPTS.map((p, idx) => (
                  <TouchableOpacity
                    key={idx}
                    onPress={() => handleSend(p)}
                    style={[
                      styles.promptChip,
                      { backgroundColor: colors.surface, borderColor: colors.borderStrong },
                    ]}
                  >
                    <Text style={[styles.promptText, { color: colors.text }]}>{p}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          }
          renderItem={({ item }) => {
            const isUser = item.role === 'user';
            return (
              <View style={[styles.msgRow, isUser ? styles.msgRowUser : styles.msgRowBot]}>
                <View
                  style={[
                    styles.bubble,
                    {
                      backgroundColor: isUser ? colors.userBubble : colors.botBubble,
                      borderColor: isUser ? 'transparent' : colors.border,
                    },
                  ]}
                >
                  <Text style={[styles.msgText, { color: isUser ? '#ffffff' : colors.text }]}>
                    {item.content}
                  </Text>

                  {!isUser && (
                    <TouchableOpacity
                      onPress={() => handleCopy(item.content, item.id)}
                      style={styles.copyRow}
                    >
                      <Ionicons
                        name={copiedId === item.id ? 'checkmark' : 'copy-outline'}
                        size={13}
                        color={copiedId === item.id ? colors.success : colors.textMuted}
                      />
                      <Text
                        style={[
                          styles.copyText,
                          { color: copiedId === item.id ? colors.success : colors.textMuted },
                        ]}
                      >
                        {copiedId === item.id ? 'Đã chép' : 'Sao chép'}
                      </Text>
                    </TouchableOpacity>
                  )}

                  {item.sources && item.sources.length > 0 && (
                    <View style={[styles.sourcesBox, { borderTopColor: colors.borderStrong }]}>
                      <Text style={[styles.sourcesLabel, { color: colors.textMuted }]}>
                        Nguồn trích dẫn:
                      </Text>
                      <View style={styles.sourcesChips}>
                        {item.sources.map((src, i) => (
                          <View
                            key={i}
                            style={[
                              styles.sourceChip,
                              { backgroundColor: colors.surface, borderColor: colors.borderStrong },
                            ]}
                          >
                            <Ionicons name="document-text-outline" size={11} color={colors.primary} />
                            <Text style={[styles.sourceChipText, { color: colors.text }]} numberOfLines={1}>
                              {src.source_name}
                              {src.page_number != null ? ` · Trang ${src.page_number}` : ''}
                            </Text>
                          </View>
                        ))}
                      </View>
                    </View>
                  )}
                </View>
              </View>
            );
          }}
          ListFooterComponent={
            sending ? (
              <View style={styles.thinkingRow}>
                <ActivityIndicator size="small" color={colors.primary} />
                <Text style={[styles.thinkingText, { color: colors.textSecondary }]}>
                  Đang tìm kiếm Hybrid GraphRAG &amp; suy luận...
                </Text>
              </View>
            ) : null
          }
        />
      )}

      {/* Input Bar */}
      <View style={[styles.inputBar, { backgroundColor: colors.surface, borderTopColor: colors.border }]}>
        <TextInput
          value={input}
          onChangeText={setInput}
          placeholder="Đặt câu hỏi về tài liệu..."
          placeholderTextColor={colors.textMuted}
          multiline
          maxLength={1000}
          style={[
            styles.input,
            { backgroundColor: colors.inputBg, borderColor: colors.borderStrong, color: colors.text },
          ]}
        />
        <TouchableOpacity
          onPress={() => handleSend()}
          disabled={sending || !input.trim()}
          style={[
            styles.sendBtn,
            { backgroundColor: colors.primary, opacity: sending || !input.trim() ? 0.5 : 1 },
          ]}
        >
          <Ionicons name="send" size={18} color="#ffffff" />
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  subBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  subBarText: { fontSize: 12 },
  clearBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  clearText: { fontSize: 12, fontWeight: '600' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  listContent: { padding: 14, gap: 12, flexGrow: 1 },
  emptyWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 30, paddingHorizontal: 12 },
  emptyIcon: {
    width: 60,
    height: 60,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  emptyTitle: { fontSize: 16, fontWeight: '700', textAlign: 'center' },
  emptySub: { fontSize: 13, textAlign: 'center', marginTop: 6 },
  promptsWrap: { width: '100%', gap: 8, marginTop: 18 },
  promptChip: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  promptText: { fontSize: 13 },
  msgRow: { flexDirection: 'row' },
  msgRowUser: { justifyContent: 'flex-end' },
  msgRowBot: { justifyContent: 'flex-start' },
  bubble: {
    maxWidth: '86%',
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderWidth: 1,
  },
  msgText: { fontSize: 14, lineHeight: 21 },
  copyRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 4, marginTop: 6 },
  copyText: { fontSize: 11 },
  sourcesBox: { marginTop: 8, paddingTop: 8, borderTopWidth: 1 },
  sourcesLabel: { fontSize: 11, fontWeight: '600', marginBottom: 6 },
  sourcesChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  sourceChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    maxWidth: '100%',
  },
  sourceChipText: { fontSize: 11, fontWeight: '500', flexShrink: 1 },
  thinkingRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8 },
  thinkingText: { fontSize: 13 },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    padding: 10,
    borderTopWidth: 1,
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
    maxHeight: 100,
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
