import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme';
import {
  generateNotebookQuiz,
  generateNotebookSummary,
  getNotebookQuiz,
  getNotebookSummary,
} from '../api';

export default function StudyTab({ notebookId }) {
  const { colors } = useTheme();
  const [subTab, setSubTab] = useState('summary'); // 'summary' | 'quiz'
  const [summary, setSummary] = useState(null);
  const [loadingSummary, setLoadingSummary] = useState(false);

  const [quiz, setQuiz] = useState(null);
  const [loadingQuiz, setLoadingQuiz] = useState(false);
  const [answers, setAnswers] = useState({});
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    getNotebookSummary(notebookId)
      .then((res) => {
        if (res?.tldr) setSummary(res);
      })
      .catch(() => {});
    getNotebookQuiz(notebookId)
      .then((res) => {
        if (res?.questions?.length) setQuiz(res);
      })
      .catch(() => {});
  }, [notebookId]);

  const handleGenSummary = async (force = false) => {
    setLoadingSummary(true);
    try {
      const data = await generateNotebookSummary(notebookId, force);
      setSummary(data);
    } catch (err) {
      Alert.alert('Lỗi', err.message || 'Không thể sinh tóm tắt');
    } finally {
      setLoadingSummary(false);
    }
  };

  const handleGenQuiz = async (force = false) => {
    setLoadingQuiz(true);
    try {
      const data = await generateNotebookQuiz(notebookId, 5, force);
      setQuiz(data);
      setAnswers({});
      setSubmitted(false);
    } catch (err) {
      Alert.alert('Lỗi', err.message || 'Không thể sinh trắc nghiệm');
    } finally {
      setLoadingQuiz(false);
    }
  };

  const score = quiz
    ? quiz.questions.reduce((acc, q, idx) => acc + (answers[idx] === q.correct_index ? 1 : 0), 0)
    : 0;

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <View style={[styles.subBar, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
        {[
          { key: 'summary', label: 'Tóm tắt đa tầng' },
          { key: 'quiz', label: 'Trắc nghiệm AI' },
        ].map((t) => {
          const active = subTab === t.key;
          return (
            <TouchableOpacity
              key={t.key}
              onPress={() => setSubTab(t.key)}
              style={[
                styles.subBtn,
                active && { backgroundColor: colors.primarySoft, borderColor: colors.primary },
              ]}
            >
              <Text style={[styles.subText, { color: active ? colors.primary : colors.textSecondary }]}>
                {t.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <ScrollView contentContainerStyle={styles.body}>
        {subTab === 'summary' ? (
          loadingSummary ? (
            <View style={styles.center}>
              <ActivityIndicator size="large" color={colors.primary} />
              <Text style={[styles.hint, { color: colors.textSecondary }]}>Đang tạo tóm tắt đa tầng...</Text>
            </View>
          ) : !summary ? (
            <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, alignItems: 'center' }]}>
              <Ionicons name="sparkles" size={34} color={colors.primary} />
              <Text style={[styles.title, { color: colors.text, marginTop: 10 }]}>Tóm tắt thông minh đa tầng</Text>
              <Text style={[styles.hint, { color: colors.textSecondary, textAlign: 'center', marginVertical: 8 }]}>
                Tạo tóm tắt TL;DR, luận điểm trọng tâm và thuật ngữ cốt lõi từ tài liệu.
              </Text>
              <TouchableOpacity
                onPress={() => handleGenSummary(false)}
                style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
              >
                <Text style={styles.primaryBtnText}>Tạo tóm tắt AI</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={{ gap: 12 }}>
              <View style={[styles.card, { backgroundColor: colors.primarySoft, borderColor: colors.primary }]}>
                <Text style={[styles.kicker, { color: colors.primary }]}>TÓM TẮT NHANH (TL;DR)</Text>
                <Text style={[styles.para, { color: colors.text }]}>{summary.tldr}</Text>
              </View>

              {(summary.key_takeaways || []).map((k, idx) => (
                <View key={idx} style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                  <Text style={[styles.itemTitle, { color: colors.text }]}>
                    {idx + 1}. {k.title}
                  </Text>
                  <Text style={[styles.para, { color: colors.textSecondary, marginTop: 4 }]}>{k.detail}</Text>
                  {k.page_ref ? (
                    <Text style={[styles.pageRef, { color: colors.primary }]}>{k.page_ref}</Text>
                  ) : null}
                </View>
              ))}

              <TouchableOpacity
                onPress={() => handleGenSummary(true)}
                style={[styles.outlineBtn, { borderColor: colors.borderStrong }]}
              >
                <Text style={{ color: colors.primary, fontWeight: '700' }}>Tạo lại tóm tắt</Text>
              </TouchableOpacity>
            </View>
          )
        ) : loadingQuiz ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={colors.accent} />
            <Text style={[styles.hint, { color: colors.textSecondary }]}>Đang tạo đề trắc nghiệm AI...</Text>
          </View>
        ) : !quiz ? (
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, alignItems: 'center' }]}>
            <Ionicons name="help-circle" size={34} color={colors.accent} />
            <Text style={[styles.title, { color: colors.text, marginTop: 10 }]}>Trắc nghiệm ôn tập AI</Text>
            <Text style={[styles.hint, { color: colors.textSecondary, textAlign: 'center', marginVertical: 8 }]}>
              Sinh 5 câu hỏi trắc nghiệm 4 đáp án kèm giải thích từ tài liệu.
            </Text>
            <TouchableOpacity
              onPress={() => handleGenQuiz(false)}
              style={[styles.primaryBtn, { backgroundColor: colors.accent }]}
            >
              <Text style={styles.primaryBtnText}>Sinh bộ trắc nghiệm</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={{ gap: 12 }}>
            {submitted && (
              <View style={[styles.card, { backgroundColor: colors.successSoft, borderColor: colors.success }]}>
                <Text style={{ color: colors.success, fontWeight: '800', fontSize: 15 }}>
                  Kết quả: {score} / {quiz.questions.length} câu đúng!
                </Text>
              </View>
            )}

            {quiz.questions.map((q, qIdx) => (
              <View key={qIdx} style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <Text style={[styles.itemTitle, { color: colors.text, marginBottom: 8 }]}>
                  Câu {qIdx + 1}: {q.question}
                </Text>
                {q.options.map((opt, oIdx) => {
                  const chosen = answers[qIdx] === oIdx;
                  const isCorrect = oIdx === q.correct_index;
                  let bg = colors.surfaceAlt;
                  let border = colors.border;
                  if (!submitted && chosen) {
                    bg = colors.primarySoft;
                    border = colors.primary;
                  } else if (submitted && isCorrect) {
                    bg = colors.successSoft;
                    border = colors.success;
                  } else if (submitted && chosen && !isCorrect) {
                    bg = colors.dangerSoft;
                    border = colors.danger;
                  }
                  return (
                    <TouchableOpacity
                      key={oIdx}
                      disabled={submitted}
                      onPress={() => setAnswers((prev) => ({ ...prev, [qIdx]: oIdx }))}
                      style={[styles.optBtn, { backgroundColor: bg, borderColor: border }]}
                    >
                      <Text style={{ color: colors.text, fontSize: 13 }}>
                        <Text style={{ fontWeight: '700' }}>{['A', 'B', 'C', 'D'][oIdx]}. </Text>
                        {opt}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
                {submitted && q.explanation ? (
                  <Text style={{ color: colors.primary, fontSize: 12, marginTop: 6, lineHeight: 18 }}>
                    Giải thích: {q.explanation}
                  </Text>
                ) : null}
              </View>
            ))}

            {!submitted ? (
              <TouchableOpacity
                onPress={() => setSubmitted(true)}
                style={[styles.primaryBtn, { backgroundColor: colors.primary, alignItems: 'center' }]}
              >
                <Text style={styles.primaryBtnText}>Nộp bài &amp; Chấm điểm</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                onPress={() => handleGenQuiz(true)}
                style={[styles.outlineBtn, { borderColor: colors.borderStrong }]}
              >
                <Text style={{ color: colors.accent, fontWeight: '700' }}>Tạo đề mới</Text>
              </TouchableOpacity>
            )}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  subBar: { flexDirection: 'row', gap: 8, padding: 10, borderBottomWidth: 1 },
  subBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  subText: { fontSize: 13, fontWeight: '700' },
  body: { padding: 14, paddingBottom: 30 },
  center: { alignItems: 'center', justifyContent: 'center', paddingVertical: 50, gap: 10 },
  card: { padding: 14, borderRadius: 16, borderWidth: 1 },
  title: { fontSize: 16, fontWeight: '700' },
  kicker: { fontSize: 11, fontWeight: '800', marginBottom: 4 },
  itemTitle: { fontSize: 14, fontWeight: '700' },
  para: { fontSize: 13, lineHeight: 20 },
  pageRef: { fontSize: 11, fontWeight: '700', marginTop: 6 },
  hint: { fontSize: 13 },
  primaryBtn: { paddingHorizontal: 20, paddingVertical: 12, borderRadius: 12, marginTop: 4 },
  primaryBtnText: { color: '#ffffff', fontWeight: '700', fontSize: 14 },
  outlineBtn: { paddingVertical: 12, borderRadius: 12, borderWidth: 1, alignItems: 'center' },
  optBtn: { padding: 11, borderRadius: 10, borderWidth: 1, marginBottom: 6 },
});
