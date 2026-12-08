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
            assigns = r.assigns || [];
            roster = r.roster || [];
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
        assigns = r.assigns || [];
        roster = r.roster || [];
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
        if (code === 'random') {
            alert('랜덤은 학생마다 유형 A~H 중 하나가 배정됩니다. 미리 보려면 유형 A~H 중 하나를 고르세요.');
            return;
        }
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
        return '홀수: ' + EE.setName(odd) + ', 짝수: ' + EE.setName(even || odd);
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
            // 전체 반 조회: 재시험 중인 반이 있으면 보여 줌
            const on = exams.filter(function (e) { return e.grade === GRADE && e.retest && e.state === 'running'; })
                .sort(function (a, b) { return a.class - b.class; });
            el.textContent = on.length ? '재시험 중: ' + on.map(function (e) { return e.class + '반'; }).join(', ') + ' (' + setsText(on[0].set_code, on[0].set_even) + ')' : '';
            el.className = 'exam-state' + (on.length ? ' running' : '');
        } else {
            const st = examState(appliedClass);
            const e = examOf(appliedClass);
            el.textContent = appliedClass + '반: ' + (e && e.retest && st !== 'waiting' ? '재' : '') + EXAM_TEXT[st] + (st !== 'waiting' && e ? (e.set_code ? ' (' + setsText(e.set_code, e.set_even) + ')' : st === 'running' ? ' (선택한 학생만)' : '') : '');
            el.className = 'exam-state ' + st;
        }
        // 반을 고르지 않아도 누를 수 있게 두고, 누르면 반을 고르라고 안내함
        $('btn-exam-start').disabled = false;
        $('btn-exam-end').disabled = false;
    }
    async function examAction(action) {
        if (!appliedClass) return examActionAll(action);
        const c = Number(appliedClass);
        const set = $('f-set').value;
        if (action === 'start' && !set) {
            alert('홀수출제 목록에서 홀수 번호 학생이 풀 문제 유형을 고르세요.');
            $('f-set').focus();
            return;
        }
        const even = $('f-set-even').value;
        if (action === 'start' && !even) {
            alert('짝수출제 목록에서 짝수 번호 학생이 풀 문제 유형을 고르세요. (홀수와 같아도 됩니다)');
            $('f-set-even').focus();
            return;
        }
        const q = action === 'start'
            ? GRADE + '학년 ' + c + '반 전체 시험을 한꺼번에 시작할까요?\n홀수 번호: ' + EE.setName(set) + '\n짝수 번호: ' + EE.setName(even) +
              '\n\n대기 중인 학생들의 화면에 문제가 열립니다. 다른 유형으로 응시했던 기록은 그대로 남습니다.'
            : GRADE + '학년 ' + c + '반 시험을 종료할까요?\n제출 여부와 관계없이 모든 학생의 화면이 잠기고, 마지막으로 제출한 답안만 남습니다.';
        const rt = action === 'start' && assigns.some(function (a) { return a.grade === GRADE && a.class === c && a.state === 'retest'; });
        if (!confirm(rt ? q.replace('반 전체 시험을 한꺼번에 시작할까요?', '반 재시험을 시작할까요?') + '\n\n※ 재시험: 다시 응시 허용한 학생만 들어올 수 있습니다.' : q)) return;
        try {
            const r = await EE.rpc('ee_teacher_exam', { pw: pw, p_grade: GRADE, p_class: c, p_action: action, p_set: action === 'start' ? set : null, p_set_even: action === 'start' && even !== set ? even : null });
            if (!r.ok) throw new Error(r.error || '실패');
            await refresh();
        } catch (e) {
            alert('처리하지 못했습니다: ' + e.message + '\n(update_sets.sql을 실행했는지 확인해 주세요)');
        }
    }
    /* 전체 반 조회에서 시험 시작/종료: 다시 응시 허용한 학생이 있는 반들만 재시험으로 한꺼번에 */
    async function examActionAll(action) {
        const uniq = function (v, i, s) { return s.indexOf(v) === i; };
        let classes, skipped = [];
        if (action === 'start') {
            const pend = assigns.filter(function (a) { return a.grade === GRADE && a.state === 'retest' && !a.used_at; });
            classes = pend.map(function (a) { return a.class; }).filter(uniq).sort(function (a, b) { return a - b; });
            if (!classes.length) {
                alert('다시 응시를 허용한 학생이 없습니다.\n\n반 전체 시험은 위쪽 "반" 목록에서 반을 고르고 "조회"를 누른 뒤 시작하세요.\n재시험은 "결석자 조회"에서 학생을 체크하고 "다시 응시 허용"을 누른 뒤 시작하세요.');
                return;
            }
            // 일반 시험이 진행 중인 반은 건드리지 않음 (재시험으로 바뀌면 다른 학생이 못 들어옴)
            skipped = classes.filter(function (c) { const e = examOf(c); return e && e.state === 'running' && !e.retest; });
            classes = classes.filter(function (c) { return skipped.indexOf(c) < 0; });
            const set = $('f-set').value, even = $('f-set-even').value;
            if (!set || !even) {
                alert('홀수출제와 짝수출제에서 재시험 문제 유형을 고르세요. (같은 유형을 골라도 됩니다)');
                $(set ? 'f-set-even' : 'f-set').focus();
                return;
            }
            if (!classes.length) {
                alert('다시 응시를 허용한 학생이 있는 반(' + skipped.join(', ') + '반)이 지금 반 전체 시험 중입니다.\n그 반 시험을 종료한 뒤 재시험을 시작하세요.');
                return;
            }
            const who = pend.filter(function (a) { return classes.indexOf(a.class) >= 0; })
                .sort(function (a, b) { return a.class - b.class || a.num - b.num; })
                .map(function (a) { return a.class + '반 ' + a.num + '번 ' + (a.name || ''); });
            if (!confirm('재시험을 시작할까요?\n홀수 번호: ' + EE.setName(set) + '\n짝수 번호: ' + EE.setName(even) +
                '\n\n재시험 학생 ' + who.length + '명\n' + who.slice(0, 15).join('\n') + (who.length > 15 ? '\n... 외 ' + (who.length - 15) + '명' : '') +
                '\n\n' + classes.join(', ') + '반이 재시험 중으로 바뀌고, 다시 응시 허용한 학생만 들어올 수 있습니다.' +
                (skipped.length ? '\n\n※ ' + skipped.join(', ') + '반은 반 전체 시험 중이라 이번에 시작하지 않습니다.' : ''))) return;
            try {
                for (let i = 0; i < classes.length; i++) {
                    const r = await EE.rpc('ee_teacher_exam', { pw: pw, p_grade: GRADE, p_class: classes[i], p_action: 'start', p_set: set, p_set_even: even !== set ? even : null });
                    if (!r.ok) throw new Error(r.error || '실패');
                }
                await refresh();
                note(classes.join(', ') + '반 재시험을 시작했습니다.');
            } catch (e) {
                alert('처리하지 못했습니다: ' + e.message);
                await refreshQuiet();
            }
        } else {
            classes = exams.filter(function (e) { return e.grade === GRADE && e.retest && e.state === 'running'; })
                .map(function (e) { return e.class; }).sort(function (a, b) { return a - b; });
            if (!classes.length) {
                alert('지금 재시험 중인 반이 없습니다.\n반 전체 시험은 위쪽 "반" 목록에서 반을 고르고 "조회"를 누른 뒤 종료하세요.');
                return;
            }
            if (!confirm('재시험 중인 ' + classes.join(', ') + '반의 재시험을 종료할까요?\n제출 여부와 관계없이 재시험 학생의 화면이 잠기고, 마지막으로 제출한 답안만 남습니다.')) return;
            try {
                for (let i = 0; i < classes.length; i++) {
                    const r = await EE.rpc('ee_teacher_exam', { pw: pw, p_grade: GRADE, p_class: classes[i], p_action: 'end' });
                    if (!r.ok) throw new Error(r.error || '실패');
                }
                await refresh();
                note(classes.join(', ') + '반 재시험을 종료했습니다.');
            } catch (e) {
                alert('처리하지 못했습니다: ' + e.message);
                await refreshQuiet();
            }
        }
    }
    $('btn-exam-start').addEventListener('click', function () { examAction('start'); });
    $('btn-exam-end').addEventListener('click', function () { examAction('end'); });

    /* ---------- 초기화: 조회한 반(또는 전체)의 학생 기록, 배부된 유형, 시험 상태, 인적사항 오류 ---------- */
    $('btn-reset').addEventListener('click', function () {
        const scope = appliedClass ? GRADE + '학년 ' + appliedClass + '반' : GRADE + '학년 전체 반(1~6반)';
        const n = rows.filter(function (x) { return !x.pseudo && (!appliedClass || String(x.class) === appliedClass); }).length;
        $('rs-title').textContent = scope + ' 초기화';
        $('rs-text').innerHTML = '<b>' + EE.esc(scope) + '</b>의 학생 응시 기록 ' + n + '건(제출 코드와 점수), 시험 대기·결석 명단, 학생별로 배부된 시험 유형, 시험 상태, 인적사항 오류 표시를 모두 지웁니다.<br>정원외·전출로 처리한 학생은 그대로 유지됩니다.<br>' +
            (appliedClass ? '' : '<span style="color:#c62828">특정 반만 초기화하려면 취소한 뒤 반을 고르고 조회하세요.</span>');
        $('rs-roster').checked = false;
        $('reset').classList.remove('hidden');
    });
    $('rs-cancel').addEventListener('click', function () { $('reset').classList.add('hidden'); });
    $('rs-ok').addEventListener('click', async function () {
        const btn = this;
        btn.disabled = true;
        try {
            const r = await EE.rpc('ee_teacher_reset', { pw: pw, p_grade: GRADE, p_class: appliedClass ? Number(appliedClass) : null, p_roster: $('rs-roster').checked });
            if (!r.ok) throw new Error('실패');
            $('reset').classList.add('hidden');
            picked.clear();
            $('f-set').value = '';
            $('f-set-even').value = '';
            await refreshQuiet();
            note((appliedClass ? appliedClass + '반' : '전체 반') + '을 초기화했습니다. (학생 기록 ' + r.students + '건 삭제)');
        } catch (e) {
            alert('초기화하지 못했습니다: ' + e.message + '\n(update_reset.sql을 실행했는지 확인해 주세요)');
        }
        btn.disabled = false;
    });
    let roster = []; // 선생님이 입력한 반별 명렬
    let assigns = []; // 시험 대기·결석·골라서 시작한 학생
    let idErrors = []; // 인적사항 오류 (남의 번호나 이름으로 들어오려 한 기록)
    let appliedClass = ''; // '조회'를 눌렀을 때 정한 반
    let appliedType = ''; // '조회'를 눌렀을 때 정한 문제 유형 ('' 전체, 'none' 기본 문제)
    let absentView = false; // '결석자 조회': 결석·미접속 학생만 보기
    /* 응시 기록 + 시험 대기·결석 명단을 학년, 반, 번호, 이름 순으로 */
    function setRows(r) {
        const real = (r || []).filter(function (x) { return x.grade === GRADE; });
        const wait = assigns
            .filter(function (a) { return a.grade === GRADE && ((a.state !== 'go' && a.state !== 'retest') || !a.used_at); })
            .map(function (a) {
                return { id: 'w' + a.id, aid: a.id, pseudo: true, astate: a.state, grade: a.grade, class: a.class, num: a.num, name: a.name || '',
                    set_code: a.state === 'go' ? a.set_code : null, at: a.at };
            });
        // 명렬에는 있지만 아직 들어오지 않은 학생
        const has = {};
        real.concat(wait).forEach(function (x) { has[x.class + '-' + x.num] = 1; });
        const absentRoster = roster
            .filter(function (r) { return r.grade === GRADE && !has[r.class + '-' + r.num]; })
            .map(function (r) {
                return { id: 'r' + r.class + '-' + r.num, pseudo: true, astate: 'none', grade: r.grade, class: r.class, num: r.num, name: r.name, set_code: null };
            });
        rows = real.concat(wait, absentRoster).sort(function (a, b) {
            return a.grade - b.grade || a.class - b.class || a.num - b.num || String(a.name).localeCompare(String(b.name), 'ko') ||
                (a.pseudo ? 1 : 0) - (b.pseudo ? 1 : 0);
        });
        render();
    }
    /* 정원외·전출: 회색, 선택·응시 불가 */
    function isOff(x) {
        return !!(x.pseudo && (x.astate === 'extra' || x.astate === 'moved'));
    }
    function realRows(list) {
        return list.filter(function (x) { return !x.pseudo; });
    }
    $('btn-search').addEventListener('click', function () {
        appliedClass = $('f-class').value;
        appliedType = $('f-type').value;
        // 그 반이 이미 시험 중이면 그때 고른 유형을 보여 줌
        const e = appliedClass ? examOf(appliedClass) : null;
        const on = e && e.state !== 'waiting' && e.set_code;
        if (on) {
            $('f-set').value = e.set_code;
            $('f-set-even').value = e.set_even || e.set_code;
        }
        picked.clear();
        setAbsentView(false);
        render();
    });

    /* 이미 시험(연습1·연습2 제외)을 제출했거나 부정행위 처리된 학생 */
    function takenKeys() {
        const k = {};
        rows.forEach(function (x) {
            if (x.pseudo || x.set_code === 'practice' || x.set_code === 'practice2') return;
            if (x.locked || x.finished_at || x.p1_submitted_at || x.p2_submitted_at) k[x.class + '-' + x.num] = 1;
        });
        return k;
    }
    function setAbsentView(on) {
        absentView = on;
        $('btn-absentees').classList.toggle('on', on);
        $('btn-absentees').textContent = on ? '전체 보기' : '결석자 조회';
        $('btn-retest').classList.toggle('hidden', !on);
    }
    $('btn-absentees').addEventListener('click', function () {
        picked.clear();
        setAbsentView(!absentView);
        render();
    });

    function filtered() {
        const taken = absentView ? takenKeys() : null;
        return rows.filter(function (x) {
            if (appliedClass && String(x.class) !== appliedClass) return false;
            if (absentView) {
                // 결석, 미접속, 재시험 허용(아직 응시 전) 학생 중 시험을 보지 않은 학생만
                return x.pseudo && (x.astate === 'absent' || x.astate === 'none' || x.astate === 'retest' || x.astate === 'waiting') && !taken[x.class + '-' + x.num];
            }
            if (x.pseudo && x.astate !== 'go') return true; // 시험 대기·결석 명단은 항상 보임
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
        if (x.pseudo) {
            if (x.astate === 'absent') return { t: '결석', c: 'b-absent' };
            if (x.astate === 'retest') return { t: '재시험 허용', c: 'b-retest' };
            if (x.astate === 'extra') return { t: '정원외', c: 'b-off' };
            if (x.astate === 'moved') return { t: '전출', c: 'b-off' };
            if (x.astate === 'go') return { t: '시작됨(접속 중)', c: 'b-ing' };
            if (x.astate === 'none') return { t: '미접속', c: 'b-none' };
            return { t: '시험 대기', c: 'b-wait' };
        }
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
        box.innerHTML = '<b>⚠ 인적사항 오류 ' + list.length + '건</b> <span class="detail">명렬과 다르거나 이미 다른 학생이 쓴 번호·이름으로 들어오려 했습니다. 들어오지 못하게 막았습니다.</span>' +
            '<ul>' + list.map(function (e) {
                const why = e.kind === 'dup'
                    ? '같은 학년·반·번호·이름으로 이미 시험 중인 학생이 있음 (중복 입력)'
                    : e.kind === 'roster'
                    ? (e.other ? '명렬에는 ' + e.num + '번이 <b>' + EE.esc(e.other) + '</b>' : '명렬에 없는 번호')
                    : e.kind === 'num'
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
        const cnt = { all: list.length, done: 0, cheat: 0, ing: 0, wait: 0, absent: 0, off: 0 };
        $('tbody').innerHTML = list
            .map(function (x) {
                const s = status(x);
                if (s.c === 'b-done') cnt.done++;
                if (s.c === 'b-cheat') cnt.cheat++;
                if (s.c === 'b-ing' || s.c === 'b-p1') cnt.ing++;
                if (s.c === 'b-wait') cnt.wait++;
                if (s.c === 'b-absent') cnt.absent++;
                if (s.c === 'b-off') cnt.off++;
                const sc = scoresOf(x);
                const lvl = function (n) {
                    const l = sc['l' + n];
                    return l ? '<div class="detail">' + EE.esc(l) + '</div>' : '';
                };
                return (
                    '<tr class="' + (isOff(x) ? 'row-off' : x.astate === 'absent' ? 'row-absent' : '') + (isPicked(x) ? ' picked' : '') + '">' +
                    (isOff(x) ? '<td class="pick"></td>' : '<td class="pick" data-pick="' + x.id + '"><span class="vbox">' + (isPicked(x) ? '✔' : '') + '</span></td>') +
                    '<td>' + x.grade + '</td><td>' + x.class + '</td><td>' + x.num + '</td><td>' + EE.esc(x.name) + '</td>' +
                    '<td>' + (x.pseudo && !x.set_code ? '-' : (x.set_code === 'practice' || x.set_code === 'practice2') ? '<span class="badge b-none">' + EE.setName(x.set_code) + '</span>' : EE.esc(EE.setName(x.set_code))) + '</td>' +
                    '<td><span class="badge ' + s.c + '">' + s.t + '</span>' + (x.locked && x.lock_reason ? '<div class="detail">' + EE.esc(x.lock_reason) + '<br>' + EE.fmtTime(x.locked_at) + '</div>' : '') + '</td>' +
                    (x.pseudo
                        ? '<td colspan="7" class="detail">' + (x.astate === 'none' ? '명렬에 등록됨 (아직 평가 시작을 누르지 않음)' : (x.astate === 'absent' ? '결석 처리 ' : x.astate === 'extra' ? '정원외 처리 (응시 불가) ' : x.astate === 'moved' ? '전출 처리 (응시 불가) ' : x.astate === 'go' ? '시험 시작 ' : x.astate === 'retest' ? '다시 응시 허용 (재시험 대상) ' : '평가 시작 누름 ') + EE.fmtTime(x.at)) + '</td>' +
                          '<td>' + (x.astate === 'absent' ? '<button class="btn" data-reallow="' + x.aid + '">다시 응시 허용</button> '
                              : isOff(x) ? '<button class="btn small" data-adel="' + x.aid + '" data-undo="1">해제</button>'
                              : x.astate === 'waiting' || x.astate === 'none'
                                  ? '<button class="btn" data-mark="absent" data-who="' + x.id + '">결석</button> <button class="btn" data-mark="extra" data-who="' + x.id + '">정원외</button> <button class="btn" data-mark="moved" data-who="' + x.id + '">전출</button> '
                                  : '') +
                          (x.aid && !isOff(x) ? '<button class="btn danger" data-adel="' + x.aid + '">명단에서 삭제</button>' : '') + '</td></tr>'
                        : '') +
                    (x.pseudo ? '' :
                    '<td>' + EE.fmtTime(x.p1_submitted_at) + '</td><td>' + EE.fmtTime(x.p2_submitted_at) + '</td>' +
                    '<td>' + x.p1_count + ' / ' + x.p2_count + '</td>' +
                    '<td class="score">' + sc.s1 + lvl(1) + '</td>' +
                    '<td class="score">' + sc.s2 + lvl(2) + '</td>' +
                    '<td class="score">' + sc.total + '</td>' +
                    '<td><button class="btn" data-view="' + x.id + '">보기</button></td>' +
                    '<td>' + (x.locked ? '<button class="btn" data-unlock="' + x.id + '">잠금 해제</button> ' : (x.finished_at || x.p1_submitted_at || x.p2_submitted_at) ? '<button class="btn" data-unlock="' + x.id + '">다시 응시 허용</button> ' : '') + '<button class="btn danger" data-del="' + x.id + '">삭제</button></td>' +
                    '</tr>')
                );
            })
            .join('');
        $('pick-all').querySelector('.vbox').textContent = allPicked() ? '✔' : '';
        $('pick-all').classList.toggle('on', allPicked());
        if (!list.length) $('tbody').innerHTML = '<tr><td colspan="15" style="padding:30px;color:#888">' + (absentView ? '결석하거나 응시하지 않은 학생이 없습니다.' : '아직 응시한 학생이 없습니다.') + '</td></tr>';
        $('summary').textContent =
            '표시된 학생 ' + cnt.all + '명 · 시험 대기 ' + cnt.wait + '명 · 결석 ' + cnt.absent + '명 · 정원외/전출 ' + cnt.off + '명 · 제출 완료 ' + cnt.done + '명 · 응시 중/일부 제출 ' + cnt.ing + '명 · 부정행위 ' + cnt.cheat + '명 · 마지막 새로고침 ' + EE.fmtTime(new Date());
    }

    $('pick-all').addEventListener('click', function () {
        const all = allPicked();
        picked.clear();
        if (!all) filtered().forEach(function (x) { if (!isOff(x)) picked.add(x.id); });
        render();
    });
    $('tbody').addEventListener('click', function (e) {
        const cell = e.target.closest('td[data-pick]');
        if (!cell) return;
        const id = /^\d+$/.test(cell.dataset.pick) ? Number(cell.dataset.pick) : cell.dataset.pick;
        if (picked.has(id)) picked.delete(id);
        else picked.add(id);
        render();
    });
    $('tbody').addEventListener('click', async function (e) {
        const b = e.target.closest('button');
        if (!b) return;
        if (b.dataset.reallow || b.dataset.adel) {
            const a = rows.find(function (r) { return r.aid === Number(b.dataset.reallow || b.dataset.adel); });
            if (!a) return;
            const who = a.class + '반 ' + a.num + '번 ' + a.name;
            if (b.dataset.reallow) return retestAllow([a]);
            if (b.dataset.undo && !confirm(who + ' 학생의 ' + status(a).t + ' 처리를 해제할까요?\n해제하면 다시 응시할 수 있는 상태가 됩니다.')) return;
            if (b.dataset.adel && !b.dataset.undo && !confirm(who + ' 학생을 대기·결석 명단에서 지울까요?')) return;
            await EE.rpc('ee_teacher_assign', { pw: pw, p_id: a.aid, p_action: b.dataset.reallow ? 'reallow' : 'delete' });
            return refreshQuiet();
        }
        if (b.dataset.mark) {
            const a = rows.find(function (r) { return r.id === b.dataset.who; });
            const label = { absent: '결석', extra: '정원외', moved: '전출' }[b.dataset.mark];
            if (!a || !confirm(a.class + '반 ' + a.num + '번 ' + a.name + ' 학생을 ' + label + '(으)로 처리할까요?\n' + label + ' 처리된 학생은 시험에 응시할 수 없습니다.')) return;
            try {
                const r = await EE.rpc('ee_teacher_mark', { pw: pw, p_grade: a.grade, p_class: a.class, p_num: a.num, p_name: a.name, p_state: b.dataset.mark });
                if (!r.ok) throw new Error('실패');
            } catch (err) {
                alert('처리하지 못했습니다: ' + err.message + '\n(update_mark.sql을 실행했는지 확인해 주세요)');
            }
            picked.delete(a.id);
            return refreshQuiet();
        }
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

    let answerBusy = false;
    async function openAnswer(x) {
        if (answerBusy) return;
        answerBusy = true;
        const btn = { disabled: false, textContent: '' };
        document.body.classList.remove('print-key');
        $('a-print').classList.add('hidden');
        $('a-tools').innerHTML = '';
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
        document.body.classList.remove('print-key');
        render();
        const tr = document.querySelector('tr.picked');
        if (tr) tr.scrollIntoView({ block: 'center' });
    });

    /* ---------- 다시 응시 허용 (재시험): 결석자 조회에서 고른 학생만. 이미 시험을 본 학생은 서버에서도 막음 ---------- */
    async function retestAllow(sel) {
        const seen = {};
        const list = sel.filter(function (x) {
            const k = x.class + '-' + x.num;
            if (seen[k] || isOff(x)) return false;
            seen[k] = 1;
            return true;
        });
        if (!list.length) {
            alert('다시 응시를 허용할 학생을 표 맨 왼쪽 "선택" 칸에서 체크하세요.');
            return;
        }
        if (!confirm('선택한 학생 ' + list.length + '명에게 다시 응시를 허용할까요?\n\n' + list.slice(0, 10).map(function (x) { return x.class + '반 ' + x.num + '번 ' + x.name; }).join('\n') +
            (list.length > 10 ? '\n... 외 ' + (list.length - 10) + '명' : '') +
            '\n\n이 학생들은 재시험 대상이 됩니다. 홀수출제·짝수출제를 고른 뒤 "시험 시작"을 누르면 (반이 \'전체\'여도 됩니다) 재시험이 시작되고, 재시험 대상 학생만 들어올 수 있습니다.\n이미 시험을 제출한 학생은 허용되지 않습니다.')) return;
        const byClass = {};
        list.forEach(function (x) { (byClass[x.class] = byClass[x.class] || []).push(x.num); });
        let ok = 0;
        const refused = [];
        try {
            for (const c in byClass) {
                const r = await EE.rpc('ee_teacher_retest', { pw: pw, p_grade: GRADE, p_class: Number(c), p_nums: byClass[c] });
                if (!r.ok) throw new Error('실패');
                ok += (r.allowed || []).length;
                (r.refused || []).forEach(function (f) { refused.push(c + '반 ' + f.num + '번 (' + (f.why === 'taken' ? '이미 시험을 봄' : '정원외/전출') + ')'); });
            }
        } catch (e) {
            alert('처리하지 못했습니다: ' + e.message + '\n(update_retest.sql을 실행했는지 확인해 주세요)');
        }
        picked.clear();
        await refreshQuiet();
        if (refused.length) alert(ok + '명에게 다시 응시를 허용했습니다.\n\n허용하지 않은 학생:\n' + refused.join('\n'));
        else note(ok + '명에게 다시 응시를 허용했습니다. 시험 시작을 누르면 재시험이 시작됩니다.');
    }
    $('btn-retest').addEventListener('click', function () { retestAllow(pickedRows()); });

    /* ---------- 결석처리: 선택한 학생은 응시할 수 없음 ('다시 응시 허용'으로 풀기) ---------- */
    $('btn-absent').addEventListener('click', async function () {
        const sel = pickedRows();
        const seen = {};
        const list = sel.filter(function (x) {
            const k = x.class + '-' + x.num;
            if (seen[k]) return false;
            seen[k] = 1;
            return !(x.pseudo && (x.astate === 'absent' || isOff(x)));
        });
        if (!list.length) {
            alert('결석한 학생을 표 맨 왼쪽 "선택" 칸에서 체크하세요.');
            return;
        }
        if (!confirm('선택한 학생 ' + list.length + '명을 결석 처리할까요?\n\n' + list.slice(0, 10).map(function (x) { return x.class + '반 ' + x.num + '번 ' + x.name; }).join('\n') +
            (list.length > 10 ? '\n... 외 ' + (list.length - 10) + '명' : '') + '\n\n결석 처리된 학생은 응시할 수 없습니다. 나중에 "다시 응시 허용"을 누르면 시험을 볼 수 있습니다.')) return;
        for (let i = 0; i < list.length; i++) {
            try {
                await EE.rpc('ee_teacher_absent', { pw: pw, p_grade: list[i].grade, p_class: list[i].class, p_num: list[i].num, p_name: list[i].name });
            } catch (e) {}
        }
        picked.clear();
        await refreshQuiet();
        note(list.length + '명을 결석 처리했습니다.');
    });

    /* ---------- 학생 입력: 번호와 이름 일괄 등록 (메모장에서 붙여 넣기) ---------- */
    function parseRoster(text) {
        const items = [], bad = [];
        text.split(/\r?\n/).forEach(function (line) {
            const t = line.trim();
            if (!t) return;
            const m = t.match(/^(\d{1,2})\s*(?:번)?[\s,.\t:;-]*([가-힣]{2,10})\s*$/) || t.match(/^([가-힣]{2,10})[\s,\t]+(\d{1,2})\s*번?$/);
            if (!m) return bad.push(t);
            const num = /^\d/.test(m[1]) ? Number(m[1]) : Number(m[2]);
            const name = /^\d/.test(m[1]) ? m[2] : m[1];
            if (num < 1 || num > 30) return bad.push(t);
            items.push({ num: num, name: name });
        });
        return { items: items, bad: bad };
    }
    $('btn-roster').addEventListener('click', function () {
        if (!appliedClass) {
            alert('먼저 반을 고르고 조회를 누른 뒤 "학생 입력"을 누르세요.');
            return;
        }
        $('r-title').textContent = GRADE + '학년 ' + appliedClass + '반 학생 입력';
        $('r-text').value = roster.filter(function (r) { return r.grade === GRADE && String(r.class) === appliedClass; })
            .map(function (r) { return r.num + ' ' + r.name; }).join('\n');
        $('r-msg').textContent = '';
        $('roster').classList.remove('hidden');
        $('r-text').focus();
    });
    $('r-cancel').addEventListener('click', function () { $('roster').classList.add('hidden'); });
    $('r-save').addEventListener('click', async function () {
        const p = parseRoster($('r-text').value);
        if (p.bad.length) {
            $('r-msg').textContent = '이 줄을 읽지 못했습니다: ' + p.bad.slice(0, 3).join(' / ') + ' (한 줄에 "번호 이름"으로 써 주세요)';
            return;
        }
        const nums = p.items.map(function (x) { return x.num; });
        const dup = nums.filter(function (n, i) { return nums.indexOf(n) !== i; });
        if (dup.length) {
            $('r-msg').textContent = '번호가 두 번 들어 있습니다: ' + Array.from(new Set(dup)).join(', ') + '번';
            return;
        }
        if (!p.items.length && !confirm('명렬을 비울까요? 비우면 이 반은 번호·이름을 명렬과 비교하지 않습니다.')) return;
        try {
            const r = await EE.rpc('ee_teacher_roster', { pw: pw, p_grade: GRADE, p_class: Number(appliedClass), p_items: p.items });
            if (!r.ok) throw new Error('실패');
            $('roster').classList.add('hidden');
            await refreshQuiet();
            note(appliedClass + '반 학생 ' + r.count + '명을 저장했습니다.');
        } catch (e) {
            $('r-msg').textContent = '저장하지 못했습니다: ' + e.message + ' (update_roster.sql을 실행했는지 확인해 주세요)';
        }
    });

    /* ---------- 학생 추가: 명렬에 한 명씩 추가 (빠진 학생) ---------- */
    for (let i = 1; i <= 30; i++) $('as-num').insertAdjacentHTML('beforeend', '<option value="' + i + '">' + i + '번</option>');
    function classRoster() {
        return roster.filter(function (r) { return r.grade === GRADE && String(r.class) === appliedClass; });
    }
    $('btn-addst').addEventListener('click', function () {
        if (!appliedClass) {
            alert('먼저 반을 고르고 조회를 누른 뒤 "학생 추가"를 누르세요.');
            return;
        }
        const used = classRoster().map(function (r) { return r.num; });
        let n = 1;
        while (used.indexOf(n) >= 0 && n < 30) n++;
        $('as-title').textContent = GRADE + '학년 ' + appliedClass + '반 학생 추가';
        $('as-num').value = String(n);
        $('as-name').value = '';
        $('as-msg').textContent = '';
        $('addst').classList.remove('hidden');
        $('as-name').focus();
    });
    $('as-cancel').addEventListener('click', function () { $('addst').classList.add('hidden'); });
    $('as-name').addEventListener('keydown', function (e) { if (e.key === 'Enter') $('as-save').click(); });
    $('as-save').addEventListener('click', async function () {
        const n = Number($('as-num').value);
        const name = $('as-name').value.trim();
        if (!/^[가-힣]{2,10}$/.test(name)) {
            $('as-msg').textContent = '이름을 한글로 입력하세요.';
            return;
        }
        const list = classRoster().map(function (r) { return { num: r.num, name: r.name }; });
        const old = list.find(function (r) { return r.num === n; });
        if (old && !confirm(n + '번은 이미 ' + old.name + ' 학생으로 등록되어 있습니다. ' + name + '(으)로 바꿀까요?')) return;
        const items = list.filter(function (r) { return r.num !== n; }).concat([{ num: n, name: name }]);
        try {
            const r = await EE.rpc('ee_teacher_roster', { pw: pw, p_grade: GRADE, p_class: Number(appliedClass), p_items: items });
            if (!r.ok) throw new Error('실패');
            $('addst').classList.add('hidden');
            await refreshQuiet();
            note(appliedClass + '반 ' + n + '번 ' + name + ' 학생을 명렬에 추가했습니다.');
        } catch (e) {
            $('as-msg').textContent = '추가하지 못했습니다: ' + e.message;
        }
    });

    /* ---------- 정답확인: 유형별 정답 코드 (인쇄 가능) ---------- */
    $('btn-key').addEventListener('click', function () {
        openKey($('f-set').value || $('f-type').value || 'A');
    });
    $('a-print').addEventListener('click', function () { window.print(); });
    let keyBusy = false;
    async function openKey(code) {
        if (keyBusy) return;
        if (!EE.SETS[code]) code = 'A';
        keyBusy = true;
        document.body.classList.add('print-key');
        $('a-title').textContent = '정답확인 · ' + EE.setName(code);
        $('a-tools').innerHTML = '<label style="flex-direction:row;align-items:center;gap:6px;margin-right:8px">유형 <select id="key-set">' +
            EE.SET_ORDER.map(function (k) { return '<option value="' + k + '"' + (k === code ? ' selected' : '') + '>' + EE.setName(k) + '</option>'; }).join('') + '</select></label>';
        $('key-set').onchange = function () { openKey(this.value); };
        $('a-print').classList.remove('hidden');
        $('a-body').innerHTML = '<p style="padding:20px;font-size:18px">정답 블록 그림을 만드는 중입니다... (처음에는 10~20초 걸립니다)</p>';
        $('answer').classList.remove('hidden');
        try {
            const g = await loadGrader();
            await ensureHiddenEntry();
            if (entryHost !== 'hidden') {
                Entry.changeContainer($('hidden-entry'));
                entryHost = 'hidden';
            }
            const ans = await renderProject(g.answerProject(code));
            const answers = g.answersFor(code);
            const probs = EE.setProblems(EE.SETS[code]);
            let h = '<h2 style="margin:4px 0 0">' + GRADE + '학년 엔트리 실습 평가 정답 · ' + EE.setName(code) + '</h2>';
            [1, 2].forEach(function (n) {
                h += '<div class="key-sec"><div class="ans-ptitle">' + EE.esc(probs[n].title) + '</div>' +
                    '<div class="prob">' + probs[n].html + '</div>' +
                    imgsHtml(ans[n], '') +
                    '<pre class="answer" style="white-space:pre-wrap;font-size:13px">' + EE.esc(answers[n] || '') + '</pre></div>';
            });
            $('a-body').innerHTML = h;
        } catch (e) {
            $('a-body').innerHTML = '<p style="padding:20px;color:#c62828">정답을 불러오지 못했습니다: ' + EE.esc(e.message) + '</p>';
        }
        keyBusy = false;
    }

    /* ---------- 선택한 학생 부정행위 처리 (총점 2점) ---------- */
    $('btn-cheat').addEventListener('click', async function () {
        const sel = realRows(pickedRows());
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
                const r = sel[i].pseudo
                    ? await EE.rpc('ee_teacher_assign', { pw: pw, p_id: sel[i].aid, p_action: 'delete' })
                    : await EE.rpc('ee_teacher_delete', { pw: pw, p_id: sel[i].id });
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
        if (!realRows(pickedRows()).length) {
            alert('채점할 학생을 선택하세요. 맨 위 "전체" 칸을 누르면 전체 학생, 학생 줄의 선택 칸을 누르면 그 학생만 채점합니다.');
            return;
        }
        const btn = this;
        btn.disabled = true;
        btn.textContent = '채점 중...';
        try {
            await loadGrader();
            await refresh();
            const targets = realRows(pickedRows());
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
    const HEAD = ['학년', '반', '번호', '이름', '응시 유형', '상태', '1번 제출 시각', '2번 제출 시각', '1번 제출 횟수', '2번 제출 횟수', '1번 점수', '1번 평가', '2번 점수', '2번 평가', '합계', '부정행위 사유', '1번 코드', '2번 코드'];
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
