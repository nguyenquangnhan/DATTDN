import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme';
import { getNotebookGraph } from '../api';

function buildGraphHtml(graphData, isDark) {
  const safeData = JSON.stringify(graphData).replace(/</g, '\\u003c');
  const bg = isDark ? '#0b1120' : '#f8fafc';
  const labelColor = isDark ? '#e2e8f0' : '#1e293b';
  const linkColor = isDark ? 'rgba(148,163,184,0.35)' : 'rgba(100,116,139,0.35)';
  const cardBg = isDark ? 'rgba(17,24,39,0.94)' : 'rgba(255,255,255,0.95)';
  const cardBorder = isDark ? '#334155' : '#cbd5e1';

  return `<!DOCTYPE html>
<html>
<head>
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no"/>
<style>
  html, body { margin:0; padding:0; width:100%; height:100%; overflow:hidden; background:${bg}; font-family: -apple-system, BlinkMacSystemFont, sans-serif; }
  canvas { display:block; width:100%; height:100%; touch-action:none; }
  #info {
    position:fixed; left:12px; right:12px; bottom:12px;
    background:${cardBg}; border:1px solid ${cardBorder}; color:${labelColor};
    border-radius:14px; padding:12px 14px; display:none; box-shadow:0 8px 24px rgba(0,0,0,0.25);
  }
  #info h4 { margin:0 0 4px 0; font-size:14px; }
  #info p { margin:0; font-size:12px; opacity:0.8; line-height:1.4; }
</style>
</head>
<body>
<canvas id="c"></canvas>
<div id="info"><h4 id="iTitle"></h4><p id="iDesc"></p></div>
<script>
const raw = ${safeData};
const COLORS = {
  Person:'#818cf8', Organization:'#fbbf24', Location:'#34d399',
  Concept:'#60a5fa', Event:'#f87171', Date:'#a78bfa',
  Technology:'#22d3ee', Product:'#fb923c', Document:'#94a3b8'
};
const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
let W = window.innerWidth, H = window.innerHeight;
function resize(){
  const dpr = window.devicePixelRatio || 1;
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = W * dpr; canvas.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
resize();
window.addEventListener('resize', resize);

const nodes = (raw.nodes || []).map((n, i) => ({
  ...n,
  x: W/2 + (Math.cos(i * 2.399) * Math.min(W, H) * 0.28),
  y: H/2 + (Math.sin(i * 2.399) * Math.min(W, H) * 0.28),
  vx: 0, vy: 0
}));
const nodeById = Object.fromEntries(nodes.map(n => [n.id, n]));
const edges = (raw.edges || []).filter(e => nodeById[e.source] && nodeById[e.target]);

let panX = 0, panY = 0, scale = 1;
let dragging = false, lastX = 0, lastY = 0, selected = null;

function step() {
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const a = nodes[i], b = nodes[j];
      let dx = b.x - a.x, dy = b.y - a.y;
      let dist = Math.hypot(dx, dy) || 1;
      let force = 1600 / (dist * dist);
      let fx = (dx / dist) * force, fy = (dy / dist) * force;
      a.vx -= fx; a.vy -= fy; b.vx += fx; b.vy += fy;
    }
  }
  for (const e of edges) {
    const a = nodeById[e.source], b = nodeById[e.target];
    let dx = b.x - a.x, dy = b.y - a.y;
    let dist = Math.hypot(dx, dy) || 1;
    let force = (dist - 100) * 0.015;
    let fx = (dx / dist) * force, fy = (dy / dist) * force;
    a.vx += fx; a.vy += fy; b.vx -= fx; b.vy -= fy;
  }
  for (const n of nodes) {
    n.vx += (W/2 - n.x) * 0.002;
    n.vy += (H/2 - n.y) * 0.002;
    n.vx *= 0.85; n.vy *= 0.85;
    n.x += n.vx; n.y += n.vy;
  }
}

function draw() {
  ctx.clearRect(0, 0, W, H);
  ctx.save();
  ctx.translate(W/2 + panX, H/2 + panY);
  ctx.scale(scale, scale);
  ctx.translate(-W/2, -H/2);

  ctx.strokeStyle = '${linkColor}';
  ctx.lineWidth = 1.2 / scale;
  for (const e of edges) {
    const a = nodeById[e.source], b = nodeById[e.target];
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }

  for (const n of nodes) {
    const col = COLORS[n.type] || '#64748b';
    const r = selected && selected.id === n.id ? 9 : 6;
    ctx.beginPath(); ctx.arc(n.x, n.y, r + 4, 0, Math.PI*2); ctx.fillStyle = col + '33'; ctx.fill();
    ctx.beginPath(); ctx.arc(n.x, n.y, r, 0, Math.PI*2); ctx.fillStyle = col; ctx.fill();
    ctx.font = (11 / Math.max(scale, 0.7)) + 'px sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    ctx.fillStyle = '${labelColor}';
    ctx.fillText(n.name || '', n.x, n.y + r + 4);
  }
  ctx.restore();
}

let ticks = 0;
function loop() {
  if (ticks < 140) { step(); ticks++; }
  draw();
  requestAnimationFrame(loop);
}
loop();

function screenToWorld(sx, sy) {
  return {
    x: (sx - W/2 - panX) / scale + W/2,
    y: (sy - H/2 - panY) / scale + H/2
  };
}

let pinchDist = null;
canvas.addEventListener('touchstart', (e) => {
  if (e.touches.length === 1) {
    dragging = true;
    lastX = e.touches[0].clientX; lastY = e.touches[0].clientY;
    const pt = screenToWorld(lastX, lastY);
    const hit = nodes.find(n => Math.hypot(n.x - pt.x, n.y - pt.y) < 18 / scale);
    selected = hit || null;
    const info = document.getElementById('info');
    if (hit) {
      document.getElementById('iTitle').textContent = hit.name + ' (' + (hit.type || 'Entity') + ')';
      document.getElementById('iDesc').textContent = hit.description || 'Thực thể được trích xuất từ tài liệu.';
      info.style.display = 'block';
    } else {
      info.style.display = 'none';
    }
  } else if (e.touches.length === 2) {
    dragging = false;
    pinchDist = Math.hypot(
      e.touches[0].clientX - e.touches[1].clientX,
      e.touches[0].clientY - e.touches[1].clientY
    );
  }
});
canvas.addEventListener('touchmove', (e) => {
  if (e.touches.length === 1 && dragging) {
    panX += e.touches[0].clientX - lastX;
    panY += e.touches[0].clientY - lastY;
    lastX = e.touches[0].clientX; lastY = e.touches[0].clientY;
  } else if (e.touches.length === 2 && pinchDist) {
    const d = Math.hypot(
      e.touches[0].clientX - e.touches[1].clientX,
      e.touches[0].clientY - e.touches[1].clientY
    );
    scale = Math.max(0.4, Math.min(3.5, scale * (d / pinchDist)));
    pinchDist = d;
  }
});
canvas.addEventListener('touchend', () => { dragging = false; pinchDist = null; });
</script>
</body>
</html>`;
}

export default function GraphTab({ notebookId }) {
  const { colors, isDark } = useTheme();
  const [graphData, setGraphData] = useState({ nodes: [], edges: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadGraph = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await getNotebookGraph(notebookId);
      setGraphData({
        nodes: data?.nodes || [],
        edges: data?.edges || [],
      });
    } catch (err) {
      setError(err.message || 'Không thể tải đồ thị tri thức');
    } finally {
      setLoading(false);
    }
  }, [notebookId]);

  useEffect(() => {
    loadGraph();
  }, [loadGraph]);

  const html = useMemo(() => buildGraphHtml(graphData, isDark), [graphData, isDark]);

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <View style={[styles.toolbar, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
        <Text style={[styles.stats, { color: colors.textSecondary }]}>
          {graphData.nodes.length} thực thể · {graphData.edges.length} quan hệ
        </Text>
        <TouchableOpacity onPress={loadGraph} style={styles.refreshBtn}>
          <Ionicons name="refresh" size={16} color={colors.primary} />
          <Text style={[styles.refreshText, { color: colors.primary }]}>Tải lại</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.accent} />
          <Text style={[styles.loadingText, { color: colors.textSecondary }]}>
            Đang dựng đồ thị tri thức...
          </Text>
        </View>
      ) : error ? (
        <View style={styles.center}>
          <Text style={{ color: colors.danger, marginBottom: 10 }}>{error}</Text>
          <TouchableOpacity onPress={loadGraph} style={[styles.retryBtn, { backgroundColor: colors.primary }]}>
            <Text style={{ color: '#fff', fontWeight: '700' }}>Thử lại</Text>
          </TouchableOpacity>
        </View>
      ) : graphData.nodes.length === 0 ? (
        <View style={styles.center}>
          <Ionicons name="git-network-outline" size={42} color={colors.textMuted} />
          <Text style={[styles.emptyTitle, { color: colors.text }]}>Chưa có dữ liệu đồ thị</Text>
          <Text style={[styles.emptySub, { color: colors.textSecondary }]}>
            Hãy tải tài liệu lên ở tab Tài liệu để AI trích xuất thực thể và quan hệ.
          </Text>
        </View>
      ) : (
        <WebView
          originWhitelist={['*']}
          source={{ html }}
          style={{ flex: 1, backgroundColor: colors.bg }}
          scrollEnabled={false}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  stats: { fontSize: 12, fontWeight: '600' },
  refreshBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  refreshText: { fontSize: 12, fontWeight: '700' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  loadingText: { fontSize: 13, marginTop: 10 },
  retryBtn: { paddingHorizontal: 18, paddingVertical: 10, borderRadius: 10 },
  emptyTitle: { fontSize: 15, fontWeight: '700', marginTop: 12 },
  emptySub: { fontSize: 13, textAlign: 'center', marginTop: 6, lineHeight: 19 },
});
