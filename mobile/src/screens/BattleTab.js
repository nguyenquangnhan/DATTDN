import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme';
import {
  createBattleRoom,
  getBattleRoom,
  joinBattleRoom,
  startBattleRoom,
  submitBattleAnswer,
} from '../api';

export default function BattleTab({ myNotebooks = [] }) {
  const { colors } = useTheme();
  const [joinPin, setJoinPin] = useState('');
  const [room, setRoom] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!room?.room_code || room.phase === 'finished') return;
    const timer = setInterval(async () => {
      try {
        const latest = await getBattleRoom(room.room_code);
        setRoom(latest);
      } catch {}
    }, 1000);
    return () => clearInterval(timer);
  }, [room?.room_code, room?.phase]);

  const handleCreate = async (notebookId) => {
    setBusy(true);
    try {
      const data = await createBattleRoom(notebookId, 5);
      setRoom(data);
    } catch (err) {
      Alert.alert('Lỗi tạo phòng', err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleJoin = async () => {
    if (joinPin.length < 6) return;
    setBusy(true);
    try {
      const data = await joinBattleRoom(joinPin);
      setRoom(data);
      setJoinPin('');
    } catch (err) {
      Alert.alert('Không tìm thấy phòng', err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleStart = async () => {
    if (!room) return;
    try {
      const data = await startBattleRoom(room.room_code);
      setRoom(data);
    } catch (err) {
      Alert.alert('Lỗi', err.message);
    }
  };

  const handleAnswer = async (optIdx) => {
    if (!room?.current_question || room.phase !== 'question' || room.current_question.my_answer !== null) return;
    try {
      const res = await submitBattleAnswer(room.room_code, room.current_question.index, optIdx);
      if (res.state) setRoom(res.state);
    } catch (err) {
      Alert.alert('Lỗi', err.message);
    }
  };

  if (room) {
    const q = room.current_question;
    return (
      <ScrollView contentContainerStyle={styles.body}>
        <View style={styles.rowBetween}>
          <TouchableOpacity
            onPress={async () => {
              await Clipboard.setStringAsync(room.room_code);
              Alert.alert('Đã chép mã PIN', room.room_code);
            }}
            style={[styles.pinPill, { backgroundColor: colors.accentSoft, borderColor: colors.accent }]}
          >
            <Text style={{ color: colors.accent, fontWeight: '800', fontSize: 14 }}>
              PIN: {room.room_code}
            </Text>
            <Ionicons name="copy-outline" size={14} color={colors.accent} />
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setRoom(null)} style={{ padding: 6 }}>
            <Text style={{ color: colors.danger, fontWeight: '700' }}>Thoát phòng</Text>
          </TouchableOpacity>
        </View>

        {room.phase === 'waiting' && (
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, alignItems: 'center' }]}>
            <Ionicons name="people" size={38} color={colors.accent} />
            <Text style={[styles.title, { color: colors.text }]}>
              Phòng chờ ({room.leaderboard.length} người chơi)
            </Text>
            {room.leaderboard.map((p) => (
              <Text key={p.user_id} style={{ color: colors.textSecondary, fontSize: 14 }}>
                {p.is_host ? '👑 ' : '🎮 '}
                {p.name}
              </Text>
            ))}
            {room.is_host ? (
              <TouchableOpacity
                onPress={handleStart}
                style={[styles.primaryBtn, { backgroundColor: colors.primary, marginTop: 10 }]}
              >
                <Text style={styles.btnText}>Bắt đầu trận đấu!</Text>
              </TouchableOpacity>
            ) : (
              <Text style={{ color: colors.warning, fontSize: 13, marginTop: 8 }}>
                Đang chờ chủ phòng bấm bắt đầu...
              </Text>
            )}
          </View>
        )}

        {room.phase === 'countdown' && (
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, alignItems: 'center', paddingVertical: 40 }]}>
            <Text style={{ color: colors.textSecondary, fontSize: 14 }}>CHUẨN BỊ</Text>
            <Text style={{ color: colors.primary, fontSize: 64, fontWeight: '900' }}>
              {Math.ceil(room.seconds_left)}
            </Text>
          </View>
        )}

        {(room.phase === 'question' || room.phase === 'reveal') && q && (
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={styles.rowBetween}>
              <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 12 }}>
                Câu {q.index + 1}/{q.total}
              </Text>
              <Text style={{ color: colors.warning, fontWeight: '800', fontSize: 14 }}>
                ⏱ {Math.ceil(room.seconds_left)}s
              </Text>
            </View>
            <Text style={[styles.title, { color: colors.text, marginVertical: 6 }]}>{q.question}</Text>
            {q.options.map((opt, idx) => {
              const isMine = q.my_answer === idx;
              const isCorrect = room.phase === 'reveal' && q.correct_index === idx;
              let bg = colors.surfaceAlt;
              let border = colors.border;
              if (room.phase === 'question' && isMine) {
                bg = colors.primary;
                border = colors.primary;
              } else if (room.phase === 'reveal' && isCorrect) {
                bg = colors.successSoft;
                border = colors.success;
              } else if (room.phase === 'reveal' && isMine && !isCorrect) {
                bg = colors.dangerSoft;
                border = colors.danger;
              }
              return (
                <TouchableOpacity
                  key={idx}
                  disabled={room.phase !== 'question' || q.my_answer !== null}
                  onPress={() => handleAnswer(idx)}
                  style={[styles.optBtn, { backgroundColor: bg, borderColor: border }]}
                >
                  <Text
                    style={{
                      color: room.phase === 'question' && isMine ? '#fff' : colors.text,
                      fontWeight: isMine || isCorrect ? '700' : '500',
                      fontSize: 14,
                    }}
                  >
                    {['A', 'B', 'C', 'D'][idx]}. {opt}
                  </Text>
                </TouchableOpacity>
              );
            })}
            {room.phase === 'reveal' && q.explanation ? (
              <Text style={{ color: colors.primary, fontSize: 12, marginTop: 6, lineHeight: 18 }}>
                Giải thích: {q.explanation}
              </Text>
            ) : null}
          </View>
        )}

        {room.phase === 'finished' && (
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, alignItems: 'center' }]}>
            <Ionicons name="trophy" size={44} color="#fbbf24" />
            <Text style={[styles.title, { color: colors.text }]}>Bảng vàng kết quả!</Text>
            {room.leaderboard.map((p, idx) => (
              <View
                key={p.user_id}
                style={[styles.rankRow, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
              >
                <Text style={{ color: colors.text, fontWeight: '700' }}>
                  {idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`} {p.name}
                </Text>
                <Text style={{ color: colors.primary, fontWeight: '800' }}>{p.score}đ</Text>
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.body}>
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[styles.title, { color: colors.text }]}>Vào phòng bằng mã PIN 6 số</Text>
        <TextInput
          value={joinPin}
          onChangeText={(t) => setJoinPin(t.replace(/\D/g, '').slice(0, 6))}
          placeholder="Nhập 6 số (VD: 849201)"
          placeholderTextColor={colors.textMuted}
          keyboardType="number-pad"
          maxLength={6}
          style={[styles.pinInput, { backgroundColor: colors.inputBg, borderColor: colors.borderStrong, color: colors.text }]}
        />
        <TouchableOpacity
          onPress={handleJoin}
          disabled={busy || joinPin.length < 6}
          style={[styles.primaryBtn, { backgroundColor: colors.primary, alignItems: 'center', opacity: joinPin.length < 6 ? 0.5 : 1 }]}
        >
          {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Tham gia phòng</Text>}
        </TouchableOpacity>
      </View>

      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[styles.title, { color: colors.text }]}>Tạo phòng Đấu trí từ Notebook</Text>
        <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
          Chọn 1 notebook có sẵn tài liệu để tạo phòng thi đấu mã PIN 6 số:
        </Text>
        {myNotebooks.length === 0 ? (
          <Text style={{ color: colors.textMuted, fontSize: 13 }}>Chưa có notebook nào.</Text>
        ) : (
          myNotebooks.map((nb) => (
            <TouchableOpacity
              key={nb.id}
              disabled={busy}
              onPress={() => handleCreate(nb.id)}
              style={[styles.rankRow, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
            >
              <Text style={{ color: colors.text, fontWeight: '600', flex: 1 }} numberOfLines={1}>
                {nb.title}
              </Text>
              <Text style={{ color: colors.accent, fontWeight: '700', fontSize: 12 }}>Tạo phòng</Text>
            </TouchableOpacity>
          ))
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  body: { padding: 14, gap: 12, paddingBottom: 32 },
  card: { padding: 16, borderRadius: 16, borderWidth: 1, gap: 10 },
  title: { fontSize: 16, fontWeight: '700' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pinPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
  },
  pinInput: {
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 12,
    textAlign: 'center',
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: 6,
  },
  primaryBtn: { paddingVertical: 13, paddingHorizontal: 20, borderRadius: 12 },
  btnText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  optBtn: { padding: 13, borderRadius: 12, borderWidth: 1 },
  rankRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    gap: 8,
  },
});
