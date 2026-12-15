// 收听统计：热力图与周报。数据来自本地记录的每天每小时收听时长（lib.hours）和每天的播放次数（lib.days），不向外发送。

import { h, songRow, fmtDuration, makeSeg } from './dom.js';
import * as library from './library.js';
import * as player from './player.js';

const WEEKS = 16;                                  // 热力图显示的周数
const LEVELS = [1, 15 * 60, 45 * 60, 90 * 60];     // 每天收听秒数的分档：达到第 n 个值为第 n 档
const WEEKDAYS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];

let weekOffset = 0;   // 周报显示的周：0 本周，1 上周
let picked = '';      // 热力图中选中的日期

const daySeconds = (l, key) => (l.hours[key] ? l.hours[key].reduce((a, b) => a + b, 0) : 0);
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
/** 所在周的周一。 */
const mondayOf = (d) => addDays(d, -((d.getDay() + 6) % 7));
const levelOf = (sec) => LEVELS.filter((x) => sec >= x).length;

/** 热力图：每列一周（周一在上），最右一列为本周；点击某天在下方显示日期和时长。 */
function heatmap(l) {
    const box = h('div', 'stm-heat');
    const today = new Date();
    const start = addDays(mondayOf(today), -7 * (WEEKS - 1));
    const months = h('div', 'stm-heat-months');
    const grid = h('div', 'stm-heat-grid');
    const note = h('div', 'stm-heat-note');
    const todayKey = library.dayKey(today);
    if (!picked) picked = todayKey;
    const show = (d, key) => { note.textContent = `${d.getMonth() + 1} 月 ${d.getDate()} 日 ${WEEKDAYS[(d.getDay() + 6) % 7]} · ${fmtDuration(daySeconds(l, key))}`; };
    let lastMonth = -1;
    for (let w = 0; w < WEEKS; w++) {
        const first = addDays(start, w * 7);
        const label = h('span', 'stm-heat-month');
        if (first.getMonth() !== lastMonth && first.getDate() <= 7) { label.textContent = `${first.getMonth() + 1}月`; lastMonth = first.getMonth(); }
        months.appendChild(label);
        for (let i = 0; i < 7; i++) {
            const d = addDays(first, i);
            const key = library.dayKey(d);
            const cell = h('button', 'stm-heat-cell');
            cell.type = 'button';
            if (d > today) { cell.classList.add('stm-heat-future'); cell.disabled = true; }
            else {
                cell.dataset.level = String(levelOf(daySeconds(l, key)));
                cell.setAttribute('aria-label', `${d.getMonth() + 1} 月 ${d.getDate()} 日`);
                if (key === picked) { cell.classList.add('stm-on'); show(d, key); }
                cell.addEventListener('click', () => {
                    picked = key;
                    for (const x of grid.querySelectorAll('.stm-on')) x.classList.remove('stm-on');
                    cell.classList.add('stm-on');
                    show(d, key);
                });
            }
            grid.appendChild(cell);
        }
    }
    const legend = h('div', 'stm-heat-legend');
    legend.appendChild(h('span', '', '少'));
    for (let i = 0; i <= LEVELS.length; i++) { const c = h('span', 'stm-heat-cell'); c.dataset.level = String(i); legend.appendChild(c); }
    legend.appendChild(h('span', '', '多'));
    const foot = h('div', 'stm-heat-foot');
    foot.append(note, legend);
    box.append(months, grid, foot);
    return box;
}

function line(label, value) {
    const row = h('div', 'stm-stat-line');
    row.append(h('span', 'stm-stat-label', label), h('span', 'stm-stat-value', value));
    return row;
}

/** 周报：某一周（周一至周日）的时长、天数、每日分布、常听时段和播放最多的歌曲。 */
function weekReport(l, offset) {
    const box = h('div', 'stm-week');
    const monday = addDays(mondayOf(new Date()), -7 * offset);
    const keys = Array.from({ length: 7 }, (x, i) => library.dayKey(addDays(monday, i)));
    const perDay = keys.map((k) => daySeconds(l, k));
    const total = perDay.reduce((a, b) => a + b, 0);
    const prev = Array.from({ length: 7 }, (x, i) => daySeconds(l, library.dayKey(addDays(monday, i - 7)))).reduce((a, b) => a + b, 0);
    const end = addDays(monday, 6);
    box.appendChild(h('div', 'stm-set-desc', `${monday.getMonth() + 1} 月 ${monday.getDate()} 日 – ${end.getMonth() + 1} 月 ${end.getDate()} 日`));

    let change = '前一周无记录';
    if (prev > 0) { const p = Math.round((total - prev) / prev * 100); change = p === 0 ? '与前一周持平' : `较前一周 ${p > 0 ? '+' : ''}${p}%`; }
    box.appendChild(line('收听时长', `${fmtDuration(total)}（${change}）`));
    box.appendChild(line('收听天数', `${perDay.filter((x) => x >= 60).length} 天`));
    if (total > 0) {
        const top = perDay.indexOf(Math.max(...perDay));
        box.appendChild(line('时长最长的一天', `${WEEKDAYS[top]}，${fmtDuration(perDay[top])}`));
        const hours = new Array(24).fill(0);
        for (const k of keys) if (l.hours[k]) l.hours[k].forEach((v, i) => { hours[i] += v; });
        const peak = hours.indexOf(Math.max(...hours));
        box.appendChild(line('收听最多的时段', `${peak}–${peak + 1} 时`));
    }

    const bars = h('div', 'stm-week-bars');
    const max = Math.max(1, ...perDay);
    perDay.forEach((sec, i) => {
        const col = h('div', 'stm-week-col');
        const bar = h('div', 'stm-week-bar');
        bar.style.setProperty('--v', String(sec / max));
        bar.title = fmtDuration(sec);
        const track = h('div', 'stm-week-track');
        track.appendChild(bar);
        col.append(track, h('span', 'stm-week-day', WEEKDAYS[i].slice(1)));
        bars.appendChild(col);
    });
    box.appendChild(bars);

    const counts = new Map();
    for (const k of keys) for (const [key, n] of Object.entries(l.days[k] || {})) counts.set(key, (counts.get(key) || 0) + n);
    const top = [...counts.entries()].map(([key, n]) => ({ track: l.tracks[key], n })).filter((x) => x.track).sort((a, b) => b.n - a.n).slice(0, 5);
    box.appendChild(h('div', 'stm-set-title stm-week-top', '播放最多的歌曲'));
    const rows = h('div', 'stm-list');
    if (!top.length) rows.appendChild(h('div', 'stm-hint', '该周没有按日期的播放记录。此项自 0.4.4 起记录。'));
    const tracks = top.map((x) => x.track);
    top.forEach((x, i) => {
        const { row, main } = songRow({ ...x.track, artist: `${x.track.artist} · ${x.n} 次` }, i, []);
        main.addEventListener('click', () => { player.playAll(tracks, i); });
        rows.appendChild(row);
    });
    box.appendChild(rows);
    return box;
}

/** 收听统计页。 */
export function renderStats(box) {
    const l = library.lib();
    box.replaceChildren();
    const bar = h('div', 'stm-sec-bar');
    bar.appendChild(h('div', 'stm-sec-title', '收听统计'));
    const heatCard = h('div', 'stm-card stm-stat-card');
    heatCard.append(h('div', 'stm-set-title', '收听热力图'), h('div', 'stm-set-desc', `最近 ${WEEKS} 周，每格一天，颜色越深收听越久。`), heatmap(l));
    const weekCard = h('div', 'stm-card stm-stat-card');
    const holder = h('div');
    const fill = () => holder.replaceChildren(weekReport(l, weekOffset));
    const seg = makeSeg([{ value: 0, label: '本周' }, { value: 1, label: '上周' }], weekOffset, (v) => { weekOffset = v; fill(); });
    fill();
    weekCard.append(h('div', 'stm-set-title', '周报'), seg, holder);
    box.append(bar, heatCard, weekCard);
}
