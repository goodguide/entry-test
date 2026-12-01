/* 엔트리 실습 평가 - 공통 설정과 도우미 */
window.EE = window.EE || {};

EE.SUPABASE_URL = 'https://phyuembvtpdziiomfnxk.supabase.co';
EE.SUPABASE_KEY =
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBoeXVlbWJ2dHBkemlpb21mbnhrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQ0MTg4MTEsImV4cCI6MjEwOTk5NDgxMX0.rL198iZ7wzwtL6sChTnNWbsljTgrnLQZnZpEFCOVNaU';

/* 점수 기준: [완벽, 일부 오류, 거의 기능 못함, 미작성] */
EE.POINTS = { perfect: 5, partial: 4, poor: 3, blank: 1 };

EE.rpc = async function (fn, args) {
    const res = await fetch(EE.SUPABASE_URL + '/rest/v1/rpc/' + fn, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            apikey: EE.SUPABASE_KEY,
            Authorization: 'Bearer ' + EE.SUPABASE_KEY,
        },
        body: JSON.stringify(args || {}),
    });
    if (!res.ok) throw new Error('서버 오류 (' + res.status + ')');
    return res.json();
};

/* 창을 닫는 순간에도 전송되도록 text/plain 비컨 사용 */
EE.cheatBeacon = function (token, reason, kind) {
    const url = EE.SUPABASE_URL + '/rest/v1/rpc/ee_cheat?apikey=' + EE.SUPABASE_KEY;
    const body = JSON.stringify({ token: token, reason: reason, kind: kind || 'leave' });
    try {
        if (navigator.sendBeacon && navigator.sendBeacon(url, new Blob([body], { type: 'text/plain' })))
            return;
    } catch (e) {}
    try {
        fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: body, keepalive: true });
    } catch (e) {}
};

/* ---------- 엔트리 라이브러리 ---------- */
EE.CDN = 'https://entry-cdn.pstatic.net';
EE.ENTRY_LIB = 'https://playentry.org/lib';
/* 캔버스에 그려지는 그림·소리는 같은 주소에서 불러와야 하므로 이 사이트의 lib 폴더 사용 */
EE.SITE_LIB = new URL('lib', document.currentScript ? new URL('..', document.currentScript.src) : location.href).href.replace(/\/$/, '');
EE.ENTRY_CSS = [
    EE.ENTRY_LIB + '/entry-tool/dist/entry-tool.css',
    EE.ENTRY_LIB + '/entry-js/dist/entry.css',
    EE.ENTRY_LIB + '/entry-lms/dist/assets/app.css',
    EE.ENTRY_LIB + '/codemirror/addon/hint/show-hint.css',
    EE.ENTRY_LIB + '/codemirror/addon/lint/lint.css',
    EE.CDN + '/uploads/fonts/fonts_2023_10.css',
];
EE.ENTRY_JS = [
    EE.CDN + '/lib/lodash/lodash.min.js',
    EE.CDN + '/js/ws/lang/ko.js',
    EE.CDN + '/js/react18/react.production.min.js',
    EE.CDN + '/js/react18/react-dom.production.min.js',
    EE.CDN + '/lib/PreloadJS/lib/preloadjs-0.6.0.min.js',
    EE.CDN + '/lib/EaselJS/lib/easeljs-0.8.0.min.js',
    EE.CDN + '/lib/SoundJS/lib/soundjs-0.6.0.min.js',
    EE.CDN + '/lib/SoundJS/lib/flashaudioplugin-0.6.0.min.js',
    EE.CDN + '/lib/jquery/jquery.min.js',
    EE.CDN + '/lib/jquery-ui/jquery-ui.min.js',
    EE.CDN + '/lib/velocity/velocity.min.js',
    EE.CDN + '/lib/codemirror/lib/codemirror.js',
    EE.CDN + '/lib/codemirror/addon/hint/show-hint.js',
    EE.CDN + '/lib/codemirror/addon/lint/lint.js',
    EE.CDN + '/lib/codemirror/addon/selection/active-line.js',
    EE.CDN + '/lib/codemirror/mode/javascript/javascript.js',
    EE.CDN + '/lib/codemirror/addon/hint/javascript-hint.js',
    EE.CDN + '/js/ws/jshint.js',
    EE.CDN + '/lib/fuzzy/lib/fuzzy.js',
    EE.CDN + '/js/ws/python.js',
    EE.CDN + '/lib/socket.io-client/socket.io.js',
    EE.CDN + '/lib/entry-js/extern/util/filbert.js',
    EE.CDN + '/lib/entry-js/extern/util/CanvasInput.js',
    EE.CDN + '/lib/entry-js/extern/util/ndgmr.Collision.js',
    EE.CDN + '/lib/entry-js/extern/util/handle.js',
    EE.CDN + '/lib/entry-js/extern/util/bignumber.min.js',
    EE.CDN + '/lib/components-webfontloader/webfontloader.js',
    EE.CDN + '/lib/entry-lms/dist/assets/app.js',
    EE.CDN + '/lib/entry-tool/dist/entry-tool.js',
    EE.CDN + '/lib/entry-js/extern/util/static.js',
    EE.CDN + '/lib/entry-paint/dist/static/js/entry-paint.js',
    EE.CDN + '/external/sound/sound-editor.js',
    EE.CDN + '/module/legacy-video/index.js',
    EE.ENTRY_LIB + '/entry-js/dist/entry.min.js',
];

EE._libsPromise = null;
EE.loadEntryLibs = function (onProgress) {
    if (!EE._libsPromise) EE._libsPromise = EE._loadEntryLibs(onProgress);
    else if (onProgress) onProgress(1, 1);
    return EE._libsPromise;
};
EE._loadEntryLibs = async function (onProgress) {
    EE.ENTRY_CSS.forEach(function (href) {
        const l = document.createElement('link');
        l.rel = 'stylesheet';
        l.href = href;
        document.head.appendChild(l);
    });
    for (let i = 0; i < EE.ENTRY_JS.length; i++) {
        if (onProgress) onProgress(i, EE.ENTRY_JS.length);
        await new Promise(function (resolve) {
            const s = document.createElement('script');
            s.src = EE.ENTRY_JS[i];
            s.onload = resolve;
            s.onerror = function () {
                console.warn('load fail', EE.ENTRY_JS[i]);
                resolve();
            };
            document.head.appendChild(s);
        });
    }
    if (onProgress) onProgress(EE.ENTRY_JS.length, EE.ENTRY_JS.length);
    if (!window.Entry) throw new Error('엔트리를 불러오지 못했습니다. 인터넷 연결을 확인하세요.');
};

EE.entryInitOptions = function (extra) {
    return Object.assign(
        {
            type: 'workspace',
            libDir: EE.SITE_LIB,
            entryDir: '/entry-js',
            baseUrl: 'https://playentry.org',
            fonts: [{ name: '나눔고딕', family: 'Nanum Gothic', url: '/css/nanumgothic.css', visible: true }],
            textCodingEnable: false,
            hardwareEnable: false,
            dataTableEnable: false,
            sceneEditable: false,
            objectaddable: false,
            objectdeletable: false,
            soundeditable: false,
            pictureeditable: false,
            expansionDisable: true,
            aiUtilizeDisable: true,
            paintMode: 'entry-paint',
            device: 'desktop',
        },
        extra || {}
    );
};

/* ---------- 문제 프로젝트 만들기 ---------- */
EE.IDS = {
    scene1: 'qs01',
    scene2: 'qs02',
    obj1: 'qo01',
    obj2: 'qo02',
    num: 'v1nm', // 수
    cnt: 'v1ct', // 개수
    sum: 'v2sm', // 합계
    idx: 'v2ix', // 번호
    list: 'l2sc', // 점수
};
EE.SCORES = [72, 95, 64, 88, 100, 53];

EE.PROBLEMS = {
    1: {
        title: '1번 문제 (변수 · 반복 · 조건 · 논리 연산 · 중첩)',
        html:
            '<p><b>1부터 30까지의 수 중에서 3의 배수이면서 동시에 짝수인 수가 몇 개인지</b> 세어서 엔트리봇이 그 개수를 말하도록 만드세요.</p>' +
            '<ul><li>변수 <b>수</b>와 <b>개수</b>를 사용합니다.</li>' +
            '<li>블록 조립소에 흩어져 있는 블록을 조립하고, 블록 안의 숫자와 선택 항목은 직접 알맞게 바꾸세요.</li>' +
            '<li><b>시작하기</b> 버튼을 눌러 결과를 확인한 뒤 <b>1번 답안 제출</b>을 누르세요.</li>' +
            '<li class="skip">1번 문제를 풀지 않아도 다음 문제로 넘어갈 수 있습니다.</li></ul>',
    },
    2: {
        title: '2번 문제 (리스트 · 중첩 제어 · 디버깅)',
        html:
            '<p>리스트 <b>점수</b>에는 6명의 점수가 들어 있습니다. 아래 코드는 <b>80점 이상인 점수들의 합계</b>를 구해서 엔트리봇이 말하도록 만든 것인데, <b>오류가 여러 군데</b> 있습니다.</p>' +
            '<ul><li>코드를 실행해 보고 잘못된 부분을 찾아 고치세요. (블록 값 바꾸기, 블록 옮기기, 옆에 놓인 블록 사용하기)</li>' +
            '<li>변수 <b>번호</b>는 리스트에서 몇 번째 항목을 볼지 나타냅니다.</li>' +
            '<li>고친 뒤 <b>시작하기</b>로 확인하고 <b>2번 답안 제출</b>을 누르세요. 다 풀었으면 <b>모든 답안 최종 제출</b>을 누르세요.</li></ul>',
    },
};

EE.makeProject = function () {
    const I = EE.IDS;
    let n = 0;
    const id = function () {
        n++;
        return 'b' + (n < 10 ? '00' : n < 100 ? '0' : '') + n;
    };
    const B = function (type, params, statements, x, y) {
        const b = { id: id(), x: x || 0, y: y || 0, type: type, params: params || [], statements: statements || [] };
        return b;
    };
    const num = function (v) {
        return B('number', [String(v)]);
    };
    const txt = function (v) {
        return B('text', [String(v)]);
    };
    const getVar = function (v) {
        return B('get_variable', [v, null]);
    };
    const T = function () {
        return B('True', [null]);
    };

    // ---- 1번: 흩어진 블록 ----
    const p1 = [];
    const at = function (blk, x, y) {
        blk.x = x;
        blk.y = y;
        p1.push([blk]);
    };
    at(B('when_run_button_click', [null]), 40, 40);
    at(B('set_variable', [I.num, txt(10), null]), 320, 40);
    at(B('set_variable', [I.cnt, txt(10), null]), 320, 100);
    at(B('repeat_basic', [num(10), null], [[]]), 40, 170);
    at(B('change_variable', [I.num, txt(10), null]), 320, 170);
    at(B('_if', [T(), null], [[]]), 40, 270);
    at(B('change_variable', [I.cnt, txt(10), null]), 320, 240);
    at(B('boolean_and_or', [T(), 'OR', T()]), 40, 370);
    at(B('boolean_basic_operator', [txt(10), 'EQUAL', txt(10)]), 40, 430);
    at(B('boolean_basic_operator', [txt(10), 'EQUAL', txt(10)]), 40, 490);
    at(B('quotient_and_mod', [null, txt(10), null, txt(10), null, 'QUOTIENT']), 360, 430);
    at(B('quotient_and_mod', [null, txt(10), null, txt(10), null, 'QUOTIENT']), 360, 490);
    at(getVar(I.num), 40, 560);
    at(getVar(I.num), 180, 560);
    at(getVar(I.cnt), 320, 560);
    at(B('dialog', [txt('안녕!'), 'speak', null]), 320, 310);

    // ---- 2번: 오류가 있는 코드 + 여분 블록 ----
    const item = function () {
        return B('value_of_index_from_list', [null, I.list, null, getVar(I.idx), null]);
    };
    const buggy = B('when_run_button_click', [null], [], 40, 40);
    const p2main = [
        buggy,
        B('set_variable', [I.sum, txt(0), null]),
        B('set_variable', [I.idx, txt(0), null]), // 오류1: 1부터 시작해야 함
        B(
            'repeat_basic',
            [num(5), null], // 오류2: 리스트 항목 수(6)만큼 반복해야 함
            [
                [
                    B(
                        '_if',
                        [B('boolean_basic_operator', [item(), 'LESS', txt(80)]), null], // 오류3: ≥ 이어야 함
                        [
                            [
                                B('change_variable', [I.sum, item(), null]),
                                B('change_variable', [I.idx, txt(1), null]), // 오류4: 만일 밖에 있어야 함
                            ],
                        ]
                    ),
                ],
            ]
        ),
        B('dialog', [getVar(I.sum), 'speak', null]),
    ];
    const p2 = [p2main];
    const spare = B('length_of_list', [null, I.list, null], [], 460, 60);
    p2.push([spare]);

    const sprite = function () {
        return {
            pictures: [
                {
                    id: 'pic' + Math.random().toString(36).slice(2, 6),
                    dimension: { width: 144, height: 246 },
                    fileurl: EE.SITE_LIB + '/entry-js/images/media/entrybot1.svg',
                    thumbUrl: EE.SITE_LIB + '/entry-js/images/media/entrybot1.svg',
                    name: '엔트리봇',
                    imageType: 'svg',
                },
            ],
            sounds: [],
        };
    };
    const obj = function (oid, scene, script) {
        const s = sprite();
        return {
            id: oid,
            name: '엔트리봇',
            script: JSON.stringify(script),
            objectType: 'sprite',
            rotateMethod: 'free',
            scene: scene,
            sprite: s,
            selectedPictureId: s.pictures[0].id,
            lock: false,
            entity: {
                x: oid === EE.IDS.obj1 ? 60 : -40,
                y: -40,
                regX: 72,
                regY: 123,
                scaleX: 0.5128,
                scaleY: 0.5128,
                rotation: 0,
                direction: 90,
                width: 144,
                height: 246,
                visible: true,
            },
        };
    };
    const variable = function (vid, name, oid, x, y) {
        return {
            name: name,
            id: vid,
            visible: true,
            value: '0',
            variableType: 'variable',
            isCloud: false,
            isRealTime: false,
            cloudDate: false,
            object: oid,
            x: x,
            y: y,
        };
    };
    const list = {
        name: '점수',
        id: I.list,
        visible: true,
        value: 0,
        variableType: 'list',
        isCloud: false,
        isRealTime: false,
        cloudDate: false,
        object: I.obj2,
        x: 100,
        y: -120,
        width: 110,
        height: 200,
        array: EE.SCORES.map(function (v) {
            return { data: String(v) };
        }),
    };
    return {
        objects: [obj(I.obj1, I.scene1, p1), obj(I.obj2, I.scene2, p2)],
        scenes: [
            { id: I.scene1, name: '문제1' },
            { id: I.scene2, name: '문제2' },
        ],
        variables: [
            variable(I.num, '수', I.obj1, -220, 110),
            variable(I.cnt, '개수', I.obj1, -220, 80),
            variable(I.sum, '합계', I.obj2, -220, 110),
            variable(I.idx, '번호', I.obj2, -220, 80),
            list,
        ],
        messages: [],
        functions: [],
        tables: [],
        speed: 60,
        interface: { menuWidth: 280, canvasWidth: 480, object: I.obj1 },
        expansionBlocks: [],
        aiUtilizeBlocks: [],
        hardwareLiteBlocks: [],
        externalModules: [],
        externalModulesLite: [],
    };
};

/* ---------- 코드 분석 도우미 ---------- */
EE.parseScript = function (obj) {
    if (!obj) return [];
    let s = obj.script;
    if (typeof s === 'string') {
        try {
            s = JSON.parse(s);
        } catch (e) {
            return [];
        }
    }
    return Array.isArray(s) ? s : [];
};

EE.getProblemObject = function (project, problem) {
    if (!project || !project.objects) return null;
    const sceneId = problem === 1 ? EE.IDS.scene1 : EE.IDS.scene2;
    const want = problem === 1 ? EE.IDS.obj1 : EE.IDS.obj2;
    return (
        project.objects.find(function (o) {
            return o.id === want;
        }) ||
        project.objects.find(function (o) {
            return o.scene === sceneId;
        })
    );
};

/* 위치와 id를 뺀 코드 구조 문자열 (변경 여부 비교용) */
EE.signature = function (threads) {
    const sig = function (b) {
        if (b === null || b === undefined) return '_';
        if (typeof b !== 'object') return JSON.stringify(b);
        if (Array.isArray(b)) return '[' + b.map(sig).join(',') + ']';
        return (
            b.type +
            '(' +
            (b.params || []).map(sig).join(',') +
            ')' +
            ((b.statements || []).length
                ? '{' +
                  b.statements
                      .map(function (st) {
                          return (st || []).map(sig).join(';');
                      })
                      .join('|') +
                  '}'
                : '')
        );
    };
    return threads
        .map(function (t) {
            return (t || []).map(sig).join(';');
        })
        .sort()
        .join('\n');
};

/* ---------- 코드를 글로 보여주기 ---------- */
EE.varNames = function (project) {
    const m = {};
    ((project && project.variables) || []).forEach(function (v) {
        m[v.id] = v.name;
    });
    return m;
};

EE.codeToText = function (project, problem) {
    const obj = EE.getProblemObject(project, problem);
    const threads = EE.parseScript(obj);
    const names = EE.varNames(project);
    const OP = {
        EQUAL: '=',
        NOT_EQUAL: '≠',
        GREATER: '>',
        LESS: '<',
        GREATER_OR_EQUAL: '≥',
        LESS_OR_EQUAL: '≤',
        PLUS: '+',
        MINUS: '-',
        MULTI: '×',
        DIVIDE: '/',
        AND: '그리고',
        OR: '또는',
    };
    const v = function (b) {
        if (b === null || b === undefined) return '( )';
        if (typeof b !== 'object') return String(b);
        const p = b.params || [];
        switch (b.type) {
            case 'number':
            case 'text':
            case 'angle':
                return String(p[0]);
            case 'True':
                return '참';
            case 'False':
                return '거짓';
            case 'get_variable':
                return '[' + (names[p[0]] || p[0]) + ' 값]';
            case 'calc_basic':
                return '(' + v(p[0]) + ' ' + (OP[p[1]] || p[1]) + ' ' + v(p[2]) + ')';
            case 'quotient_and_mod':
                return '(' + v(p[1]) + ' / ' + v(p[3]) + ' 의 ' + (p[5] === 'MOD' ? '나머지' : '몫') + ')';
            case 'boolean_basic_operator':
            case 'boolean_and_or':
                return '<' + v(p[0]) + ' ' + (OP[p[1]] || p[1]) + ' ' + v(p[2]) + '>';
            case 'boolean_not':
                return '<' + v(p[1]) + ' 이(가) 아니다>';
            case 'value_of_index_from_list':
                return '[' + (names[p[1]] || p[1]) + ' 의 ' + v(p[3]) + ' 번째 항목]';
            case 'length_of_list':
                return '[' + (names[p[1]] || p[1]) + ' 항목 수]';
            default:
                return '[' + b.type + ']';
        }
    };
    const lines = [];
    const st = function (b, d) {
        const pad = '    '.repeat(d);
        const p = b.params || [];
        const S = b.statements || [];
        const sub = function (i, dd) {
            (S[i] || []).forEach(function (c) {
                st(c, dd);
            });
        };
        switch (b.type) {
            case 'when_run_button_click':
                lines.push(pad + '▶ 시작하기 버튼을 클릭했을 때');
                return;
            case 'set_variable':
                lines.push(pad + (names[p[0]] || p[0]) + ' 를 ' + v(p[1]) + ' 로 정하기');
                return;
            case 'change_variable':
                lines.push(pad + (names[p[0]] || p[0]) + ' 에 ' + v(p[1]) + ' 만큼 더하기');
                return;
            case 'repeat_basic':
                lines.push(pad + v(p[0]) + ' 번 반복하기 {');
                sub(0, d + 1);
                lines.push(pad + '}');
                return;
            case 'repeat_inf':
                lines.push(pad + '계속 반복하기 {');
                sub(0, d + 1);
                lines.push(pad + '}');
                return;
            case 'repeat_while_true':
                lines.push(pad + v(p[0]) + ' ' + (p[1] === 'until' ? '이 될 때까지' : '인 동안') + ' 반복하기 {');
                sub(0, d + 1);
                lines.push(pad + '}');
                return;
            case '_if':
                lines.push(pad + '만일 ' + v(p[0]) + ' 이라면 {');
                sub(0, d + 1);
                lines.push(pad + '}');
                return;
            case 'if_else':
                lines.push(pad + '만일 ' + v(p[0]) + ' 이라면 {');
                sub(0, d + 1);
                lines.push(pad + '} 아니면 {');
                sub(1, d + 1);
                lines.push(pad + '}');
                return;
            case 'dialog':
                lines.push(pad + v(p[0]) + ' 을(를) 말하기');
                return;
            case 'dialog_time':
                lines.push(pad + v(p[0]) + ' 을(를) ' + v(p[1]) + '초 동안 말하기');
                return;
            case 'add_value_to_list':
                lines.push(pad + v(p[0]) + ' 항목을 ' + (names[p[1]] || p[1]) + ' 에 추가하기');
                return;
            case 'stop_repeat':
                lines.push(pad + '반복 중단하기');
                return;
            default:
                if (b.type && !S.length && /^(number|text|True|False|get_|calc|boolean|quotient|value_of|length_of)/.test(b.type)) {
                    lines.push(pad + '(따로 놓인 블록) ' + v(b));
                    return;
                }
                lines.push(pad + '[' + b.type + ']');
                S.forEach(function (_, i) {
                    sub(i, d + 1);
                });
        }
    };
    threads.forEach(function (t, ti) {
        if (!t || !t.length) return;
        if (t.length === 1 && t[0].type !== 'when_run_button_click' && !(t[0].statements || []).some(function (s) { return s && s.length; })) {
            // 혼자 떨어진 블록은 맨 아래에 한 줄로
            return;
        }
        t.forEach(function (b, i) {
            st(b, i === 0 || t[0].type !== 'when_run_button_click' ? 0 : 1);
        });
        lines.push('');
    });
    const loose = threads.filter(function (t) {
        return t && t.length === 1 && t[0].type !== 'when_run_button_click' && !(t[0].statements || []).some(function (s) { return s && s.length; });
    }).length;
    if (loose) lines.push('(연결되지 않은 블록 ' + loose + '개)');
    return lines.join('\n').trim();
};

EE.fmtTime = function (t) {
    if (!t) return '';
    const d = new Date(t);
    const p = function (x) {
        return String(x).padStart(2, '0');
    };
    return (
        d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds())
    );
};

EE.esc = function (s) {
    return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
};

/* 엔트리는 장면과 상관없이 변수 창을 모두 보여 주므로, 현재 문제의 변수만 보이게 함 */
EE.showVarsOf = function (objId) {
    try {
        const vc = Entry.variableContainer;
        vc.variables_.concat(vc.lists_).forEach(function (v) {
            if (v.object_) v.setVisible(v.object_ === objId);
        });
        vc.updateList && vc.updateList();
    } catch (e) {
        console.warn(e);
    }
};

/* ================= 문제 유형(연습문제, 유형 A/B/C) =================
   문제 내용(spec)은 시험이 시작된 반에만 서버에서 내려옴. 여기에는 만드는 방법만 있음. */
EE.SET_NAMES = { practice: '연습1', practice2: '연습2', random: '랜덤', A: '유형 A', B: '유형 B', C: '유형 C', D: '유형 D', E: '유형 E', F: '유형 F', G: '유형 G', H: '유형 H' };
EE.SET_ORDER = ['practice', 'practice2', 'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
EE.setName = function (code) {
    return code ? EE.SET_NAMES[code] || code : '기본 문제';
};

/* 블록 만들기 도우미 */
EE._blockMaker = function (prefix) {
    let n = 0;
    const B = function (type, params, statements, x, y) {
        n++;
        return { id: prefix + String(n).padStart(3, '0'), x: x || 0, y: y || 0, type: type, params: params || [], statements: statements || [] };
    };
    return {
        B: B,
        t: function (v) { return B('text', [String(v)]); },
        num: function (v) { return B('number', [String(v)]); },
        gv: function (v) { return B('get_variable', [v, null]); },
    };
};

/* 2번 정답 계산 */
EE.setExpected2 = function (p2) {
    const hit = p2.data.filter(function (v) { return v >= p2.th; });
    return p2.mode === 'count' ? hit.length : hit.reduce(function (a, b) { return a + b; }, 0);
};
EE.setExpected1 = function (p1) {
    let c = 0;
    for (let k = 1; k <= p1.n; k++) {
        const r = p1.conds.map(function (q) { return k % q.d === q.r; });
        if (p1.op === 'AND' ? r[0] && r[1] : r[0] || r[1]) c++;
    }
    return c;
};

/* 문제 설명 */
EE.setProblems = function (spec) {
    const p1 = spec.p1, p2 = spec.p2;
    const opText = p1.op === 'AND' ? '이면서 동시에' : '이거나';
    const what = p2.mode === 'count' ? p2.th + ' 이상인 항목이 몇 개인지' : p2.th + ' 이상인 값들의 합계';
    return {
        1: {
            title: '1번 문제 (변수 · 반복 · 조건 · 논리 연산 · 중첩)',
            html:
                '<p><b>1부터 ' + p1.n + '까지의 수 중에서 ' + p1.conds[0].text + opText + ' ' + p1.conds[1].text + '인 수가 몇 개인지</b> 세어서 엔트리봇이 그 개수를 말하도록 만드세요.</p>' +
                '<ul><li>변수 <b>수</b>와 <b>개수</b>를 사용합니다. ' + (p1.detach
                    ? '변수를 정하는 블록도 흩어져 있으니 처음 값을 직접 알맞게 정하세요.'
                    : p1.wrongInit
                    ? '시작 블록과 변수를 정하는 블록은 미리 조립되어 있지만, 처음 값이 맞는지 꼭 확인하세요.'
                    : '시작 블록과 변수를 정하는 블록은 미리 조립되어 있습니다.') + '</li>' +
                '<li>흩어져 있는 블록을 조립하고, 블록 안의 숫자와 선택 항목은 직접 알맞게 바꾸세요.</li>' +
                '<li><b>시작하기</b> 버튼을 눌러 결과를 확인한 뒤 <b>1번 답안 제출</b>을 누르세요.</li>' +
                '<li class="skip">1번 문제를 풀지 않아도 다음 문제로 넘어갈 수 있습니다.</li></ul>',
        },
        2: {
            title: '2번 문제 (리스트 · 중첩 제어 · 디버깅)',
            html:
                '<p>리스트 <b>' + EE.esc(p2.list) + '</b>에는 ' + p2.data.length + '개의 값이 들어 있습니다. 아래 코드는 <b>' + what + '</b>를 구해서 엔트리봇이 말하도록 만든 것인데, <b>오류가 ' + p2.bugs.length + '군데</b> 있습니다.</p>' +
                '<ul><li>코드를 실행해 보고 잘못된 부분을 찾아 고치세요. (블록 값 바꾸기, 블록 옮기기, 옆에 놓인 블록 사용하기)</li>' +
                '<li>변수 <b>번호</b>는 리스트에서 몇 번째 항목을 볼지 나타냅니다.</li>' +
                '<li>고친 뒤 <b>시작하기</b>로 확인하고 <b>2번 답안 제출</b>을 누르세요. 다 풀었으면 <b>모든 답안 최종 제출</b>을 누르세요.</li></ul>',
        },
    };
};

/* 문제 프로젝트 (answer=true 이면 정답 코드) */
EE.makeSetProject = function (spec, answer) {
    const I = EE.IDS;
    const p = EE.makeProject();
    const p1 = spec.p1, p2 = spec.p2;
    const K = EE._blockMaker(answer ? 'a' : 'b');
    const B = K.B, t = K.t, num = K.num, gv = K.gv;
    const at = function (blk, x, y) { blk.x = x; blk.y = y; return [blk]; };

    /* ---- 1번 ---- */
    let s1;
    if (!answer) {
        s1 = [
            // detach: 변수 정하기 블록도 떼어 둠 / wrongInit: 개수의 처음 값을 틀리게(1) 넣어 둠
            p1.detach
                ? at(B('when_run_button_click', [null], [], 40, 40), 40, 40)
                : [B('when_run_button_click', [null], [], 40, 40), B('set_variable', [I.num, t(0), null]), B('set_variable', [I.cnt, t(p1.wrongInit ? 1 : 0), null])],
            at(B('repeat_basic', [num(10), null], [[]]), 40, 200),
            at(B('change_variable', [I.num, t(10), null]), 340, 40),
            at(B('_if', [B('True', [null]), null], [[]]), 40, 300),
            at(B('change_variable', [I.cnt, t(10), null]), 340, 110),
            at(B('boolean_and_or', [B('True', [null]), p1.op === 'AND' ? 'OR' : 'AND', B('True', [null])]), 40, 400),
            at(B('boolean_basic_operator', [t(10), 'EQUAL', t(10)]), 40, 460),
            at(B('boolean_basic_operator', [t(10), 'EQUAL', t(10)]), 40, 520),
            at(B('quotient_and_mod', [null, t(10), null, t(10), null, 'QUOTIENT']), 360, 460),
            at(B('quotient_and_mod', [null, t(10), null, t(10), null, 'QUOTIENT']), 360, 520),
            at(gv(I.num), 40, 590),
            at(gv(I.num), 180, 590),
            at(gv(I.cnt), 320, 590),
            at(B('dialog', [t('안녕!'), 'speak', null]), 340, 180),
        ];
        if (p1.detach) {
            s1.push(at(B('set_variable', [I.num, t(10), null]), 560, 40));
            s1.push(at(B('set_variable', [I.cnt, t(p1.wrongInit ? 1 : 10), null]), 560, 110));
        }
    } else {
        const cond = function (q) {
            return B('boolean_basic_operator', [B('quotient_and_mod', [null, gv(I.num), null, t(q.d), null, 'MOD']), 'EQUAL', t(q.r)]);
        };
        s1 = [[
            B('when_run_button_click', [null], [], 40, 40),
            B('set_variable', [I.num, t(0), null]),
            B('set_variable', [I.cnt, t(0), null]),
            B('repeat_basic', [num(p1.n), null], [[
                B('change_variable', [I.num, t(1), null]),
                B('_if', [B('boolean_and_or', [cond(p1.conds[0]), p1.op, cond(p1.conds[1])]), null], [[
                    B('change_variable', [I.cnt, t(1), null]),
                ]]),
            ]]),
            B('dialog', [gv(I.cnt), 'speak', null]),
        ]];
    }

    /* ---- 2번 ---- */
    const bug = function (k) { return !answer && p2.bugs.indexOf(k) >= 0; };
    const item = function () { return B('value_of_index_from_list', [null, I.list, null, gv(I.idx), null]); };
    const cmp = bug('lt')
        ? B('boolean_basic_operator', [item(), 'LESS', t(p2.th)])
        : B('boolean_basic_operator', [item(), 'GREATER_OR_EQUAL', t(p2.th)]);
    const addAcc = B('change_variable', [I.sum, p2.mode === 'count' ? t(1) : item(), null]);
    const incIdx = B('change_variable', [I.idx, t(1), null]);
    const setAcc = B('set_variable', [I.sum, t(bug('acc1') ? 1 : 0), null]);
    const ifBody = [addAcc];
    if (bug('idxInIf')) ifBody.push(incIdx);
    const loopBody = [];
    if (bug('setInLoop')) loopBody.push(setAcc);
    loopBody.push(B('_if', [cmp, null], [ifBody]));
    if (!bug('idxInIf') && !bug('idxOut')) loopBody.push(incIdx);
    const reps = answer ? B('length_of_list', [null, I.list, null]) : num(bug('rep') ? p2.data.length - 1 : p2.data.length);
    const main = [B('when_run_button_click', [null], [], 40, 40)];
    if (!bug('setInLoop')) main.push(setAcc);
    main.push(B('set_variable', [I.idx, t(bug('idx0') ? 0 : 1), null]));
    main.push(B('repeat_basic', [reps, null], [loopBody]));
    if (bug('idxOut')) main.push(incIdx);
    main.push(B('dialog', [gv(I.sum), 'speak', null]));
    const s2 = [main];
    if (!answer) s2.push(at(B('length_of_list', [null, I.list, null]), 460, 60));

    EE.getProblemObject(p, 1).script = JSON.stringify(s1);
    EE.getProblemObject(p, 2).script = JSON.stringify(s2);
    p.variables.forEach(function (v) {
        if (v.id === I.sum) v.name = p2.acc;
        if (v.id === I.list) {
            v.name = p2.list;
            v.array = p2.data.map(function (d) { return { data: String(d) }; });
        }
    });
    return p;
};

/* 유형이 있으면 그 유형, 없으면 기본 문제 */
EE.projectFor = function (spec) {
    return spec ? EE.makeSetProject(spec) : EE.makeProject();
};
EE.problemsFor = function (spec) {
    return spec ? EE.setProblems(spec) : EE.PROBLEMS;
};
