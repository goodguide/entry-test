(function () {
    const $ = function (id) {
        return document.getElementById(id);
    };
    let pw = sessionStorage.getItem('ee_pw') || '';
    let rows = [];
    let grader = null;
    let timer = null;
    const picked = new Set(); // 선택한 학생 (여러 명 가능)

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
            exams = r.exams || [];
            idErrors = r.id_errors || [];
            setSets(r.sets);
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
        const r = await EE.rpc('ee_teacher_list', { pw: pw });
        if (!r.ok) throw new Error(r.error || '목록을 불러오지 못했습니다.');
        exams = r.exams || [];
        idErrors = r.id_errors || [];
        setSets(r.sets);
        setRows(r.rows);
    }
    /* 문제 유형 내용 (채점기와 미리보기에서 사용) */
    function setSets(v) {
        if (typeof v === 'string') {
            try { v = JSON.parse(v); } catch (e) { v = null; }
        }
        EE.SETS = v || {};
        try { localStorage.setItem('ee_preview_sets', JSON.stringify(EE.SETS)); } catch (e) {}
    }
    $('btn-preview').addEventListener('click', function () {
        const code = $('f-set').value;
        if (code && !EE.SETS[code]) {
            alert('이 문제 유형이 아직 서버에 없습니다. (update_sets.sql을 실행했는지 확인해 주세요)');
            return;
        }
        window.open('index.html#preview' + (code ? '=' + encodeURIComponent(code) : ''), '_blank');
    });
    async function autoRefresh() {
        try { await refresh(); } catch (e) {}
    }
    function startAuto() {
        clearInterval(timer);
        if ($('auto').checked) timer = setInterval(autoRefresh, 15000);
    }
    $('auto').addEventListener('change', startAuto);
    $('btn-refresh').addEventListener('click', async function () {
        const btn = this;
        btn.disabled = true;
        btn.textContent = '불러오는 중...';
        try {
            await refresh();
            btn.textContent = '✔ 새로고침 완료';
        } catch (e) {
            btn.textContent = '새로고침';
            alert('새로고침 실패: ' + e.message);
        }
        setTimeout(function () { btn.textContent = '새로고침'; btn.disabled = false; }, 1200);
    });

    const GRADE = 2;
    let exams = [];
    const EXAM_TEXT = { waiting: '시험 대기 중', running: '시험 중', ended: '시험 종료' };
    function setsText(odd, even) {
        if (!even || even === odd) return EE.setName(odd);
        return '홀수 ' + EE.setName(odd) + ' · 짝수 ' + EE.setName(even);
    }
    function examOf(c) {
        return exams.find(function (x) { return x.grade === GRADE && x.class === Number(c); }) || null;
    }
    function examState(c) {
        const e = examOf(c);
        return e ? e.state : 'waiting';
    }
    function renderExam() {
        const el = $('exam-state');
        if (!appliedClass) {
            el.textContent = '반을 고르고 조회하면 시험을 시작/종료할 수 있습니다';
            el.className = 'exam-state';
        } else {
            const st = examState(appliedClass);
            const e = examOf(appliedClass);
            el.textContent = appliedClass + '반: ' + EXAM_TEXT[st] + (st !== 'waiting' && e && e.set_code ? ' (' + setsText(e.set_code, e.set_even) + ')' : '');
            el.className = 'exam-state ' + st;
        }
        $('btn-exam-start').disabled = !appliedClass;
        $('btn-exam-end').disabled = !appliedClass;
    }
    async function examAction(action) {
        if (!appliedClass) {
            alert('먼저 반을 고르고 조회를 누르세요.');
            return;
        }
        const c = Number(appliedClass);
        const set = $('f-set').value;
        if (action === 'start' && !set) {
            alert('시험 시작 전에 "문제" 목록에서 연습문제 또는 유형 A, B, C 중 하나를 고르세요.');
            $('f-set').focus();
            return;
        }
        let even = $('f-set-even').value || null;
        if (even === set) even = null;
        const q = action === 'start'
            ? GRADE + '학년 ' + c + '반 시험을 시작할까요?\n' +
              (even ? '홀수 번호: ' + EE.setName(set) + '\n짝수 번호: ' + EE.setName(even) : '문제: ' + EE.setName(set)) +
              '\n\n대기 중인 학생들의 화면에 문제가 열립니다. 다른 유형으로 응시했던 기록은 그대로 남습니다.'
            : GRADE + '학년 ' + c + '반 시험을 종료할까요?\n제출 여부와 관계없이 모든 학생의 화면이 잠기고, 마지막으로 제출한 답안만 남습니다.';
        if (!confirm(q)) return;
        try {
            const r = await EE.rpc('ee_teacher_exam', { pw: pw, p_grade: GRADE, p_class: c, p_action: action, p_set: action === 'start' ? set : null, p_set_even: action === 'start' ? even : null });
            if (!r.ok) throw new Error(r.error || '실패');
            await refresh();
        } catch (e) {
            alert('처리하지 못했습니다: ' + e.message + '\n(update_sets.sql을 실행했는지 확인해 주세요)');
        }
    }
    $('btn-exam-start').addEventListener('click', function () { examAction('start'); });
    $('btn-exam-end').addEventListener('click', function () { examAction('end'); });
    let idErrors = []; // 인적사항 오류 (남의 번호나 이름으로 들어오려 한 기록)
    let appliedClass = ''; // '조회'를 눌렀을 때 정한 반
    let appliedType = ''; // '조회'를 눌렀을 때 정한 문제 유형 ('' 전체, 'none' 기본 문제)
    function setRows(r) {
        rows = (r || []).filter(function (x) { return x.grade === GRADE; });
        render();
    }
    $('btn-search').addEventListener('click', function () {
        appliedClass = $('f-class').value;
        appliedType = $('f-type').value;
        // 그 반이 이미 시험 중이면 그때 고른 유형을 보여 줌
        const e = appliedClass ? examOf(appliedClass) : null;
        const on = e && e.state !== 'waiting' && e.set_code;
        $('f-set').value = on ? e.set_code : '';
        $('f-set-even').value = on && e.set_even && e.set_even !== e.set_code ? e.set_even : '';
        picked.clear();
        render();
    });

    function filtered() {
        return rows.filter(function (x) {
            if (appliedClass && String(x.class) !== appliedClass) return false;
            if (appliedType === 'none') return !x.set_code;
            return !appliedType || x.set_code === appliedType;
        });
    }

    /* 부정행위 학생은 두 문제 모두 기본점수만 (총점 2점) */
    function scoresOf(x) {
        const d = x.grade_detail || {};
        if (x.locked) return { s1: EE.POINTS.blank, s2: EE.POINTS.blank, total: EE.POINTS.blank * 2, l1: '부정행위', l2: '부정행위' };
        const has = x.score1 != null && x.score2 != null;
        return {
            s1: x.score1 != null ? x.score1 : '', s2: x.score2 != null ? x.score2 : '',
            total: has ? x.score1 + x.score2 : '',
            l1: d.p1 ? d.p1.level : '', l2: d.p2 ? d.p2.level : '',
        };
    }

    function isPicked(x) {
        return picked.has(x.id);
    }
    function pickedRows() {
        return filtered().filter(function (x) { return picked.has(x.id); });
    }
    function allPicked() {
        const list = filtered();
        return list.length > 0 && list.every(function (x) { return picked.has(x.id); });
    }

    function status(x) {
        if (x.locked) return { t: '부정행위', c: 'b-cheat' };
        if (x.retake_at) {
            const last = [x.finished_at, x.p1_submitted_at, x.p2_submitted_at].filter(Boolean).sort().pop();
            if (!last || last < x.retake_at) return { t: '다시 응시 중', c: 'b-ing' };
            if (x.finished_at || (x.p1_submitted_at > x.retake_at && x.p2_submitted_at > x.retake_at)) return { t: '제출 완료', c: 'b-done' };
            return { t: '다시 응시 중', c: 'b-ing' };
        }
        if (x.finished_at) return { t: '제출 완료', c: 'b-done' };
        if (x.p1_submitted_at && x.p2_submitted_at) return { t: '제출 완료', c: 'b-done' };
        if (x.p1_submitted_at) return { t: '1번만 제출', c: 'b-p1' };
        if (x.p2_submitted_at) return { t: '2번만 제출', c: 'b-p1' };
        if (x.started_at) return { t: '응시 중', c: 'b-ing' };
        return { t: '미응시', c: 'b-none' };
    }

    /* 인적사항 오류 목록 */
    function renderIdErrors() {
        const box = $('id-errors');
        const list = idErrors.filter(function (e) { return e.grade === GRADE && (!appliedClass || String(e.class) === appliedClass); });
        box.classList.toggle('hidden', !list.length);
        if (!list.length) return (box.innerHTML = '');
        box.innerHTML = '<b>⚠ 인적사항 오류 ' + list.length + '건</b> <span class="detail">학생이 이미 다른 학생이 쓴 번호나 이름으로 들어오려 했습니다. 들어오지 못하게 막았습니다.</span>' +
            '<ul>' + list.map(function (e) {
                const why = e.kind === 'num'
                    ? e.num + '번은 이미 <b>' + EE.esc(e.other) + '</b> 학생이 응시함'
                    : '<b>' + EE.esc(e.name) + '</b> 이름은 이미 ' + EE.esc(e.other) + '번으로 응시함';
                return '<li>' + EE.fmtTime(e.at) + ' · ' + e.class + '반 ' + e.num + '번 <b>' + EE.esc(e.name) + '</b> 입력 → ' + why +
                    (e.kind === 'name' ? ' <button class="btn" data-iderr="allow" data-id="' + e.id + '" title="동명이인이면 이 번호로 응시할 수 있게 합니다">동명이인 허용</button>' : '') +
                    ' <button class="btn" data-iderr="dismiss" data-id="' + e.id + '">확인(목록에서 지우기)</button></li>';
            }).join('') + '</ul>';
    }
    $('id-errors').addEventListener('click', async function (e) {
        const b = e.target.closest('button[data-iderr]');
        if (!b) return;
        b.disabled = true;
        try {
            await EE.rpc('ee_teacher_id_error', { pw: pw, p_id: Number(b.dataset.id), p_action: b.dataset.iderr });
        } catch (err) {}
        await refreshQuiet();
    });

    function render() {
        renderExam();
        renderIdErrors();
        const list = filtered();
        const cnt = { all: list.length, done: 0, cheat: 0, ing: 0 };
        $('tbody').innerHTML = list
            .map(function (x) {
                const s = status(x);
                if (s.c === 'b-done') cnt.done++;
                if (s.c === 'b-cheat') cnt.cheat++;
                if (s.c === 'b-ing' || s.c === 'b-p1') cnt.ing++;
                const sc = scoresOf(x);
                const lvl = function (n) {
                    const l = sc['l' + n];
                    return l ? '<div class="detail">' + EE.esc(l) + '</div>' : '';
                };
                return (
                    '<tr' + (isPicked(x) ? ' class="picked"' : '') + '>' +
                    '<td class="pick" data-pick="' + x.id + '"><span class="vbox">' + (isPicked(x) ? '✔' : '') + '</span></td>' +
                    '<td>' + x.grade + '</td><td>' + x.class + '</td><td>' + x.num + '</td><td>' + EE.esc(x.name) + '</td>' +
                    '<td>' + (x.set_code === 'practice' ? '<span class="badge b-none">연습문제</span>' : EE.esc(EE.setName(x.set_code))) + '</td>' +
                    '<td><span class="badge ' + s.c + '">' + s.t + '</span>' + (x.locked && x.lock_reason ? '<div class="detail">' + EE.esc(x.lock_reason) + '<br>' + EE.fmtTime(x.locked_at) + '</div>' : '') + '</td>' +
                    '<td>' + EE.fmtTime(x.p1_submitted_at) + '</td><td>' + EE.fmtTime(x.p2_submitted_at) + '</td>' +
                    '<td>' + x.p1_count + ' / ' + x.p2_count + '</td>' +
                    '<td class="score">' + sc.s1 + lvl(1) + '</td>' +
                    '<td class="score">' + sc.s2 + lvl(2) + '</td>' +
                    '<td class="score">' + sc.total + '</td>' +
                    '<td><button class="btn" data-view="' + x.id + '">보기</button></td>' +
                    '<td>' + (x.locked ? '<button class="btn" data-unlock="' + x.id + '">잠금 해제</button> ' : (x.finished_at || x.p1_submitted_at || x.p2_submitted_at) ? '<button class="btn" data-unlock="' + x.id + '">다시 응시 허용</button> ' : '') + '<button class="btn danger" data-del="' + x.id + '">삭제</button></td>' +
                    '</tr>'
                );
            })
            .join('');
        $('pick-all').querySelector('.vbox').textContent = allPicked() ? '✔' : '';
        $('pick-all').classList.toggle('on', allPicked());
        if (!list.length) $('tbody').innerHTML = '<tr><td colspan="15" style="padding:30px;color:#888">아직 응시한 학생이 없습니다.</td></tr>';
        $('summary').textContent =
            '표시된 학생 ' + cnt.all + '명 · 제출 완료 ' + cnt.done + '명 · 응시 중/일부 제출 ' + cnt.ing + '명 · 부정행위 ' + cnt.cheat + '명 · 마지막 새로고침 ' + EE.fmtTime(new Date());
    }

    $('pick-all').addEventListener('click', function () {
        const all = allPicked();
        picked.clear();
        if (!all) filtered().forEach(function (x) { picked.add(x.id); });
        render();
    });
    $('tbody').addEventListener('click', function (e) {
        const cell = e.target.closest('td[data-pick]');
        if (!cell) return;
        const id = Number(cell.dataset.pick);
        if (picked.has(id)) picked.delete(id);
        else picked.add(id);
        render();
    });
    $('tbody').addEventListener('click', async function (e) {
        const b = e.target.closest('button');
        if (!b) return;
        const id = Number(b.dataset.view || b.dataset.unlock || b.dataset.del);
        const x = rows.find(function (r) { return r.id === id; });
        if (!x) return;
        if (b.dataset.view) {
            picked.clear();
            picked.add(x.id);
            render();
            openAnswer(x);
        }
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

    let entryLoaded = false;
    let entryHost = null;

    async function loadGrader() {
        if (grader) return grader;
        const c = await EE.rpc('ee_teacher_config', { pw: pw });
        if (!c.ok || !c.grader) throw new Error('채점기를 불러오지 못했습니다.');
        grader = new Function('EE', c.grader)(EE);
        return grader;
    }

    /* ---------- 답안확인 (블록 그림으로 학생 답안과 정답 비교) ---------- */
    function studentLabel(x) {
        return x.grade + '학년 ' + x.class + '반 ' + x.num + '번 ' + x.name;
    }
    let hiddenReady = false;
    const iconCache = {};
    async function ensureHiddenEntry() {
        if (hiddenReady) return;
        await EE.loadEntryLibs();
        Entry.creationChangedEvent = Entry.creationChangedEvent || new Entry.Event(window);
        Entry.init($('hidden-entry'), EE.entryInitOptions());
        hiddenReady = true;
        entryLoaded = true;
        entryHost = 'hidden';
    }
    function toDataUrl(url) {
        if (iconCache[url]) return Promise.resolve(iconCache[url]);
        return fetch(url)
            .then(function (r) { return r.blob(); })
            .then(function (b) {
                return new Promise(function (res) {
                    const fr = new FileReader();
                    fr.onload = function () { iconCache[url] = fr.result; res(fr.result); };
                    fr.readAsDataURL(b);
                });
            })
            .catch(function () { return ''; });
    }
    /* 엔트리 블록 SVG 안의 아이콘 주소를 그림 데이터로 바꿔서 이미지로 만듦 */
    async function svgToImg(svg) {
        const hrefs = Array.from(new Set((svg.match(/href="[^"]+"/g) || []).map(function (h) { return h.slice(6, -1); })));
        for (let i = 0; i < hrefs.length; i++) {
            const h = hrefs[i];
            if (h.indexOf('data:') === 0 || h.charAt(0) === '#') continue;
            let fixed = h;
            const k = h.indexOf('http', 1);
            if (k > 0) fixed = h.slice(k);
            const data = await toDataUrl(fixed);
            svg = svg.split('href="' + h + '"').join('href="' + data + '"');
        }
        return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    }
    function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
    async function renderBlocks(project, n, badIds) {
        const sceneId = n === 1 ? EE.IDS.scene1 : EE.IDS.scene2;
        const objId = n === 1 ? EE.IDS.obj1 : EE.IDS.obj2;
        Entry.scene.selectScene(Entry.scene.getSceneById(sceneId));
        Entry.container.selectObject(objId);
        await wait(400);
        const board = Entry.playground.board || Entry.getMainWS().board;
        const threads = board.code.getThreads().filter(function (t) { return t.getFirstBlock(); });
        const out = { main: [], loose: [], bad: outlineBad(board, badIds) };
        for (let i = 0; i < threads.length; i++) {
            const first = threads[i].getFirstBlock();
            try {
                const d = await first.view.getDataUrl();
                const img = { src: await svgToImg(d.data), w: d.width, h: d.height, count: threads[i].countBlock ? threads[i].countBlock() : 1 };
                const isMain = first.type === 'when_run_button_click' || threads[i].getBlocks().length > 1 || img.h > 60;
                (isMain ? out.main : out.loose).push(img);
            } catch (e) {
                console.warn(e);
            }
        }
        out.main.sort(function (a, b) { return b.h - a.h; });
        return out;
    }
    async function renderProject(project, bad) {
        Entry.clearProject && Entry.clearProject();
        Entry.loadProject(JSON.parse(JSON.stringify(project)));
        await wait(600);
        const r = { 1: await renderBlocks(project, 1, bad && bad[1]), 2: await renderBlocks(project, 2, bad && bad[2]) };
        return r;
    }
    /* 오류가 있는 블록에 빨간 테두리 */
    function outlineBad(board, ids) {
        let count = 0;
        (ids || []).forEach(function (id) {
            try {
                const blk = board.findById ? board.findById(id) : board.code.findById(id);
                const path = blk && blk.view && blk.view._path;
                if (!path) return;
                path.setAttribute('stroke', '#ff1744');
                path.setAttribute('stroke-width', '5');
                path.setAttribute('stroke-linejoin', 'round');
                count++;
            } catch (e) {}
        });
        return count;
    }
    function imgsHtml(r, emptyText) {
        if (!r || (!r.main.length && !r.loose.length)) return '<p class="muted">' + emptyText + '</p>';
        let h = r.main.map(function (m) { return '<img class="blk" src="' + m.src + '" style="width:' + Math.round(m.w * 1.15) + 'px" />'; }).join('');
        if (!r.main.length) h += '<p class="muted">시작 블록에 조립한 코드가 없습니다.</p>';
        if (r.bad) h = '<div class="bad-note">빨간 테두리: 오류가 있는 블록 ' + r.bad + '개</div>' + h;
        if (r.loose.length)
            h += '<div class="loose"><div class="detail">연결되지 않은 블록 ' + r.loose.length + '개</div>' +
                r.loose.map(function (m) { return '<img src="' + m.src + '" style="width:' + Math.round(m.w * 0.9) + 'px" />'; }).join('') + '</div>';
        return h;
    }

    $('btn-answer').addEventListener('click', function () {
        const sel = pickedRows();
        if (sel.length > 1) {
            alert('답안확인은 한 학생씩 할 수 있습니다. 한 학생만 선택하세요. (지금 ' + sel.length + '명 선택됨)');
            return;
        }
        const x = sel[0];
        if (!x) {
            alert('표 맨 왼쪽 "선택" 칸에서 답안을 확인할 학생 한 명을 체크하세요.');
            return;
        }
        openAnswer(x);
    });
    let answerBusy = false;
    async function openAnswer(x) {
        if (answerBusy) return;
        answerBusy = true;
        const btn = $('btn-answer');
        btn.disabled = true;
        btn.textContent = '불러오는 중...';
        try {
            const g = await loadGrader();
            if (!g.answerProject) throw new Error('정답 블록을 불러오지 못했습니다.');
            $('a-title').textContent = '답안확인 · ' + studentLabel(x);
            $('a-body').innerHTML = '<p style="padding:20px;font-size:18px">블록 그림을 만드는 중입니다... (처음에는 10~20초 걸립니다)</p>';
            $('answer').classList.remove('hidden');
            await ensureHiddenEntry();
            if (entryHost !== 'hidden') {
                // 엔트리 화면 보기에서 쓰던 편집기를 숨은 자리로 옮김
                Entry.changeContainer($('hidden-entry'));
                entryHost = 'hidden';
            }
            const code = x.set_code || null;
            $('a-title').textContent = '답안확인 · ' + studentLabel(x) + ' · ' + EE.setName(code);
            const bad = { 1: x.project ? g.badBlocks(x.project, 1, code) : [], 2: x.project ? g.badBlocks(x.project, 2, code) : [] };
            const stu = x.project ? await renderProject(x.project, bad) : null;
            const ans = await renderProject(g.answerProject(code));
            const answers = g.answersFor ? g.answersFor(code) : g.answers;
            let h = '';
            [1, 2].forEach(function (n) {
                const d = x.grade_detail && x.grade_detail['p' + n];
                const sc = scoresOf(x);
                const score = sc['s' + n] !== '' ? sc['s' + n] + '점' + (sc['l' + n] ? ' (' + sc['l' + n] + ')' : '') : '아직 채점 안 함';
                let info = '<div class="detail">제출 시각: ' + (EE.fmtTime(x['p' + n + '_submitted_at']) || '제출 안 함') + '</div>';
                if (d && d.run) info += '<div class="detail">실행 결과: 말한 값 <b>' + EE.esc(d.run.said == null ? '(없음)' : d.run.said) + '</b> / 정답 <b>' + d.run.expected + '</b>' + (d.run.error ? ' · 오류: ' + EE.esc(d.run.error) : '') + '</div>';
                if (d && d.checks && d.checks.length)
                    info += '<ul class="detail">' + d.checks.map(function (c) { return '<li class="' + (c.ok ? 'ok' : 'no') + '">' + (c.ok ? '✔ ' : '✘ ') + EE.esc(c.name) + '</li>'; }).join('') + '</ul>';
                h += '<div class="ans-ptitle">' + n + '번 문제</div><div class="ans-grid">' +
                    '<div class="ans-card"><h3>학생 답안 · <span class="ans-score">' + EE.esc(score) + '</span></h3>' + imgsHtml(stu && stu[n], '제출한 코드가 없습니다.') + info + '</div>' +
                    '<div class="ans-card correct"><h3>정답</h3>' + imgsHtml(ans[n], '') + '<pre class="answer" style="white-space:pre-wrap;font-size:13px">' + EE.esc((answers && answers[n]) || '') + '</pre></div>' +
                    '</div>';
            });
            $('a-body').innerHTML = h;
        } catch (e) {
            $('a-body').innerHTML = '<p style="padding:20px;color:#c62828">답안을 불러오지 못했습니다: ' + EE.esc(e.message) + '</p>';
        }
        btn.disabled = false;
        btn.textContent = '답안확인';
        answerBusy = false;
    }
    $('a-list').addEventListener('click', function () {
        $('answer').classList.add('hidden');
        render();
        const tr = document.querySelector('tr.picked');
        if (tr) tr.scrollIntoView({ block: 'center' });
    });

    /* ---------- 홀수번 / 짝수번 선택 (지금 조회한 목록에서) ---------- */
    function pickParity(odd) {
        picked.clear();
        filtered().forEach(function (x) { if ((x.num % 2 === 1) === odd) picked.add(x.id); });
        render();
    }
    $('btn-odd').addEventListener('click', function () { pickParity(true); });
    $('btn-even').addEventListener('click', function () { pickParity(false); });

    /* ---------- 선택한 학생 부정행위 처리 (총점 2점) ---------- */
    $('btn-cheat').addEventListener('click', async function () {
        const sel = pickedRows();
        if (!sel.length) {
            alert('부정행위로 처리할 학생을 표 맨 왼쪽 "선택" 칸에서 체크하세요.');
            return;
        }
        const names = sel.slice(0, 10).map(function (x) { return x.class + '반 ' + x.num + '번 ' + x.name + ' (' + EE.setName(x.set_code) + ')'; }).join('\n') + (sel.length > 10 ? '\n... 외 ' + (sel.length - 10) + '명' : '');
        if (!confirm('선택한 학생 ' + sel.length + '명을 부정행위로 처리할까요?\n\n' + names + '\n\n두 문제 모두 기본점수만 받아 총점 2점이 되고, 시험 중이면 화면이 잠깁니다.\n(되돌리려면 그 학생의 "잠금 해제"를 누른 뒤 다시 채점하세요)')) return;
        const btn = this;
        btn.disabled = true;
        try {
            const r = await EE.rpc('ee_teacher_cheat', { pw: pw, p_ids: sel.map(function (x) { return x.id; }) });
            if (!r.ok) throw new Error('실패');
            await refreshQuiet();
            note(r.count + '명을 부정행위로 처리했습니다. (총점 2점)');
        } catch (e) {
            alert('처리하지 못했습니다: ' + e.message + '\n(update_identity.sql을 실행했는지 확인해 주세요)');
        }
        btn.disabled = false;
    });

    /* ---------- 선택한 학생 기록 삭제 (삭제된 학생은 처음부터 다시 응시 가능) ---------- */
    $('btn-delete').addEventListener('click', async function () {
        const sel = pickedRows();
        if (!sel.length) {
            alert('삭제할 학생을 표 맨 왼쪽 "선택" 칸에서 체크하세요. (여러 명 선택 가능)');
            return;
        }
        const names = sel.slice(0, 10).map(function (x) { return x.class + '반 ' + x.num + '번 ' + x.name; }).join('\n') + (sel.length > 10 ? '\n... 외 ' + (sel.length - 10) + '명' : '');
        if (!confirm('선택한 학생 ' + sel.length + '명의 기록을 삭제할까요?\n\n' + names + '\n\n제출한 코드와 점수가 모두 지워지며 되돌릴 수 없습니다.\n삭제된 학생은 처음부터 다시 응시할 수 있습니다.')) return;
        const btn = this;
        btn.disabled = true;
        btn.textContent = '삭제 중...';
        let fail = 0;
        for (let i = 0; i < sel.length; i++) {
            try {
                const r = await EE.rpc('ee_teacher_delete', { pw: pw, p_id: sel[i].id });
                if (!r.ok) fail++;
                else picked.delete(sel[i].id);
            } catch (e) {
                fail++;
            }
        }
        await refreshQuiet();
        btn.disabled = false;
        btn.textContent = '삭제';
        note((sel.length - fail) + '명의 기록을 삭제했습니다.' + (fail ? ' (' + fail + '명은 삭제하지 못했습니다. 다시 눌러 주세요)' : ''));
    });

    /* ---------- 채점 ---------- */
    $('btn-grade').addEventListener('click', async function () {
        if (!pickedRows().length) {
            alert('채점할 학생을 선택하세요. 맨 위 "전체" 칸을 누르면 전체 학생, 학생 줄의 선택 칸을 누르면 그 학생만 채점합니다.');
            return;
        }
        const btn = this;
        btn.disabled = true;
        btn.textContent = '채점 중...';
        try {
            await loadGrader();
            await refresh();
            const targets = pickedRows();
            if (!targets.length) throw new Error('채점할 학생을 선택하세요. (맨 위 칸: 전체선택, 학생 칸: 한 명 선택)');
            const items = targets.map(function (x) {
                const g = grader(x);
                return { id: x.id, score1: g.score1, score2: g.score2, detail: g.detail };
            });
            for (let i = 0; i < items.length; i += 40) {
                await EE.rpc('ee_teacher_save_scores', { pw: pw, items: items.slice(i, i + 40) });
            }
            await refresh();
            alert('채점이 끝났습니다. (' + (allPicked() ? '전체 ' : '') + items.length + '명)');
        } catch (e) {
            alert('채점 실패: ' + e.message);
        }
        btn.disabled = false;
        btn.textContent = '채점';
    });

    /* ---------- 스프레드시트 ---------- */
    const HEAD = ['학년', '반', '번호', '이름', '문제', '상태', '1번 제출 시각', '2번 제출 시각', '1번 제출 횟수', '2번 제출 횟수', '1번 점수', '1번 평가', '2번 점수', '2번 평가', '합계', '부정행위 사유', '1번 코드', '2번 코드'];
    function toRow(x) {
        const d = x.grade_detail || {};
        let c1 = '', c2 = '';
        try { c1 = x.project ? EE.codeToText(x.project, 1) : ''; } catch (e) { c1 = '(코드를 읽지 못함)'; }
        try { c2 = x.project ? EE.codeToText(x.project, 2) : ''; } catch (e) { c2 = '(코드를 읽지 못함)'; }
        return [
            x.grade, x.class, x.num, x.name, EE.setName(x.set_code), status(x).t,
            EE.fmtTime(x.p1_submitted_at), EE.fmtTime(x.p2_submitted_at), x.p1_count, x.p2_count,
            scoresOf(x).s1, scoresOf(x).l1,
            scoresOf(x).s2, scoresOf(x).l2,
            scoresOf(x).total,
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
        const g = grades.length === 1 ? grades[0] : GRADE;
        const c = grades.length === 1 && classes.length === 1 ? classes[0] : '전체';
        const t = appliedType ? '-' + (appliedType === 'none' ? '기본 문제' : EE.setName(appliedType)).replace(/ /g, '') : '';
        return g + '-' + c + t + '(' + date + ')';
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
    /* 저장·복사: 조회한 목록 그대로 (유형으로 조회하면 그 유형만) */
    function examRows() {
        return filtered();
    }
    async function refreshQuiet() {
        try { await refresh(); } catch (e) {}
    }

    $('btn-excel').addEventListener('click', async function () {
        const btn = this;
        btn.disabled = true;
        btn.textContent = '만드는 중...';
        await refreshQuiet();
        const list = examRows();
        try {
            await loadXlsx();
            const wb = XLSX.utils.book_new();
            const groups = {};
            // 여러 유형이 섞여 있으면 반과 유형별로 시트를 나눔
            const mixed = new Set(list.map(function (x) { return x.set_code || ''; })).size > 1;
            list.forEach(function (x) {
                const k = x.grade + '학년 ' + x.class + '반' + (mixed ? ' ' + EE.setName(x.set_code) : '');
                (groups[k] = groups[k] || []).push(x);
            });
            const widths = [5, 4, 5, 9, 9, 10, 19, 19, 6, 6, 6, 12, 6, 12, 6, 24, 60, 60].map(function (w) { return { wch: w }; });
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
        const list = examRows();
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
