(function () {
    const $ = function (id) {
        return document.getElementById(id);
    };
    const show = function (id) {
        ['login', 'wait', 'loading', 'exam', 'cheat', 'done'].forEach(function (s) {
            $(s).classList.toggle('hidden', s !== id);
        });
    };

    const state = { token: null, armed: false, cheated: false, problem: 1, submitted: { 1: null, 2: null } };

    /* ---------- 부정행위 감지 ---------- */
    let blurTimer = null;
    let unloading = false; // 창 닫기/새로고침 중
    function hasSubmitted() {
        return !!(state.submitted[1] || state.submitted[2]);
    }
    function cheat(reason, kind) {
        if (!state.armed || state.cheated || state.finished || state.ended) return;
        state.armed = false;
        // 답안을 이미 제출한 학생이 창을 닫는 것은 부정행위가 아님 (서버에서도 같은 규칙)
        EE.cheatBeacon(state.token, reason, kind);
        if (kind === 'close' && hasSubmitted()) return;
        state.cheated = true;
        try {
            if (window.Entry && Entry.engine) Entry.engine.toggleStop && Entry.engine.toggleStop();
        } catch (e) {}
        try {
            localStorage.setItem('ee_cheated', '1');
        } catch (e) {}
        show('cheat');
        document.body.classList.add('cheated');
    }
    document.addEventListener('visibilitychange', function () {
        if (document.visibilityState !== 'hidden') return;
        if (unloading) cheat('창을 닫거나 새로고침함', 'close');
        else cheat('다른 탭/창으로 이동하거나 창을 최소화함', 'leave');
    });
    window.addEventListener('blur', function () {
        if (!state.armed) return;
        clearTimeout(blurTimer);
        blurTimer = setTimeout(function () {
            if (!document.hasFocus() && !unloading) cheat('평가 창을 벗어남 (다른 프로그램/창 선택)', 'leave');
        }, 3000);
    });
    window.addEventListener('focus', function () {
        clearTimeout(blurTimer);
    });
    window.addEventListener('beforeunload', function (e) {
        if (!state.armed) return;
        unloading = true;
        clearTimeout(blurTimer);
        // '이 사이트에서 나가시겠습니까?'에서 취소하면 잠시 뒤 다시 감시
        setTimeout(function () { unloading = false; }, 1500);
        e.preventDefault();
        e.returnValue = '';
        return '';
    });
    window.addEventListener('pagehide', function () {
        if (state.armed) cheat('창을 닫거나 새로고침함', 'close');
    });
    // 새 창/탭 단축키, 새로고침 키 막기 (막을 수 있는 것만)
    window.addEventListener(
        'keydown',
        function (e) {
            if (!state.armed) return;
            const k = (e.key || '').toLowerCase();
            if (k === 'f5' || ((e.ctrlKey || e.metaKey) && ['r', 'n', 't', 'w', 'p', 'u'].indexOf(k) >= 0)) {
                e.preventDefault();
                e.stopPropagation();
            }
        },
        true
    );
    document.addEventListener('contextmenu', function (e) {
        if (state.armed && !(e.target.closest && e.target.closest('#entryContainer'))) e.preventDefault();
    });

    /* ---------- 로그인 ---------- */
    try {
        if (localStorage.getItem('ee_cheated') === '1') {
            // 같은 컴퓨터에서 이미 부정행위로 잠긴 경우에도 서버에서 다시 확인함
        }
    } catch (e) {}

    /* 학년 2 고정, 반 1~6, 번호 1~30 */
    const GRADE = 2;
    for (let i = 1; i <= 6; i++) $('in-class').insertAdjacentHTML('beforeend', '<option value="' + i + '">' + i + '반</option>');
    for (let i = 1; i <= 30; i++) $('in-num').insertAdjacentHTML('beforeend', '<option value="' + i + '">' + i + '번</option>');

    /* 이름은 한글만 (조합 중인 글자는 그대로 두고, 조합이 끝나면 한글 외 문자를 지움) */
    const nameEl = $('in-name');
    let composing = false;
    const onlyHangul = function () {
        const v = nameEl.value;
        const clean = v.replace(/[^ㄱ-ㅎㅏ-ㅣ가-힣]/g, '');
        if (clean !== v) {
            nameEl.value = clean;
            $('login-msg').textContent = '이름은 한글로만 입력할 수 있습니다.';
        }
    };
    nameEl.addEventListener('compositionstart', function () { composing = true; });
    nameEl.addEventListener('compositionend', function () { composing = false; onlyHangul(); });
    nameEl.addEventListener('input', function () { if (!composing) onlyHangul(); });
    nameEl.addEventListener('blur', onlyHangul);

    $('btn-start').addEventListener('click', async function () {
        onlyHangul();
        const g = GRADE;
        const c = parseInt($('in-class').value, 10);
        const n = parseInt($('in-num').value, 10);
        const name = nameEl.value.trim();
        const msg = $('login-msg');
        if (!c || !n || !name) {
            msg.textContent = '반, 번호를 고르고 이름을 입력하세요.';
            return;
        }
        if (!(c >= 1 && c <= 6) || !(n >= 1 && n <= 30)) {
            msg.textContent = '반은 1~6반, 번호는 1~30번 중에서 고르세요.';
            return;
        }
        if (!/^[가-힣]{2,10}$/.test(name)) {
            msg.textContent = '이름을 한글로 바르게 입력하세요. (예: 홍길동)';
            return;
        }
        if (!confirm(g + '학년 ' + c + '반 ' + n + '번 ' + name + '\n\n맞으면 확인을 누르세요. 평가가 시작되면 이 창을 벗어날 수 없습니다.')) return;
        this.disabled = true;
        state.who = { g: g, c: c, n: n, name: name };
        await tryStart();
    });

    /* 서버에 응시 시작 요청: 시험 대기 중이면 기다렸다가 다시 시도 */
    let waitTimer = null;
    async function tryStart(fromPoll) {
        const w = state.who;
        const msg = $('login-msg');
        if (!fromPoll) msg.textContent = '확인 중...';
        let r;
        try {
            r = await EE.rpc('ee_start', { p_grade: w.g, p_class: w.c, p_num: w.n, p_name: w.name });
        } catch (e) {
            if (fromPoll) {
                waitTimer = setTimeout(pollWait, 3000);
                return;
            }
            msg.textContent = '서버에 연결할 수 없습니다. 선생님께 알려 주세요. (' + e.message + ')';
            $('btn-start').disabled = false;
            return;
        }
        if (!r.ok) {
            if (r.waiting) {
                $('wait-who').textContent = w.g + '학년 ' + w.c + '반 ' + w.n + '번 ' + w.name;
                show('wait');
                EE.loadEntryLibs().catch(function () {}); // 기다리는 동안 엔트리를 미리 불러옴
                clearTimeout(waitTimer);
                waitTimer = setTimeout(pollWait, 3000);
                return;
            }
            if (r.ended) {
                showEnded();
                return;
            }
            if (r.blocked) {
                clearTimeout(waitTimer);
                show('login');
                msg.innerHTML = '<b>' + (r.blocked === 'moved' ? '전출' : '정원외') + ' 처리된 학생입니다.</b><br>이 시험에는 응시할 수 없습니다. 잘못되었다면 선생님께 알려 주세요.';
                $('btn-start').disabled = false;
                return;
            }
            if (r.not_retest) {
                clearTimeout(waitTimer);
                show('login');
                msg.innerHTML = '<b>지금은 재시험 시간입니다.</b><br>선생님이 다시 응시를 허용한 학생만 들어올 수 있습니다.';
                $('btn-start').disabled = false;
                return;
            }
            if (r.absent) {
                clearTimeout(waitTimer);
                show('login');
                msg.innerHTML = '<b>결석 처리된 학생입니다.</b><br>시험을 보려면 선생님께 알려 주세요.';
                $('btn-start').disabled = false;
                return;
            }
            if (r.id_error) {
                // 남의 번호나 이름으로 들어오려 한 경우 (선생님 화면에도 표시됨)
                clearTimeout(waitTimer);
                show('login');
                // 명렬과 다름: 인적사항 입력 오류 / 다른 학생과 겹침: 중복 입력
                msg.innerHTML = r.kind === 'roster'
                    ? '<b>인적사항 입력 오류입니다.</b><br>반, 번호, 이름을 다시 확인하세요.'
                    : '<b>인적사항이 중복 입력되었습니다. 다시 확인하세요.</b>';
                notice(r.kind === 'roster' ? '인적사항 입력 오류입니다.' : '인적사항이 중복 입력되었습니다. 다시 확인하세요.', '확인을 누르고 반, 번호, 이름을 다시 입력하세요.', true);
                state.who = null;
                $('btn-start').disabled = false;
                return;
            }
            if (r.finished) {
                showDone('이미 답안 제출이 완료되었습니다.' + (r.finished_at ? '<br>마지막 제출 시각: ' + EE.fmtTime(r.finished_at) : ''));
                return;
            }
            if (r.locked) {
                $('cheat-detail').innerHTML = '이미 응시한 기록이 있거나 부정행위로 잠긴 학생입니다.<br />다시 응시할 수 없습니다. 선생님께 알려 주세요.';
                show('cheat');
                return;
            }
            msg.textContent = r.error || '오류가 발생했습니다.';
            $('btn-start').disabled = false;
            return;
        }
        state.token = r.token;
        state.spec = r.set || null;
        state.setCode = r.set_code || null;
        state.submitted[1] = r.p1_submitted_at;
        state.submitted[2] = r.p2_submitted_at;
        state.armed = true;
        $('who').textContent = w.g + '학년 ' + w.c + '반 ' + w.n + '번 ' + w.name + (state.setCode === 'practice' || state.setCode === 'practice2' ? ' · ' + EE.setName(state.setCode) : '');
        startExam(r.project);
        startExamPolling();
    }

    /* 시험 대기 중: 선생님이 이 학생(또는 반 전체)의 시험을 시작할 때까지 3초마다 확인 */
    function pollWait() {
        tryStart(true);
    }

    /* 시험 중: 선생님이 '시험 종료'를 누르면 화면을 잠금 */
    let examTimer = null;
    function startExamPolling() {
        clearInterval(examTimer);
        examTimer = setInterval(async function () {
            if (state.finished || state.cheated || state.ended) return clearInterval(examTimer);
            try {
                const st = await EE.rpc('ee_exam_status', { p_grade: state.who.g, p_class: state.who.c });
                if (st.state === 'ended') endExam();
            } catch (e) {}
        }, 5000);
    }
    function endExam() {
        if (state.ended) return;
        state.ended = true;
        state.armed = false;
        clearTimeout(blurTimer);
        clearInterval(examTimer);
        ['btn-final', 'btn-submit', 'btn-prev', 'btn-next'].forEach(function (id) { $(id).disabled = true; });
        try {
            if (Entry.engine && Entry.engine.state !== 'stop') Entry.engine.toggleStop();
        } catch (e) {}
        $('entryContainer').classList.add('locked');
        $('ask').classList.add('hidden');
        $('done-modal').classList.add('hidden');
        $('ended-modal').classList.remove('hidden');
    }
    function showEnded() {
        state.armed = false;
        $('done-text').innerHTML = '시험이 종료되었습니다.';
        $('done').querySelector('h1').textContent = '시험 종료';
        show('done');
    }

    /* ---------- 엔트리 ---------- */
    async function startExam(savedProject) {
        show('loading');
        try {
            await EE.loadEntryLibs(function (i, total) {
                $('load-bar').style.width = Math.round((i / total) * 100) + '%';
            });
        } catch (e) {
            $('loading').querySelector('h2').textContent = e.message;
            return;
        }
        show('exam');
        Entry.creationChangedEvent = new Entry.Event(window);
        Entry.init($('entryContainer'), EE.entryInitOptions());
        try {
            Entry.playground && Entry.playground.setBlockMenu && Entry.playground.setBlockMenu();
        } catch (e) {}
        let project = savedProject;
        if (!project || !project.objects || !project.objects.length) project = EE.projectFor(state.spec);
        Entry.loadProject(project);
        goProblem(1);
        window.addEventListener('resize', function () {
            try {
                Entry.windowResized && Entry.windowResized.notify();
            } catch (e) {}
        });
    }

    function goProblem(p) {
        state.problem = p;
        const P = EE.problemsFor(state.spec)[p];
        $('ptitle').textContent = P.title;
        $('pdesc').innerHTML = P.html;
        $('btn-prev').classList.toggle('hidden', p === 1);
        $('btn-next').classList.toggle('hidden', p === 2);
        $('btn-final').classList.toggle('hidden', p === 1);
        $('btn-submit').textContent = p + '번 답안 제출';
        try {
            if (Entry.engine && Entry.engine.state !== 'stop') Entry.engine.toggleStop();
        } catch (e) {}
        try {
            const scene = Entry.scene.getSceneById(p === 1 ? EE.IDS.scene1 : EE.IDS.scene2);
            if (scene) Entry.scene.selectScene(scene);
            const obj = Entry.container.getObject(p === 1 ? EE.IDS.obj1 : EE.IDS.obj2);
            if (obj) Entry.container.selectObject(obj.id);
            EE.showVarsOf(p === 1 ? EE.IDS.obj1 : EE.IDS.obj2);
        } catch (e) {
            console.warn(e);
        }
        updateSaveMsg();
    }

    function updateSaveMsg() {
        const t = state.submitted[state.problem];
        $('save-msg').textContent = t ? '마지막 제출: ' + EE.fmtTime(t) : '아직 제출하지 않음';
    }

    $('btn-next').addEventListener('click', function () {
        goProblem(2);
    });
    $('btn-prev').addEventListener('click', function () {
        goProblem(1);
    });

    async function submitProblems(list, btns) {
        if (state.cheated) return false;
        if (state.preview) {
            notice(list.join(', ') + '번 답안이 제출되었습니다.', '미리보기라서 실제로 저장되지는 않습니다.');
            return false;
        }
        btns.forEach(function (b) { b.disabled = true; });
        $('save-msg').textContent = '제출 중...';
        try {
            if (Entry.engine && Entry.engine.state !== 'stop') Entry.engine.toggleStop();
        } catch (e) {}
        let project;
        try {
            project = Entry.exportProject();
        } catch (e) {
            $('save-msg').textContent = '코드를 읽지 못했습니다. 다시 눌러 주세요.';
            btns.forEach(function (b) { b.disabled = false; });
            return false;
        }
        let ok = true;
        try {
            for (let i = 0; i < list.length; i++) {
                const r = await EE.rpc('ee_submit', { p_token: state.token, p_problem: list[i], p_project: project });
                if (r.locked) {
                    state.armed = true;
                    cheat('잠긴 상태에서 제출 시도');
                    return false;
                }
                if (r.finished) {
                    finishExam();
                    return false;
                }
                if (r.ended) {
                    endExam();
                    return false;
                }
                if (!r.ok) throw new Error(r.error || '제출 실패');
                state.submitted[list[i]] = r.at;
            }
            updateSaveMsg();
        } catch (e) {
            ok = false;
            $('save-msg').textContent = '제출 실패: ' + e.message + ' 다시 눌러 주세요.';
        }
        btns.forEach(function (b) { b.disabled = false; });
        return ok;
    }

    $('btn-submit').addEventListener('click', async function () {
        const p = state.problem;
        if (await submitProblems([p], [this])) notice(p + '번 답안이 제출되었습니다.');
    });

    $('btn-final').addEventListener('click', async function () {
        if (state.cheated || state.finished) return;
        if (state.preview) {
            flash('미리보기에서는 제출되지 않습니다.');
            return;
        }
        const unsolved = unsolvedProblems();
        const q = (unsolved.length ? '아직 풀지 않은 문제가 있습니다. (' + unsolved.join(', ') + '번)<br>' : '') +
            '<b>정말 제출하시겠습니까?</b><br><span style="font-size:15px;color:#c62828">최종 제출 후에는 코드를 고치거나 다시 제출할 수 없습니다.</span>';
        if (!(await ask(q))) return;
        const btns = [this, $('btn-submit'), $('btn-prev'), $('btn-next')];
        btns.forEach(function (b) { b.disabled = true; });
        $('save-msg').textContent = '최종 제출 중...';
        try {
            if (Entry.engine && Entry.engine.state !== 'stop') Entry.engine.toggleStop();
        } catch (e) {}
        try {
            const project = Entry.exportProject();
            const r = await EE.rpc('ee_finish', { p_token: state.token, p_project: project });
            if (r.locked) {
                state.armed = true;
                cheat('잠긴 상태에서 제출 시도');
                return;
            }
            if (r.ended) return endExam();
            if (!r.ok) throw new Error(r.error || '제출 실패');
            state.submitted[1] = state.submitted[2] = r.at;
            finishExam();
        } catch (e) {
            btns.forEach(function (b) { b.disabled = false; });
            $('save-msg').textContent = '최종 제출 실패: ' + e.message + ' 다시 눌러 주세요.';
        }
    });

    /* 최종 제출 뒤: 부정행위 감지 끄기, 편집 잠그고 흐리게, 완료 메시지 */
    function finishExam() {
        state.finished = true;
        state.armed = false; // 이제 창을 닫아도 부정행위가 아님
        clearTimeout(blurTimer);
        ['btn-final', 'btn-submit', 'btn-prev', 'btn-next'].forEach(function (id) { $(id).disabled = true; });
        $('save-msg').textContent = '최종 제출 완료: ' + EE.fmtTime(state.submitted[2]);
        try {
            if (Entry.engine && Entry.engine.state !== 'stop') Entry.engine.toggleStop();
        } catch (e) {}
        $('entryContainer').classList.add('locked');
        $('done-modal').classList.remove('hidden');
    }
    $('done-ok').addEventListener('click', function () {
        $('done-modal').classList.add('hidden');
        try { window.close(); } catch (e) {}
        // 브라우저가 창 닫기를 막으면 완료 화면을 보여 줌
        setTimeout(function () {
            showDone('모든 답안이 제출 완료되었습니다.<br>이 창(탭)을 닫아 주세요.');
        }, 300);
    });
    function showDone(html) {
        state.armed = false;
        $('done-text').innerHTML = html;
        show('done');
    }

    /* 풀지 않은 문제: 처음 상태 그대로이거나, 1번을 한 번도 제출하지 않은 경우 */
    function unsolvedProblems() {
        const out = [];
        let cur = null;
        try {
            cur = Entry.exportProject();
        } catch (e) {}
        const init = EE.projectFor(state.spec);
        [1, 2].forEach(function (n) {
            const same = cur && EE.signature(EE.parseScript(EE.getProblemObject(cur, n))) === EE.signature(EE.parseScript(EE.getProblemObject(init, n)));
            if (same) out.push(n);
        });
        return out;
    }

    function ask(html) {
        return new Promise(function (resolve) {
            $('ask-text').innerHTML = html;
            $('ask').classList.remove('hidden');
            const done = function (v) {
                $('ask').classList.add('hidden');
                $('ask-yes').onclick = $('ask-no').onclick = null;
                resolve(v);
            };
            $('ask-yes').onclick = function () { done(true); };
            $('ask-no').onclick = function () { done(false); };
        });
    }

    /* 미리보기: 주소 끝에 #preview 를 붙이면 서버 기록 없이 문제만 열어 봄 (교사 확인용) */
    if (location.hash.indexOf('#preview') === 0) {
        // #preview=A : 교사 화면에서 고른 유형 (교사 화면이 이 컴퓨터에 넘겨 준 내용)
        const code = decodeURIComponent(location.hash.split('=')[1] || '');
        try {
            const sets = JSON.parse(localStorage.getItem('ee_preview_sets') || 'null');
            state.spec = code && sets ? sets[code] || null : null;
        } catch (e) {}
        $('who').textContent = '미리보기 (제출되지 않음)' + (state.spec ? ' · ' + EE.setName(code) : '');
        state.token = null;
        state.preview = true;
        startExam(null);
    }

    /* 화면 가운데 안내 상자 (확인을 누르거나 잠시 뒤 닫힘). 창을 벗어나지 않도록 alert 대신 사용 */
    function notice(text, sub, isError) {
        const old = document.getElementById('notice');
        if (old) old.remove();
        const d = document.createElement('div');
        d.id = 'notice';
        d.className = 'modal-bg';
        d.style.zIndex = '100002';
        d.innerHTML = '<div class="modal" style="width:min(440px,92vw);padding:26px 24px;text-align:center">' +
            '<div style="font-size:21px;font-weight:bold;color:' + (isError ? '#c62828' : '#2e7d32') + '">' + EE.esc(text) + '</div>' +
            (sub ? '<div class="muted" style="margin-top:8px">' + EE.esc(sub) + '</div>' : '') +
            '<div style="margin-top:18px"><button class="btn primary big" style="min-width:120px">확인</button></div></div>';
        document.body.appendChild(d);
        const close = function () { d.remove(); };
        d.querySelector('button').onclick = close;
        if (!isError) setTimeout(close, 2500);
    }

    function flash(text) {
        const d = document.createElement('div');
        d.className = 'toast';
        d.textContent = text;
        document.body.appendChild(d);
        setTimeout(function () {
            d.remove();
        }, 2500);
    }
})();
