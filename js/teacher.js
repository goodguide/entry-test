(function () {
    const $ = function (id) {
        return document.getElementById(id);
    };
    let pw = sessionStorage.getItem('ee_pw') || '';
    let rows = [];
    let grader = null;
    let timer = null;

    async function login() {
        pw = $('in-pw').value || pw;
        $('pw-msg').textContent = '확인 중...';
        try {
            const r = await EE.rpc('ee_teacher_list', { pw: pw });
            if (!r.ok) {
                $('pw-msg').textContent = r.error || '비밀번호가 틀렸습니다.';
                sessionStorage.removeItem('ee_pw');
                return;
            }
            sessionStorage.setItem('ee_pw', pw);
            $('pw').classList.add('hidden');
            $('main').classList.remove('hidden');
            setRows(r.rows);
            startAuto();
        } catch (e) {
            $('pw-msg').textContent = '서버에 연결할 수 없습니다. (' + e.message + ')';
        }
    }
    $('btn-login').addEventListener('click', login);
    $('in-pw').addEventListener('keydown', function (e) {
        if (e.key === 'Enter') login();
    });
    if (pw) {
        $('in-pw').value = pw;
        login();
    }

    async function refresh() {
        try {
            const r = await EE.rpc('ee_teacher_list', { pw: pw });
            if (r.ok) setRows(r.rows);
        } catch (e) {}
    }
    function startAuto() {
        clearInterval(timer);
        if ($('auto').checked) timer = setInterval(refresh, 15000);
    }
    $('auto').addEventListener('change', startAuto);
    $('btn-refresh').addEventListener('click', refresh);

    function setRows(r) {
        rows = r || [];
        fillFilter('f-grade', rows.map(function (x) { return x.grade; }), '학년');
        fillFilter('f-class', rows.filter(function (x) { return !$('f-grade').value || String(x.grade) === $('f-grade').value; }).map(function (x) { return x.class; }), '반');
        render();
    }
    function fillFilter(id, values, unit) {
        const sel = $(id);
        const cur = sel.value;
        const uniq = Array.from(new Set(values)).sort(function (a, b) { return a - b; });
        sel.innerHTML = '<option value="">전체</option>' + uniq.map(function (v) { return '<option value="' + v + '">' + v + unit + '</option>'; }).join('');
        if (uniq.map(String).indexOf(cur) >= 0) sel.value = cur;
    }
    $('f-grade').addEventListener('change', function () { setRows(rows); });
    $('f-class').addEventListener('change', render);

    function filtered() {
        const g = $('f-grade').value, c = $('f-class').value;
        return rows.filter(function (x) {
            return (!g || String(x.grade) === g) && (!c || String(x.class) === c);
        });
    }

    function status(x) {
        if (x.locked) return { t: '부정행위', c: 'b-cheat' };
        if (x.p1_submitted_at && x.p2_submitted_at) return { t: '제출 완료', c: 'b-done' };
        if (x.p1_submitted_at) return { t: '1번만 제출', c: 'b-p1' };
        if (x.p2_submitted_at) return { t: '2번만 제출', c: 'b-p1' };
        if (x.started_at) return { t: '응시 중', c: 'b-ing' };
        return { t: '미응시', c: 'b-none' };
    }

    function render() {
        const list = filtered();
        const cnt = { all: list.length, done: 0, cheat: 0, ing: 0 };
        $('tbody').innerHTML = list
            .map(function (x) {
                const s = status(x);
                if (s.c === 'b-done') cnt.done++;
                if (s.c === 'b-cheat') cnt.cheat++;
                if (s.c === 'b-ing' || s.c === 'b-p1') cnt.ing++;
                const total = x.score1 != null && x.score2 != null ? x.score1 + x.score2 : '';
                const lvl = function (n) {
                    const d = x.grade_detail && x.grade_detail['p' + n];
                    return d ? '<div class="detail">' + EE.esc(d.level) + '</div>' : '';
                };
                return (
                    '<tr>' +
                    '<td>' + x.grade + '</td><td>' + x.class + '</td><td>' + x.num + '</td><td>' + EE.esc(x.name) + '</td>' +
                    '<td><span class="badge ' + s.c + '">' + s.t + '</span>' + (x.locked && x.lock_reason ? '<div class="detail">' + EE.esc(x.lock_reason) + '<br>' + EE.fmtTime(x.locked_at) + '</div>' : '') + '</td>' +
                    '<td>' + EE.fmtTime(x.p1_submitted_at) + '</td><td>' + EE.fmtTime(x.p2_submitted_at) + '</td>' +
                    '<td>' + x.p1_count + ' / ' + x.p2_count + '</td>' +
                    '<td class="score">' + (x.score1 != null ? x.score1 : '') + lvl(1) + '</td>' +
                    '<td class="score">' + (x.score2 != null ? x.score2 : '') + lvl(2) + '</td>' +
                    '<td class="score">' + total + '</td>' +
                    '<td><button class="btn" data-view="' + x.id + '"' + (x.project ? '' : ' disabled') + '>보기</button></td>' +
                    '<td>' + (x.locked ? '<button class="btn" data-unlock="' + x.id + '">잠금 해제</button> ' : '') + '<button class="btn danger" data-del="' + x.id + '">삭제</button></td>' +
                    '</tr>'
                );
            })
            .join('');
        if (!list.length) $('tbody').innerHTML = '<tr><td colspan="13" style="padding:30px;color:#888">아직 응시한 학생이 없습니다.</td></tr>';
        $('summary').textContent =
            '표시된 학생 ' + cnt.all + '명 · 제출 완료 ' + cnt.done + '명 · 응시 중/일부 제출 ' + cnt.ing + '명 · 부정행위 ' + cnt.cheat + '명 · 마지막 새로고침 ' + EE.fmtTime(new Date());
    }

    $('tbody').addEventListener('click', async function (e) {
        const b = e.target.closest('button');
        if (!b) return;
        const id = Number(b.dataset.view || b.dataset.unlock || b.dataset.del);
        const x = rows.find(function (r) { return r.id === id; });
        if (!x) return;
        if (b.dataset.view) openModal(x);
        if (b.dataset.unlock) {
            if (!confirm(x.grade + '학년 ' + x.class + '반 ' + x.num + '번 ' + x.name + ' 학생의 잠금을 풀까요?\n지금까지 제출한 코드는 그대로 남고, 학생이 다시 들어와 이어서 풀 수 있습니다.')) return;
            await EE.rpc('ee_teacher_unlock', { pw: pw, p_id: id });
            refresh();
        }
        if (b.dataset.del) {
            if (!confirm(x.grade + '학년 ' + x.class + '반 ' + x.num + '번 ' + x.name + ' 학생의 기록을 완전히 삭제할까요?\n제출한 코드와 점수가 모두 지워지며 되돌릴 수 없습니다.')) return;
            await EE.rpc('ee_teacher_delete', { pw: pw, p_id: id });
            refresh();
        }
    });

    /* ---------- 코드 보기 ---------- */
    let current = null;
    function openModal(x) {
        current = x;
        $('m-title').textContent = x.grade + '학년 ' + x.class + '반 ' + x.num + '번 ' + x.name;
        const part = function (n) {
            const d = x.grade_detail && x.grade_detail['p' + n];
            let h = '<div><h4>' + n + '번 문제' + (x['score' + n] != null ? ' · ' + x['score' + n] + '점 (' + EE.esc(d ? d.level : '') + ')' : '') + '</h4>';
            h += '<div class="detail">제출 시각: ' + (EE.fmtTime(x['p' + n + '_submitted_at']) || '제출 안 함') + '</div>';
            h += '<pre>' + EE.esc(EE.codeToText(x.project, n) || '(코드 없음)') + '</pre>';
            if (d) {
                if (d.run) h += '<div class="detail">실행 결과: 말한 값 <b>' + EE.esc(d.run.said == null ? '(없음)' : d.run.said) + '</b> (정답 ' + d.run.expected + ')' + (d.run.error ? ' · 오류: ' + EE.esc(d.run.error) : '') + '</div>';
                if (d.checks && d.checks.length)
                    h += '<ul class="detail">' + d.checks.map(function (c) { return '<li class="' + (c.ok ? 'ok' : 'no') + '">' + (c.ok ? '✔ ' : '✘ ') + EE.esc(c.name) + '</li>'; }).join('') + '</ul>';
            }
            return h + '</div>';
        };
        $('m-body').innerHTML = part(1) + part(2);
        $('modal').classList.remove('hidden');
    }
    $('m-close').addEventListener('click', function () {
        $('modal').classList.add('hidden');
    });

    let entryLoaded = false;
    $('m-entry').addEventListener('click', async function () {
        if (!current || !current.project) return;
        $('modal').classList.add('hidden');
        $('viewer').classList.remove('hidden');
        $('v-title').textContent = current.grade + '학년 ' + current.class + '반 ' + current.num + '번 ' + current.name + ' (보기 전용, 바꿔도 저장되지 않음)';
        if (!entryLoaded) {
            $('v-entry').innerHTML = '<p style="padding:20px">엔트리를 불러오는 중...</p>';
            await EE.loadEntryLibs();
            $('v-entry').innerHTML = '';
            Entry.creationChangedEvent = new Entry.Event(window);
            Entry.init($('v-entry'), EE.entryInitOptions());
            entryLoaded = true;
        }
        Entry.clearProject && Entry.clearProject();
        Entry.loadProject(JSON.parse(JSON.stringify(current.project)));
        viewScene(1);
    });
    function viewScene(n) {
        try {
            const sc = Entry.scene.getSceneById(n === 1 ? EE.IDS.scene1 : EE.IDS.scene2);
            if (sc) Entry.scene.selectScene(sc);
            const o = Entry.container.getObject(n === 1 ? EE.IDS.obj1 : EE.IDS.obj2);
            if (o) Entry.container.selectObject(o.id);
            EE.showVarsOf(n === 1 ? EE.IDS.obj1 : EE.IDS.obj2);
        } catch (e) {}
    }
    $('v-s1').addEventListener('click', function () { viewScene(1); });
    $('v-s2').addEventListener('click', function () { viewScene(2); });
    $('v-close').addEventListener('click', function () {
        try { if (Entry.engine && Entry.engine.state !== 'stop') Entry.engine.toggleStop(); } catch (e) {}
        $('viewer').classList.add('hidden');
    });

    async function loadGrader() {
        if (grader) return grader;
        const c = await EE.rpc('ee_teacher_config', { pw: pw });
        if (!c.ok || !c.grader) throw new Error('채점기를 불러오지 못했습니다.');
        grader = new Function('EE', c.grader)(EE);
        return grader;
    }

    /* ---------- 정답보기 ---------- */
    function studentLabel(x) {
        return x.grade + '학년 ' + x.class + '반 ' + x.num + '번 ' + x.name;
    }
    function renderAnswer() {
        const id = Number($('a-student').value);
        const x = rows.find(function (r) { return r.id === id; });
        const A = (grader && grader.answers) || {};
        let h = '';
        [1, 2].forEach(function (n) {
            if (n === 2) h += '<div class="ans-sep"></div>';
            const d = x && x.grade_detail && x.grade_detail['p' + n];
            let info = '';
            if (x) {
                info = '<div class="detail">제출 시각: ' + (EE.fmtTime(x['p' + n + '_submitted_at']) || '제출 안 함') +
                    (x['score' + n] != null ? ' · 점수 ' + x['score' + n] + '점 (' + EE.esc(d ? d.level : '') + ')' : ' · 아직 채점 안 함') + '</div>';
                if (d && d.run) info += '<div class="detail">실행 결과: 말한 값 <b>' + EE.esc(d.run.said == null ? '(없음)' : d.run.said) + '</b> (정답 ' + d.run.expected + ')' + (d.run.error ? ' · 오류: ' + EE.esc(d.run.error) : '') + '</div>';
                if (d && d.checks && d.checks.length)
                    info += '<ul class="detail">' + d.checks.map(function (c) { return '<li class="' + (c.ok ? 'ok' : 'no') + '">' + (c.ok ? '✔ ' : '✘ ') + EE.esc(c.name) + '</li>'; }).join('') + '</ul>';
            }
            const code = x ? (x.project ? EE.codeToText(x.project, n) : '(제출한 코드 없음)') : '(위에서 학생을 고르세요)';
            h += '<div class="ans-col"><h4>' + n + '번 · 학생 코드' + (x ? ' (' + EE.esc(studentLabel(x)) + ')' : '') + '</h4><pre>' + EE.esc(code) + '</pre>' + info + '</div>';
            h += '<div class="ans-col"><h4>' + n + '번 · 정답 코드</h4><pre class="answer">' + EE.esc(A[n] || '(정답을 불러오지 못함)') + '</pre></div>';
        });
        $('a-body').innerHTML = h;
    }
    $('btn-answer').addEventListener('click', async function () {
        try {
            await loadGrader();
        } catch (e) {
            alert(e.message);
            return;
        }
        const list = filtered();
        const cur = $('a-student').value;
        $('a-student').innerHTML = '<option value="">학생 선택</option>' + list.map(function (x) {
            return '<option value="' + x.id + '">' + EE.esc(studentLabel(x)) + '</option>';
        }).join('');
        if (list.some(function (x) { return String(x.id) === cur; })) $('a-student').value = cur;
        else if (list.length) $('a-student').value = String(list[0].id);
        renderAnswer();
        $('answer').classList.remove('hidden');
    });
    $('a-student').addEventListener('change', renderAnswer);
    $('a-close').addEventListener('click', function () {
        $('answer').classList.add('hidden');
    });

    /* ---------- 채점 ---------- */
    $('btn-grade').addEventListener('click', async function () {
        const btn = this;
        btn.disabled = true;
        btn.textContent = '채점 중...';
        try {
            await loadGrader();
            await refresh();
            const items = rows.map(function (x) {
                const g = grader(x);
                return { id: x.id, score1: g.score1, score2: g.score2, detail: g.detail };
            });
            for (let i = 0; i < items.length; i += 40) {
                await EE.rpc('ee_teacher_save_scores', { pw: pw, items: items.slice(i, i + 40) });
            }
            await refresh();
            alert('채점이 끝났습니다. (' + items.length + '명)');
        } catch (e) {
            alert('채점 실패: ' + e.message);
        }
        btn.disabled = false;
        btn.textContent = '채점';
    });

    /* ---------- 스프레드시트 ---------- */
    const HEAD = ['학년', '반', '번호', '이름', '상태', '1번 제출 시각', '2번 제출 시각', '1번 제출 횟수', '2번 제출 횟수', '1번 점수', '1번 평가', '2번 점수', '2번 평가', '합계', '부정행위 사유', '1번 코드', '2번 코드'];
    function toRow(x) {
        const d = x.grade_detail || {};
        let c1 = '', c2 = '';
        try { c1 = x.project ? EE.codeToText(x.project, 1) : ''; } catch (e) { c1 = '(코드를 읽지 못함)'; }
        try { c2 = x.project ? EE.codeToText(x.project, 2) : ''; } catch (e) { c2 = '(코드를 읽지 못함)'; }
        return [
            x.grade, x.class, x.num, x.name, status(x).t,
            EE.fmtTime(x.p1_submitted_at), EE.fmtTime(x.p2_submitted_at), x.p1_count, x.p2_count,
            x.score1 != null ? x.score1 : '', d.p1 ? d.p1.level : '',
            x.score2 != null ? x.score2 : '', d.p2 ? d.p2.level : '',
            x.score1 != null && x.score2 != null ? x.score1 + x.score2 : '',
            x.locked ? (x.lock_reason || '') + ' ' + EE.fmtTime(x.locked_at) : '',
            c1, c2,
        ];
    }
    function fileStamp() {
        const d = new Date();
        const p = function (v) { return String(v).padStart(2, '0'); };
        return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '_' + p(d.getHours()) + p(d.getMinutes());
    }
    /* 파일 이름: 학년-반(오늘날짜), 예) 2-3(2026-11-29). 여러 반이면 2-전체(…) */
    function exportName(list) {
        const d = new Date();
        const p = function (v) { return String(v).padStart(2, '0'); };
        const date = d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
        const grades = Array.from(new Set(list.map(function (x) { return x.grade; })));
        const classes = Array.from(new Set(list.map(function (x) { return x.class; })));
        const g = grades.length === 1 ? grades[0] : ($('f-grade').value || '전체');
        const c = grades.length === 1 && classes.length === 1 ? classes[0] : '전체';
        return g + '-' + c + '(' + date + ')';
    }
    function download(blob, name) {
        if (window.navigator && window.navigator.msSaveOrOpenBlob) return window.navigator.msSaveOrOpenBlob(blob, name);
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = name;
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 4000);
    }
    function loadXlsx() {
        if (window.XLSX) return Promise.resolve();
        return new Promise(function (res, rej) {
            const s = document.createElement('script');
            s.src = 'lib/xlsx/xlsx.full.min.js';
            s.onload = function () { window.XLSX ? res() : rej(new Error('엑셀 도구 없음')); };
            s.onerror = function () { rej(new Error('엑셀 도구를 불러오지 못했습니다.')); };
            document.head.appendChild(s);
        });
    }
    function csvBlob(list) {
        const esc = function (v) {
            v = v === null || v === undefined ? '' : String(v);
            return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
        };
        const text = [HEAD].concat(list.map(toRow)).map(function (r) { return r.map(esc).join(','); }).join('\r\n');
        return new Blob(['\ufeff' + text], { type: 'text/csv;charset=utf-8' });
    }
    async function refreshQuiet() {
        try { await refresh(); } catch (e) {}
    }

    $('btn-excel').addEventListener('click', async function () {
        const btn = this;
        btn.disabled = true;
        btn.textContent = '만드는 중...';
        await refreshQuiet();
        const list = filtered();
        try {
            await loadXlsx();
            const wb = XLSX.utils.book_new();
            const groups = {};
            list.forEach(function (x) {
                const k = x.grade + '학년 ' + x.class + '반';
                (groups[k] = groups[k] || []).push(x);
            });
            const widths = [5, 4, 5, 9, 10, 19, 19, 6, 6, 6, 12, 6, 12, 6, 24, 60, 60].map(function (w) { return { wch: w }; });
            const addSheet = function (name, rowsOf) {
                const ws = XLSX.utils.aoa_to_sheet([HEAD].concat(rowsOf.map(toRow)));
                ws['!cols'] = widths;
                XLSX.utils.book_append_sheet(wb, ws, name.slice(0, 31));
            };
            Object.keys(groups).sort(function (a, b) { return a.localeCompare(b, 'ko', { numeric: true }); }).forEach(function (k) { addSheet(k, groups[k]); });
            if (Object.keys(groups).length !== 1) addSheet('전체', list);
            const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
            download(new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), exportName(list) + '.xlsx');
            note('엑셀 파일(반별 시트)을 내려받았습니다. 브라우저의 다운로드 목록을 확인하세요.');
        } catch (e) {
            // 엑셀 도구를 못 쓰면 CSV로 저장 (엑셀, 구글 시트 모두 한글 그대로 열림)
            download(csvBlob(list), exportName(list) + '.csv');
            note('CSV 파일로 내려받았습니다. 엑셀이나 구글 시트에서 열 수 있습니다. (' + e.message + ')');
        }
        btn.disabled = false;
        btn.textContent = '엑셀로 저장';
    });

    $('btn-copy').addEventListener('click', async function () {
        await refreshQuiet();
        const list = filtered();
        const cell = function (v) {
            v = v === null || v === undefined ? '' : String(v);
            return /[\t\n"]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
        };
        const tsv = [HEAD].concat(list.map(toRow)).map(function (r) { return r.map(cell).join('\t'); }).join('\n');
        try {
            await navigator.clipboard.writeText(tsv);
        } catch (e) {
            const ta = document.createElement('textarea');
            ta.value = tsv;
            document.body.appendChild(ta);
            ta.select();
            document.execCommand('copy');
            ta.remove();
        }
        note('결과 ' + list.length + '명을 복사했습니다. 구글 시트(sheets.new)를 열고 A1 칸을 클릭한 뒤 Ctrl+V로 붙여 넣으세요.');
        window.open('https://sheets.new', '_blank');
    });

    function note(text) {
        const el = $('summary');
        el.innerHTML = '<b style="color:#1565c0">' + EE.esc(text) + '</b>';
    }
})();
